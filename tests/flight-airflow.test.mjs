import assert from 'node:assert/strict'
import test from 'node:test'
import {create} from '../src/core.ts'
import {flightWindBed,motorMix} from '../src/engineAudio.ts'
test('同速高空的气流弱且软，爬升不误触额外的人工风声',()=>{
  const a={...create(true,0,{physics:'realistic'}).p[0],y:30,speed:300,throttle:1}
  const climb={...a,y:3400,vy:120,surge:1},level={...climb,vy:0,surge:0}
  for(const inside of [false,true]){
    const sea=motorMix(a,inside),high=motorMix(level,inside),hot=motorMix(climb,inside)
    assert.ok(high.wind<.7*sea.wind&&high.wind>.48*sea.wind)
    assert.ok(high.rush<sea.rush)
    assert.equal(high.wind,hot.wind)
    assert.equal(high.rush,hot.rush)
    assert.ok(hot.heat>high.heat&&hot.burner>high.burner)
  }
  const external=motorMix(a,false),internal=motorMix(a,true)
  assert.ok(internal.rush<external.rush*.5&&internal.wind<external.wind*.54)
})
test('新的恒定风声可复算，循环连续，声道不复制，无直流和削顶',()=>{
  const a=flightWindBed(32000,0),b=flightWindBed(32000,1)
  assert.deepEqual(a,flightWindBed(32000,0))
  assert.notDeepEqual(a,b)
  for(const buff of [a,b]){
    assert.equal(buff.length,120000)
    assert.ok(Math.abs(buff[0]-buff.at(-1))<1e-7)
    const dc=buff.reduce((sum,v)=>sum+v,0)/buff.length
    const rms=Math.sqrt(buff.reduce((sum,v)=>sum+v*v,0)/buff.length)
    assert.ok(Math.abs(dc)<.002&&rms>.08&&rms<.24)
    assert.ok(buff.every(v=>Math.abs(v)<.85))
  }
})
