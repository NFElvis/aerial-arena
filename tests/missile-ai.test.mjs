import test from 'node:test'
import assert from 'node:assert/strict'
import {create,sense,step,bot} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {missiles} from '../src/catalog.ts'
import {missileEvasion,missileLaunch} from '../src/missileAi.ts'

function setup(missile='standard',dist=1400,other={}){
  const s=create(false,19,{physics:'realistic',blue:{missile},red:{missile}})
  Object.assign(s.p[0],{x:0,y:1700,z:2000,yaw:0,speed:210})
  Object.assign(s.p[1],{x:0,y:1700,z:2000-dist,yaw:0,speed:200,...other})
  trimStart(s.p[0]);trimStart(s.p[1])
  s.p[0].lock=missiles[missile].lock
  return s
}

test('内置电脑按弹种和包线选择发射时机，尾后或平飞窗口发射，包线外不乱射',()=>{
  const rear=setup('standard',1500,{yaw:0,bank:0})
  assert.equal(missileLaunch(sense(rear,0),'ace'),true)

  const farBeam=setup('standard',2550,{yaw:Math.PI/2,bank:1.1,speed:230})
  assert.equal(missileLaunch(sense(farBeam,0),'ace'),false)

  const cometFastBeam=setup('comet',2100,{yaw:Math.PI/2,bank:1.1,speed:230})
  assert.equal(missileLaunch(sense(cometFastBeam,0),'ace'),false)
  const cometRear=setup('comet',1800,{yaw:0,bank:0,speed:160})
  assert.equal(missileLaunch(sense(cometRear,0),'ace'),true)

  const horizonHeadOn=setup('horizon',3600,{yaw:Math.PI,bank:0,speed:210})
  assert.equal(missileLaunch(sense(horizonHeadOn,0),'ace'),true)
  const horizonCold=setup('horizon',3700,{yaw:0,bank:0,speed:280})
  assert.equal(missileLaunch(sense(horizonCold,0),'ace'),false)
})

test('夜枭面对近距来袭执行带俯仰的急转并在过载建立后配合诱饵，直飞不乱投诱饵',()=>{
  const s=setup('standard',900,{yaw:Math.PI})
  s.p[1].flight=100;s.p[1].nearest=700;s.p[1].diverted=false
  // Straight flight (load=0, normalG=1): initiates vertical break turn, holds flare until maneuvering
  const first=missileEvasion(sense(s,0),'ace')
  assert.equal(first.plan.active,true)
  assert.ok(Math.abs(first.plan.right)>.9)
  assert.ok(first.plan.up>.5)
  assert.equal(first.flare,false)

  // Once maneuvering G is built, deploys flare in coordination with the break turn
  s.p[0].load=.82;s.p[0].normalG=4.5
  const turning=missileEvasion(sense(s,0),'ace')
  assert.equal(turning.plan.active,true)
  assert.equal(turning.flare,true)
})

test('夜枭面对远距长空主动掉头加力拉开，低空临近地形时让位于避障',()=>{
  const s=setup('horizon',3800,{yaw:Math.PI})
  s.p[1].flight=140;s.p[1].nearest=3600;s.p[1].diverted=false
  const bvr=missileEvasion(sense(s,0),'ace')
  assert.equal(bvr.plan.active,true)
  assert.equal(bvr.plan.cold,true)
  assert.equal(bvr.flare,false)

  // Low clearance: evasion yields to terrain protection
  s.p[0].y=180
  s.p[1].nearest=700
  const low=missileEvasion(sense(s,0),'ace')
  assert.equal(low.plan.active,false)
  const cmd=bot(sense(s,0),'ace')
  assert.ok(cmd.up>.5)
})

test('标准弹尾后稳中，正侧向晚急转可躲',()=>{
  const rear=setup('standard',1400,{yaw:0})
  rear.p[0].lock=missiles.standard.lock-1
  step(rear,[{missile:true},{}])
  for(let i=0;i<150&&rear.projectiles.length;i++)step(rear,[{},{}])
  assert.equal(rear.p[0].rocketHits,1)

  const beam=setup('standard',1200,{yaw:Math.PI/2})
  beam.p[0].lock=missiles.standard.lock-1
  step(beam,[{missile:true},{}])
  for(let i=0;i<150&&beam.projectiles.length;i++){
    step(beam,[{},{right:i>=15?1:0,thrust:1}])
  }
  assert.equal(beam.p[0].rocketHits,0)
})
