import test from 'node:test'
import assert from 'node:assert/strict'
import {clone,HZ,create,step} from '../src/core.ts'
import {specials,pointsByCard as previous,singlePack} from '../src/payload.ts'
import {missiles,pointsByCard,railTicks,runs,canBegin,podPause} from '../src/e6/weapons.ts'
import {sense} from '../src/e6/observe.ts'
import {setRange} from '../src/e6/range.ts'
import {nextSpeed} from '../src/e6/guidance.ts'
import {inbound} from '../src/e6/inbound.ts'
import {replayBetween} from '../src/interpolate.ts'
import {e6Step as fly,e6For,e5Step as old} from '../tools/envelope/physical.mjs'
import {practice,exercise} from '../tools/envelope/e6-range.mjs'
import {warning} from '../src/warning.ts'
import {trainingPilot} from '../src/training.ts'

function tick(s,command={},red={}){
  fly(s,[{lever:.26,...command},{lever:.26,...red}])
}
const wait=(s,n,c={})=>{for(let i=0;i<n;i++)tick(s,c)}
test('E6 · 保持 E5 飞行包线，裁判、旧演示与经典模式不走新装备',()=>{
  const court=e6For(true,true)
  assert.equal(e6For(true,false),fly)
  assert.equal(e6For(false,false),court)
  for(const route of ['flaps','crossing','handling'])assert.equal(e6For(true,false,route),court)
  const setup={physics:'realistic',blue:{gun:'stream',pack:'PPSSNNFF',jet:'volt'}}
  const a=fly.create(true,12,setup),b=old.create(true,12,setup)
  for(let i=0;i<360;i++){
    const cmds=[{rudder:i<20?.75:0,bodyAxes:i<20,right:i>180?.56:0,flaps:i<140,lever:1},{}]
    fly(a,cmds);old(b,cmds)
    for(const k of ['x','y','z','pitch','speed','bank','yaw','flapPosition'])assert.equal(a.p[0][k],b.p[0][k],k)
  }
  const c=create(false,12,setup),copy=clone(c)
  for(let n=0;n<150;n++){
    const input=[{fire:true,missile:true},{}]
    court(c,input);step(copy,input)
  }
  assert.deepEqual(c,copy)
  assert.throws(()=>setRange(b,'cross',old.trim))
  assert.throws(()=>setRange({...a,court:{}},'trail',fly.trim))
})
test('E6 · 六弹同一锁定节奏，近射长空可直击，横穿时雨燕最先建立转向',()=>{
  const trials=specials.map(id=>({id,trail:exercise(id,'trail'),cross:exercise(id,'cross')}))
  for(const {id,trail,cross} of trials){
    assert.equal(trail.acquired,36)
    assert.equal(cross.acquired,36)
    assert.equal(trail.ignition,runs[id].ignition)
    assert.equal(cross.firstTurn,runs[id].guide)
    assert.equal(trail.released,id==='twin'?2:1)
    assert.equal(trail.loss,pointsByCard[id]*trail.released)
    assert.ok(pointsByCard[id]>previous[id])
  }
  const s=trials.find(r=>r.id==='swift'),l=trials.find(r=>r.id==='horizon')
  assert.ok(s.cross.firstTurn<=2&&s.cross.loss>0)
  assert.equal(l.cross.released,1)
  assert.equal(l.cross.loss,0)
  assert.equal(l.trail.loss,pointsByCard.horizon)
  assert.ok(l.cross.firstTurn>l.cross.ignition&&l.cross.ignition>20)
  assert.equal(exercise('horizon','far').loss,pointsByCard.horizon)
})
test('E6 · 发射前的预热与伪射程下限消失，离架后仍有滑行、加速、转向和滑翔',()=>{
  const s=practice('horizon','far'),a=s.p[0]
  assert.equal(a.warming,0)
  assert.equal(sense(s,0).loadout.minRange,0)
  assert.equal(sense(s,0).loadout.horizonWait,0)
  wait(s,35,{missile:true})
  assert.equal(s.projectiles.length,0)
  tick(s,{missile:true})
  const p=s.projectiles[0],initial=p.pace
  assert.equal(p.engineOn,false)
  const {ignition,guide,burn}=runs.horizon
  wait(s,ignition-1)
  assert.ok(p.pace<initial&&!p.engineOn)
  tick(s)
  assert.ok(p.engineOn&&p.pace>initial)
  wait(s,guide-ignition-1)
  assert.equal(p.arc,0)
  tick(s)
  assert.ok(p.arc>0)
  wait(s,ignition+burn-guide)
  assert.ok(s.projectiles.includes(p)&&!p.engineOn)
  const speed=p.pace
  tick(s)
  assert.ok(p.pace<speed)
  const historical=old.create(false,100,{physics:'realistic',blue:{gun:'classic',pack:'LL------',missile:'horizon'}})
  assert.equal(historical.p[0].warming,9*HZ)
  assert.equal(sense(historical,0).loadout.minRange,1500)
})
test('E6 · 双轨在同一步分别离架，重弹占两格，换组不绕过准备时间',()=>{
  const s=practice('twin','trail','classic','falcon','DDRRSSFF'),a=s.p[0]
  wait(s,35)
  const prior=clone(s)
  tick(s,{missile:true})
  assert.equal(a.stock,'--RRSSFF')
  assert.equal(a.rockets,3)
  assert.equal(a.salvo??0,0)
  assert.equal(new Set(s.projectiles.map(p=>p.id)).size,2)
  assert.equal(new Set(s.projectiles.map(p=>p.lane)).size,2)
  assert.deepEqual(s.projectiles.map(p=>p.born),[36,36])
  assert.equal(a.recycle,railTicks)
  const before=replayBetween(prior,s,.99)
  assert.equal(before.p[0].stock,prior.p[0].stock)
  assert.equal(before.projectiles.length,0)
  assert.notEqual(warning(before,1).stage,'incoming')
  assert.equal(warning(replayBetween(prior,s,1),1).stage,'incoming')
  wait(s,railTicks-1,{select:'comet',missile:true})
  assert.equal(a.resultHits,2)
  assert.equal(a.missile,'comet')
  assert.equal(a.lock,0)
  assert.equal(a.rocketHits,2)
  assert.equal(a.rockets,3)
  wait(s,36,{missile:true})
  assert.equal(a.stock,'----SSFF')
  assert.equal(a.rockets,2)
  assert.equal(s.projectiles.filter(p=>p.card==='comet').length,1)
})
test('E6 · 已离架的武器独立运动，能同时跟踪两枚，先到威胁与最近距离分开报告',()=>{
  const s=practice('horizon','far','classic','falcon','MMLLSSFF')
  wait(s,36,{missile:true})
  const a=s.p[0]
  tick(s,{select:'standard'})
  assert.ok(a.flight>0&&a.missile==='standard')
  wait(s,railTicks-1)
  assert.ok(canBegin(a))
  // Move the target inside the second lock range for this fixture only.
  s.p[1].z=s.p[0].z-2880
  wait(s,36,{missile:true})
  assert.equal(s.projectiles.length,2)
  const fork=clone(s)
  for(let t=0;t<85;t++){
    const red={flare:t===11,right:t<25?.35:0}
    tick(s,{},red);tick(fork,{},red)
  }
  assert.deepEqual(s,fork)
  const q=practice('horizon','far'),target=q.p[1]
  wait(q,36,{missile:true})
  const far=q.projectiles[0]
  q.tick=130
  Object.assign(far,{x:target.x,y:target.y,z:target.z+690,pace:23,dx:0,dy:0,dz:-1})
  q.projectiles.push({...far,id:far.id+1,z:target.z+330,pace:6,card:'swift'})
  const o=sense(q,1)
  assert.equal(o.incomingCount,2)
  assert.equal(o.incomingType,'horizon')
  assert.equal(o.incomingRange,330)
  assert.equal(inbound(q,1).range,690)
})
test('E6 · 雨燕落空没有补发，六弹离开动力段后急转都更耗速',()=>{
  const s=practice('swift','trail')
  wait(s,36,{missile:true})
  const a=s.p[0]
  s.projectiles[0].remaining=1
  tick(s)
  assert.ok(!a.followUp&&!a.repeatShot&&!a.retryRest)
  assert.equal(sense(s,0).loadout.retry,false)
  assert.equal(a.recycle,railTicks-1)
  for(const id of specials){
    const r=runs[id],age=r.burn+r.ignition+1
    assert.equal(missiles[id].cycle,railTicks)
    assert.ok(nextSpeed(id,age,12,1,.85)<nextSpeed(id,age,12,0,.85))
    assert.ok(nextSpeed(id,age,12,0,.85)<12)
    assert.ok(singlePack(id).length===8)
  }
})
test('E6 · 三门实弹和双岚按实际弹丸核对首秒火力，分离统计，首届射击不变',()=>{
  function fire(sim,gun){
    const s=sim.create(true,92,{blue:{gun,pack:'PPSSNNFF'},physics:'realistic'})
    let primary=0,pod=0,frames=[]
    for(let i=0;i<HZ;i++){
      sim(s,[{fire:true},{}])
      for(const p of s.projectiles)if(p.born===s.tick){
        if(p.gun==='pod'){pod+=p.power;if(p.lane===-1)frames.push(p.born)}
        else primary+=p.power
      }
    }
    return {primary,pod,frames}
  }
  for(const g of ['classic','stream','heavy']){
    const v=fire(fly,g),before=fire(old,g)
    assert.ok(v.primary<before.primary)
    assert.ok(v.pod<before.pod)
    assert.deepEqual(v.frames,[1,4,7,7+podPause,10+podPause,13+podPause])
    if(g==='stream'){
      assert.deepEqual([before.primary,before.pod],[84,36])
      assert.deepEqual([v.primary,v.pod],[50,24])
    }
    assert.deepEqual(fire(old,g),before)
  }
})
test('E6 · 全装陪练沿用同一套发射规则，另两档的训练用途保留',()=>{
  const s=practice('horizon','far')
  const view=sense(s,0),trigger=()=>({fire:true,missile:true})
  assert.ok(trainingPilot(view,'ace',trigger).missile)
  assert.ok(!trainingPilot(view,'hunter',trigger).missile)
  assert.ok(!trainingPilot(view,'rookie',trigger).missile)
})
