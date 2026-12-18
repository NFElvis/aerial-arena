import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {View} from '../src/view.ts'
import {Atmosphere} from '../src/atmosphere.ts'
import {Weather} from '../src/weather.ts'
import {Effects} from '../src/effects.ts'

function setup(){
  const calls=[],scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const air=new Atmosphere(new Weather()),fx=new Effects(scene)
  const original=new T.WebGLRenderTarget(12,12)
  let target=original,face=2,level=3
  function compile(group,lens){
    calls.push({target,mask:lens.layers.mask,objects:[...group.children]})
  }
  const renderer={
    getRenderTarget:()=>target,getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>level,
    setRenderTarget(t,f=0,m=0){target=t;face=f;level=m},
    getContext:()=>({isContextLost:()=>false}),compile,
    async compileAsync(...args){compile(...args)}
  }
  const plume=new T.Mesh(),mist=new T.Mesh(),cloud=new T.Mesh(),wake=new T.Mesh()
  scene.add(plume,mist,cloud,wake)
  for(const obj of [plume,mist,cloud,wake])obj.visible=false
  cloud.layers.set(1)
  const view=Object.assign(Object.create(View.prototype),{camera,scene,air,fx,renderer,contextGeneration:0,primed:-1,
    jets:[{plumes:[plume],mist:[mist]}],wingClouds:[cloud],wakes:[wake]})
  function restored(){
    assert.equal(target,original)
    assert.equal(face,2)
    assert.equal(level,3)
    for(const obj of [plume,mist,cloud,wake]){
      assert.equal(obj.parent,scene)
      assert.equal(obj.visible,false)
      assert.equal(obj.layers.mask,obj===cloud?2:1)
    }
    assert.equal(camera.layers.mask,1)
  }
  return {view,calls,restored,plume,cloud,mist}
}

test('首局准备战斗特效的远近两层，既不挪动画面中的对象，也不产生虚假战斗帧',()=>{
  const {view,calls,restored,plume,cloud,mist}=setup()
  view.prepareCombat()
  restored()
  const world=calls.find(c=>c.target===view.air.worldTarget&&c.objects.includes(plume))
  const near=calls.find(c=>!c.target&&c.objects.includes(plume))
  assert.ok(world?.mask===1&&world.objects.includes(mist))
  assert.ok(near?.mask===2&&near.objects.includes(cloud))
  assert.ok(view.fx.combatMaterials().every(m=>world.objects.includes(m)))
  const total=calls.length
  view.prepareCombat()
  assert.equal(calls.length,total)
  view.contextGeneration++
  view.prepareCombat()
  assert.equal(calls.length,total*2)
  restored()
})

test('显卡上下文丢失时不准备，准备被打断后恢复原有绘制目标',()=>{
  const {view,calls,restored}=setup()
  view.renderer.getContext=()=>({isContextLost:()=>true})
  view.prepareCombat()
  assert.equal(calls.length,0)
  view.renderer.getContext=()=>({isContextLost:()=>false})
  view.renderer.compile=()=>{throw Error('driver interrupted')}
  assert.throws(()=>view.prepareCombat(),/driver interrupted/)
  assert.notEqual(view.primed,view.contextGeneration)
  restored()
})
