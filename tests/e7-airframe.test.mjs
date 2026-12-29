import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,ShaderLib,Vector3} from 'three'
import {jetIds} from '../src/fleet.ts'
import {Jet,haloMap} from '../src/jet.ts'
import {fuselage} from '../src/hulls.ts'
import {coolers} from '../src/servicePanels.ts'
import {exterior} from '../src/outerShape.ts'
import {boundaries,hinge} from '../src/surfaces.ts'
import {sectionAt} from '../src/planform.ts'
import {create} from '../src/core.ts'

// Only the browser canvas is stubbed. The geometry, surface grouping,
// projections, shader hooks and ray intersections use production code.
globalThis.Path2D=class{moveTo(){}lineTo(){}}
globalThis.document={createElement(){
  const canvas={},gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(o,k)=>o[k]??(()=>{})})
  canvas.getContext=()=>ctx
  return canvas
}}

const halo=haloMap()
test('E7 · 五机两侧的散热百叶跟随机背曲面，检修件与雷达罩锁环沿用原金属批次',()=>{
  assert.equal(new Set(jetIds.map(id=>coolers[id].join(','))).size,jetIds.length)
  for(const id of jetIds){
    const jet=new Jet(0,halo,id),skin=jet.skinPanels.map(v=>v.mesh)
    const {top}=fuselage(id,{add(){},outline(){}})
    const [x,z,w,len,sweep,n]=coolers[id]
    const hardware=skin.filter(m=>m.material.isMeshStandardMaterial&&m.material.vertexColors&&!m.material.map)
    assert.equal(hardware.length,1,id)
    for(const side of [-1,1])for(let i=0;i<n;i++){
      const u=x+w*.13,v=z+(i+.63)/n*len+w*.13*sweep
      const ray=new Raycaster(new Vector3(side*u,4,v),new Vector3(0,-1,0))
      const first=ray.intersectObjects(skin,false)[0]
      assert.ok(first?.object===hardware[0],id+' 百叶不应埋在蒙皮里')
      const dy=first.point.y-top(u,v)
      assert.ok(dy>.04&&dy<.105,id+' 百叶与曲面间距 '+dy)
    }
    const nose=new Raycaster(new Vector3(0,4,exterior[id].cap),new Vector3(0,-1,0))
    assert.ok(nose.intersectObjects(skin,false)[0]?.object===hardware[0],id+' 雷达罩接缝')
    jet.retire()
  }
})

test('E7 · 舵机罩止于铰链前，红蓝两套涂装共用物理表面与战损着色',()=>{
  for(const id of jetIds){
    const a=new Jet(0,halo,id),b=new Jet(1,halo,id)
    const paint=a.skinPanels.find(p=>p.mesh.material.bumpMap).mesh
    assert.equal(paint.material.roughnessMap,b.controls.material.bumpMap)
    assert.notEqual(paint.material.map,b.controls.material.map)
    for(const mesh of [paint,a.controls]){
      const {vertexShader,fragmentShader}=ShaderLib.physical
      const shader={vertexShader,fragmentShader,uniforms:{}}
      mesh.material.onBeforeCompile(shader)
      assert.match(shader.fragmentShader,/jointDepth/)
      assert.match(shader.fragmentShader,/breaches/)
      assert.ok(shader.uniforms.wear&&shader.uniforms.breaches)
    }
    const [start,split,end]=boundaries[id]
    for(const [left,right] of [[start,split],[split,end]])for(const side of [-1,1]){
      const span=left+.79*(right-left)
      const [,front,rear]=sectionAt(id,span)
      const v=front+(rear-front)*(hinge+.08)
      const ray=new Raycaster(new Vector3(span*side,5,v),new Vector3(0,-1,0))
      const visible=ray.intersectObjects([paint,a.controls],false)[0]
      assert.ok(visible?.object===a.controls,id+' 舵面开口')
    }
    a.retire()
    b.retire()
  }
})

test('E7 · 装载八枚导弹并开炮时，五机均保持原飞行网格预算',()=>{
  for(const id of jetIds){
    const jet=new Jet(0,halo,id)
    const a=create(true,13,{physics:'realistic',blue:{jet:id,gun:'stream',missile:'standard',pack:'MMMMMMMM'}}).p[0]
    jet.update({...a,flash:2},0)
    let calls=0,vertices=0,faces=0
    jet.traverseVisible(o=>{
      if(!o.geometry)return
      const g=o.geometry,n=g.attributes.position.count
      vertices+=n
      faces+=(g.index?.count??n)/3*(o.count??1)
      calls++
    })
    assert.ok(calls<=17&&faces<26000&&vertices<21000,JSON.stringify({id,calls,vertices,faces}))
    jet.retire()
  }
})
