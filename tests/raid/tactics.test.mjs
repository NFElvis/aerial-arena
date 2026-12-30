import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'

const {createRaid,stepRaid,senseRaid,Recorder,Projection}=await loadEngine(await buildEngine())
const solo=(await settings(['--team','1','--rules','R3','--seed','1415'])).config
const pair=(await settings(['--team','2','--rules','R3','--seed','7100'])).config

// Keep geometry fixed for the flight-control tests. Only the decision to
// start is supplied externally. All movement goes through the normal solver.
function fly(mode,speed,broken=false){
  const s=createRaid(solo),a=s.p[0],events=[]
  delete a.powerUnit
  a.modules.vector.disabled=broken
  for(const [i,p] of s.p.entries())Object.assign(p,{x:0,y:1700,z:300+i*670,
    speed,vx:0,vy:0,vz:-speed,yaw:0,pitch:.05,bank:0})
  let alpha=0,climb=-Infinity,dive=Infinity
  for(let n=0;n<400;n++){
    const {x,y,z}=a
    stepRaid(s,[{vector:n?0:mode},{}])
    // Attitude can move ahead of the flight path. Position cannot jump.
    assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z)<6)
    assert.ok(Number.isFinite(a.speed+a.alpha+a.normalG+a.bank+a.pitch+a.yaw))
    alpha=Math.max(alpha,a.alpha);climb=Math.max(climb,a.vy);dive=Math.min(dive,a.vy)
    events.push(...s.events.filter(e=>e.type==='maneuver'))
    if(!a.tactics.mode)break
  }
  assert.equal(a.tactics.mode,0)
  assert.equal(events.length,broken?0:1)
  if(!broken){
    assert.equal(events[0].actor,0)
    assert.ok(events[0].detail)
    assert.ok(a.tactics.next>s.tick)
  }
  return {a,alpha,climb,dive}
}

test('R3 · 矢量反咬让机头越过垂直、损失空速，作动器失效时无法启动',()=>{
  const flip=fly(5,175)
  assert.ok(flip.alpha>Math.PI/2)
  assert.ok(flip.a.speed<150)
  const broken=fly(5,175,true)
  assert.equal(broken.a.vectorBurn,0)
  assert.ok(broken.alpha<.2)
})

test('R3 · 翻顶和倒扣都反转航向，分别爬升和俯冲；脱离提速再折返',()=>{
  const up=fly(6,216),down=fly(7,216)
  assert.ok(up.a.y>2000&&up.climb>120)
  assert.ok(down.a.y<1400&&down.dive< -120)
  for(const {a} of [up,down])assert.ok(a.vz>80)
  assert.ok(fly(8,150).a.speed>165)
  assert.ok(Math.abs(fly(9,211).a.yaw)>.7)
})

test('R3 · 预警只通知被瞄准者，不交出瞄点，也不覆盖真人或外部驾驶员的输入',()=>{
  const s=createRaid(pair),a=s.p[0]
  a.arsenal={kind:'sun',charge:52,age:12,target:1,aim:[10,20,30]}
  a.frostTarget=2;a.frostWindup=17
  const lead=senseRaid(s,1)
  assert.deepEqual(lead.warning,{kind:'sun',ticks:40})
  assert.equal(lead.other.arsenal,undefined)
  assert.equal(lead.other.tactics,undefined)
  assert.deepEqual(senseRaid(s,2).warning,{kind:'frost',ticks:13})
  assert.equal(senseRaid(s,0).warning,undefined)
  a.arsenal.age=71
  assert.deepEqual(senseRaid(s,1).warning,{kind:'sun',ticks:0})
  delete a.powerUnit
  const manual={right:.24,up:-.1,thrust:.18,boost:false,flare:false}
  stepRaid(s,[{},manual,{}])
  assert.deepEqual(s.actions[1],manual)
  for(const rules of ['R1','R2']){
    const old=createRaid({...pair,rules})
    old.p[0].frostTarget=1;old.p[0].frostWindup=17
    assert.equal(senseRaid(old,1).warning,undefined)
    assert.equal(old.p[0].tactics,undefined)
  }
})

test('R3 · 回放重算与中途跳转都应保留机动、预警和真实航迹',()=>{
  const s=createRaid(pair),rec=new Recorder(pair),events=[]
  let sample
  while(!s.winner){
    stepRaid(s);rec.append(s)
    events.push(...s.events)
    if(!sample&&s.p[0].tactics.mode&&s.tick-s.p[0].tactics.since>18){
      const {x,y,z,tactics}=s.p[0]
      sample={tick:s.tick,x,y,z,tactics:structuredClone(tactics)}
    }
  }
  assert.ok(sample)
  const replay=new Projection(JSON.parse(JSON.stringify(rec.finish(s))))
  assert.equal(replay.index(),true)
  assert.deepEqual(replay.events,events)
  assert.deepEqual(replay.state.damage,s.damage)
  const {x,y,z,tactics}=replay.seek(sample.tick).p[0]
  assert.deepEqual({tick:sample.tick,x,y,z,tactics},sample)
})
