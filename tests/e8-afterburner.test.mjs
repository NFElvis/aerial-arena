import test from 'node:test'
import assert from 'node:assert/strict'
import {HZ,BRAIN,clone} from '../src/core.ts'
import {jetIds,fleet} from '../src/fleet.ts'
import {packReserve} from '../src/payload.ts'
import {sense} from '../src/e6/observe.ts'
import {paceBoost,recoveryCountdown} from '../src/e8/afterburner.ts'
import {e7Step,e8Step} from '../tools/envelope/physical.mjs'

function flight(jet='falcon',pack='MMMMSSLB',fly=e8Step){
  const blue={jet,gun:'classic',missile:'standard',pack}
  return fly.create(true,382,{map:'coast',physics:'realistic',blue})
}
function run(s,ticks,boost,fly=e8Step){
  for(let i=0;i<ticks;i++)fly(s,[{lever:1,boost},{}])
  return s.p[0]
}
function near(a,b){assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)}

test('E8 · 五种机体和零到两舱均需连续停喷 2 秒，原耗量与回充速率不变',()=>{
  for(const jet of jetIds)for(const pack of ['MMMMMMMM','MMMMSSLB','MMSLFFBB']){
    const s=flight(jet,pack),a=run(s,HZ,true)
    const left=a.boost
    near(left,100-fleet[jet].drain/packReserve(pack))
    assert.equal(recoveryCountdown(a),'')
    assert.equal(run(s,HZ,false).boost,left)
    assert.equal(recoveryCountdown(a),'1.0s')
    const copy=clone(s)
    assert.equal(run(s,HZ,false).boost,left)
    assert.equal(recoveryCountdown(a),'')
    near(run(s,1,false).boost,left+fleet[jet].charge/packReserve(pack)/HZ)
    run(copy,HZ+1,false)
    assert.deepEqual(copy,s)
  }
})

test('E8 · 余量可立即复燃，哪怕只点火一帧也重算等待，另一架独立回充',()=>{
  const s=e8Step.create(false,51,{map:'coast',physics:'realistic'})
  const [a,b]=s.p
  e8Step(s,[{boost:true},{boost:true}])
  const left=a.boost,other=b.boost
  run(s,2*HZ-1,false)
  assert.equal(recoveryCountdown(a),'0.1s')
  run(s,1,true)
  assert.ok(a.boosting&&a.boost<left)
  const less=a.boost
  assert.equal(b.boost,other)
  run(s,1,false)
  assert.ok(b.boost>other)
  assert.equal(run(s,2*HZ-1,false).boost,less)
  assert.ok(run(s,1,false).boost>less)
})

test('E8 · 每 0.4 秒喷 0.1 秒无法回本，耗空后长按不会自动点火，松开可恢复',()=>{
  const s=flight(),old=flight('falcon','MMMMSSLB',e7Step)
  for(let i=0;i<10;i++){
    run(s,BRAIN,true)
    run(s,3*BRAIN,false)
    run(old,BRAIN,true,e7Step)
    run(old,3*BRAIN,false,e7Step)
  }
  const a=s.p[0]
  near(a.boost,82.4)
  assert.equal(old.p[0].boost,100)
  assert.equal('boostWait' in old.p[0],false)
  run(s,8*HZ,true)
  assert.equal(a.boost,0)
  assert.equal(a.boosting,false)
  run(s,3*HZ,false)
  assert.ok(a.boost>0)
  assert.ok(run(s,1,true).boosting)
})

test('E8 · 发动机失效不会产生假点火，触地复位清空停喷计时',()=>{
  const s=flight(),a=s.p[0]
  a.engine=1
  run(s,3,true)
  assert.ok(!a.boosting&&!recoveryCountdown(a))
  a.engine=0
  run(s,10,true)
  assert.ok(recoveryCountdown(run(s,1,false)))
  a.y=-1
  run(s,1,false)
  assert.ok(a.respawned)
  assert.equal(a.boost,100)
  assert.equal(recoveryCountdown(a),'')
})

test('E8 · 内置驾驶员耗尽会松手，平时至少攒够 0.8 秒，避险可提前用余量',()=>{
  const o=sense(flight(),0),a=o.self
  Object.assign(o,{obstacleAhead:null,incomingTime:null})
  const cmd=Object.freeze({boost:true,thrust:1,right:1,fire:true})
  const reserved={...cmd,boost:false}
  a.boost=0
  assert.deepEqual(paceBoost(o,cmd),reserved)
  a.boost=2
  assert.deepEqual(paceBoost(o,cmd),reserved)
  assert.equal(paceBoost({...o,incomingTime:1},cmd),cmd)
  a.boosting=true
  assert.equal(paceBoost(o,cmd),cmd)
  a.boosting=false
  a.boost=15
  assert.equal(paceBoost(o,cmd),cmd)
  assert.equal(paceBoost(o,reserved),reserved)
})
