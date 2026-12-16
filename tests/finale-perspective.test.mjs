import assert from 'node:assert/strict'
import test from 'node:test'
import {directionalVoices,FinaleMix} from '../src/finaleAudio.ts'
import {endingPlan,endingShot} from '../src/duelEnd.ts'
import {create} from '../src/core.ts'

test('头、侧、尾改变录音比例，不提高合成电平或放大慢放变调',()=>{
  const voice={gain:.28,pan:-.3,cutoff:2000,rate:.54,perspective:1,dark:.8,power:.7,doppler:.25,character:1,motion:1}
  const [nose,side,tail]=[1,0,-1].map(perspective=>directionalVoices({...voice,perspective}))
  assert.ok(nose[0].gain>side[0].gain&&side[0].gain>tail[0].gain)
  assert.ok(nose[1].gain<side[1].gain&&side[1].gain<tail[1].gain)
  assert.ok(nose[0].cutoff>tail[0].cutoff&&nose[0].cutoff>tail[1].cutoff)
  for(const pair of [nose,side,tail]){
    assert.ok(Math.abs(pair[0].gain+pair[1].gain-voice.gain)<1e-12)
    assert.ok(pair.every(v=>v.pan===voice.pan&&v.rate>=.74&&v.rate<=1.12))
  }
  const slow=directionalVoices({...voice,motion:0})
  assert.equal(slow[0].rate,nose[0].rate)
  assert.ok(slow[0].cutoff<nose[0].cutoff)
  const heavy=directionalVoices({...voice,character:.74}),light=directionalVoices({...voice,character:1.26})
  assert.ok(heavy[0].rate<light[0].rate&&heavy[0].cutoff<light[0].cutoff)
  const farther=directionalVoices({...voice,dark:.2})
  assert.ok(farther[0].cutoff<nose[0].cutoff&&farther[1].cutoff<nose[1].cutoff)
})
test('混音读出镜机头而不是飞行速度方向，镜头两侧声像独立',()=>{
  const state=create(false,0,{physics:'realistic'}),[a]=state.p
  Object.assign(a,{x:0,y:920,z:0,yaw:0,pitch:0,vx:250,vy:0,vz:0,life:0})
  state.winner=1;state.reason='生命归零'
  const plan=endingPlan(state,0,null,[state]),shot=endingShot(plan,[state],0)
  const voice=(x,z)=>new FinaleMix().step({...shot,plan,elapsed:0,cut:'detail',
    eye:{x,y:920,z},right:{x:1,y:0,z:0}}).jets[0]
  const nose=voice(0,-100),tail=voice(0,100),side=voice(100,0)
  assert.equal(nose.gain,side.gain);assert.equal(nose.gain,tail.gain)
  assert.equal(nose.perspective,1);assert.equal(tail.perspective,-1)
  assert.equal(side.perspective,0);assert.ok(side.pan<0)
})
