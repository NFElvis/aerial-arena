import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {arenaIds} from '../src/catalog.ts'
import {create} from '../src/core.ts'
import {createWorld} from '../src/world.ts'
import {CoastReflection} from '../src/littoral.ts'
import {Weather} from '../src/weather.ts'
import {Radiance} from '../src/radiance.ts'

// Browser repro: ?tour=fjord&jet=raven&quality=2&frame=25&view=chase
// Step 25→26→27→28. The same two ice draws survived, but the old two-
// triangle ocean alternately covered the rafts in the lower-right corner.
// Exercise actual LOD selection, not just the standalone grid generator.
test('六图的高空、俯视和低空切换均不退回两片覆盖整图的三角面',t=>{
  const noop=()=>{}
  const gradient=()=>({addColorStop:noop})
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},
    {get:(obj,k)=>obj[k]??noop})
  const env={document:{createElement:()=>({getContext:()=>ctx})},Path2D:class{},
    TERRAIN_SOURCE:Array(4).fill(''),SKY_SOURCE:''}
  for(const [k,v] of Object.entries(env)){
    const old=Object.getOwnPropertyDescriptor(globalThis,k)
    t.after(()=>{if(old)Object.defineProperty(globalThis,k,old);else delete globalThis[k]})
    globalThis[k]=v
  }
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  t.mock.method(CoastReflection.prototype,'draw',noop)
  const scene=new T.Scene(),weather=new Weather()
  const world=createWorld(scene,weather,{capabilities:{getMaxAnisotropy:()=>1}},new Radiance())
  const water=scene.children.find(m=>m.material?.uniforms?.seaScale)
  const cam=new T.PerspectiveCamera(57,16/9,.35,48000)
  const overhead=new T.OrthographicCamera(-2000,2000,1500,-1500,1,48000)
  let flat
  for(const map of arenaIds){
    const match=create(true,92,{map,blue:{jet:'raven'}})
    weather.update(map,0)
    const sample=weather.sample(match.p[0])
    for(const q of [0,1,2])for(const y of [919,780,430,429,90,430,null]){
      const lens=y===null?overhead:cam
      lens.position.set(19,y??9000,3435)
      lens.lookAt(0,0,2300);lens.updateMatrixWorld()
      world(0,lens,q,match,y===null,0,sample)
      const g=water.geometry,where=map+' Q'+q+' y='+y
      assert.ok(g.index.count>6,where)
      assert.equal(water.position.y,0)
      if(y===null||y>=430||map==='canyon'||map==='pillars'){
        flat??=g
        assert.equal(g,flat,where)
        assert.equal(water.material.uniforms.seaScale.value,0)
        assert.ok(g.index.count/3<=3072)
      }else{
        assert.notEqual(g,flat,where)
        assert.ok(water.material.uniforms.seaScale.value>0)
      }
    }
  }
})
