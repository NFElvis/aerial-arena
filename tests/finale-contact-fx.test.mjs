import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Scene} from 'three'
import {Effects} from '../src/effects.ts'
import {create} from '../src/core.ts'

test('finale sparks are bounded, seek-stable, and omitted in the reduced-motion variant',()=>{
  const s=create(),cam=new PerspectiveCamera(47,960/540)
  cam.position.set(0,0,38)
  cam.updateMatrixWorld(true)
  s.contacts.push({id:541,x:0,y:0,z:0,kind:'chaser',surface:'hull',owner:0,splash:false})
  s.p[1].vx=116
  const saved=structuredClone(s)
  const matchMedia=globalThis.matchMedia
  let fx,quiet
  try{
    globalThis.matchMedia=()=>({matches:false})
    fx=new Effects(new Scene())
    globalThis.matchMedia=()=>({matches:true})
    quiet=new Effects(new Scene())
  }finally{
    if(matchMedia)globalThis.matchMedia=matchMedia
    else delete globalThis.matchMedia
  }
  const draw=(end,cinematic=true,effects=fx)=>{
    effects.draw(s,[s],cam,540,end,0,0,undefined,cinematic)
    const slice=(layer)=>layer.film.slice(0,layer.geom.drawRange.count)
    return {lights:slice(effects.light),fog:slice(effects.fog)}
  }
  const first=draw(.033)
  const axes=first.lights.filter(Boolean)
  assert.ok(axes.length>=5&&axes.length<=20)
  assert.ok(axes.every(x=>x>=4-Math.PI&&x<=4+Math.PI))
  assert.ok(new Set(axes).size>=5)
  assert.equal(first.fog.filter(i=>i===1).length,9)
  assert.notDeepEqual(draw(.24),first)
  assert.deepEqual(draw(.033),first)
  assert.equal(draw(.033,false).lights.some(Boolean),false)
  const reduced=draw(.033,true,quiet)
  assert.equal(reduced.lights.some(Boolean),false)
  assert.ok(reduced.lights.length<first.lights.length)
  assert.deepEqual(reduced.fog,first.fog)
  assert.deepEqual(s,saved)
})
