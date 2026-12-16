import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Box3,Mesh,MeshStandardMaterial} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Jet,haloMap} from '../src/jet.ts'
import {jetIds} from '../src/fleet.ts'
import {Radiance} from '../src/radiance.ts'
import {displayModel} from '../src/parking.ts'
import {hangarGeometry,outline} from '../tools/hangar-geometry.mjs'
import {transferParts,receiveParts} from '../src/parkedParts.ts'
import {finish} from '../src/finish.ts'

// Stub only the browser's paint operations. Use the actual Blender export,
// complete aircraft meshes and the shipping constructors for both variants.
globalThis.Path2D=class{moveTo(){} lineTo(){}}
globalThis.document={createElement(){
  const canvas={}
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(obj,k)=>obj[k]??noop})
  canvas.getContext=()=>ctx
  return canvas
}}
test('五架停机模型共用 Blender 轮组，轮胎贴地，局外蒙皮与飞行资源隔离',async()=>{
  const bytes=await readFile(new URL('../assets/dusk-gear.glb',import.meta.url))
  const gear=(await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')).scene
  const halo=haloMap()
  for(const id of jetIds){
    const flight=new Jet(0,halo,id)
    const base=finish(0,id)
    const plane=displayModel(id,gear,halo,new Radiance())
    plane.update({jet:id,gun:'classic',missile:'standard'})
    plane.root.updateMatrixWorld(true)
    assert.equal(plane.jet.model,id)
    assert.equal(plane.wheels.length,3)
    assert.equal(plane.jet.stores.count,8)
    for(const wheel of plane.wheels){
      const bounds=new Box3().setFromObject(wheel,true)
      assert.ok(Math.abs(bounds.min.y)<.001,id+' wheel bottom '+bounds.min.y)
      assert.ok(bounds.max.y>2,id+' wheel mount')
      assert.equal(flight.getObjectByName(wheel.name),undefined)
    }
    let high=false
    plane.jet.traverse(m=>{
      if(!(m instanceof Mesh&&m.material instanceof MeshStandardMaterial))return
      if(m.material.bumpMap){
        assert.equal(m.material.map.image.width,2048)
        assert.notEqual(m.material.map,base.map)
        assert.notEqual(m.material.bumpMap,base.surface)
        high=true
      }
    })
    assert.ok(high)
    const prior=plane.jet
    plane.update({jet:id,gun:'pod',missile:'pulse'})
    assert.equal(plane.jet,prior)
    assert.equal(plane.jet.pods.visible,true)
    assert.equal(plane.jet.stores.count,6)
    const kit={jet:id,gun:'laser',missile:'standard',pack:'PPMMSSSS'}
    plane.update(kit)
    assert.equal(plane.jet.pods.visible,true)
    assert.equal(plane.jet.stores.count,6)
    const colors=plane.jet.stores.instanceColor
    assert.notDeepEqual([...colors.array.slice(0,3)],[...colors.array.slice(6,9)])
    plane.update({...kit,pack:'MMSLFFBB'})
    assert.equal(plane.jet.stores.count,4)
    assert.equal(plane.jet.reserves.count,4)
    assert.equal(plane.jet.collars.count,4)
    assert.equal(plane.jet.pods.visible,false)
    assert.equal(plane.jet.reserves.visible,true)
    plane.update({...kit,pack:'--------'})
    assert.equal(plane.jet.stores.visible,false)
    assert.equal(plane.jet.reserves.visible,false)
    assert.equal(plane.jet.collars.visible,false)
    plane.update(kit)
    assert.equal(plane.jet.stores.visible,true)
    assert.equal(plane.jet.stores.count,6)
    assert.equal(plane.jet,prior)
    plane.release()
    assert.equal(finish(0,id).map.image.width,1024)
    assert.equal(finish(0,id),base)
  }
})

test('后台建模还原五机完整轮廓与舵面，贴图逐行翻转一次',async()=>{
  const gear=(await new GLTFLoader().parseAsync(new Uint8Array(await readFile(
    new URL('../assets/dusk-gear.glb',import.meta.url))).buffer,'')).scene
  const baked=await hangarGeometry()
  const halo=haloMap()
  for(const id of jetIds){
    let source
    const jet=new Jet(0,halo,id,undefined,'parked',undefined,p=>{source=p})
    const density=source.panels.map(([k,g])=>[k,g.attributes.position.count,g.index.count])
    const rows=[1,2,3].flatMap(x=>Array(8).fill(x))
    const small={width:2,height:3,getContext:()=>({getImageData:()=>({data:new Uint8ClampedArray(rows)})})}
    for(const layer of ['map','surface'])source.atlas[layer].image=small
    const packet=transferParts(id,source)
    const received=receiveParts(structuredClone(packet.data,{transfer:packet.transfer}))
    assert.deepEqual(received.panels.map(([k,g])=>[k,g.attributes.position.count,g.index.count]),density)
    assert.deepEqual(Array.from(received.atlas.map.image.data),rows.reverse())
    assert.deepEqual(received.atlas.map.image.data,received.atlas.surface.image.data)
    assert.equal(received.atlas.map.flipY,false)
    const restored=displayModel(id,gear,halo,new Radiance(),received)
    restored.update({jet:id,gun:'classic',missile:'standard'})
    assert.deepEqual(outline(restored.root),baked[id])
    assert.equal(restored.jet.controls.joints.length,jet.controls.joints.length)
    assert.ok(baked[id].length<900,id)
    restored.release()
  }
})
