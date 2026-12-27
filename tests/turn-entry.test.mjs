import test from 'node:test'
import assert from 'node:assert/strict'
import baseline from '../docs/reports/energy-e2.json' with {type:'json'}
import report from '../docs/reports/energy-e3.json' with {type:'json'}
import {clone,create,HZ,step} from '../src/core.ts'
import {newCourt} from '../src/contestRules.ts'
import {FlightControls} from '../src/controls.ts'
import {matchSetup} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {defaultPack} from '../src/payload.ts'
import {energyTour} from '../src/energyTour.ts'
import {comparisonFor} from '../src/flightComparison.ts'
import {loadEnvelope,designs} from '../src/e2/model.ts'
import {physical} from '../src/e2/instruments.ts'
import {entryBlend,trackDrag} from '../src/e3/response.ts'
import {entryFor,entryStep as run,practiceStep as old} from '../tools/envelope/physical.mjs'
import {start,halfTurn,orbit} from '../tools/envelope/e2-bench.mjs'
import {entry,capture,profile} from '../tools/envelope/e3-bench.mjs'

test('E3 · 首届裁判、经典飞行和旧演示继续使用原规则',()=>{
  for(const route of [undefined,'trial','energy'])assert.equal(entryFor(true,false,route),run)
  for(const route of ['power','handling','tracking','flaps','tour'])assert.notEqual(entryFor(true,false,route),run)
  assert.notEqual(entryFor(true,true),run)
  assert.notEqual(entryFor(false,false),run)
  assert.equal(run.revision,'E3')
  assert.equal(run.comparison,old)
  const setup=matchSetup(new URLSearchParams({jet:'raven',red_jet:'volt'}))
  const cup=create(false,963,setup),practice=run.create(false,963,setup)
  assert.ok(practice.p.every(a=>physical(a)&&a.flightModel==='E3'))
  assert.ok(cup.p.every(a=>!physical(a)))
  cup.court=newCourt()
  const copy=clone(cup)
  for(let i=0;i<4*HZ;i++){
    const input=[1,-1].map(right=>({right,up:i<HZ?.2:0,lever:1,boost:i<HZ}))
    step(cup,input);run(copy,input)
    if(i%HZ===0)assert.deepEqual(copy,cup)
  }
  assert.deepEqual(copy,cup)
})

test('E3 · 低动压下与 E2 的速度、姿态及舵量逐帧一致，高空按空气密度收敛',()=>{
  for(const jet of jetIds){
    const before=start(jet,450),after=start(jet,450,1500,defaultPack,run)
    assert.equal(entryBlend(after.p[0]),0)
    assert.ok(entryBlend(start(jet,800,3000).p[0])<entryBlend(start(jet,800,500).p[0]))
    for(let i=0;i<HZ;i++){
      const pair=[{right:i>30?-1:1,lever:1},{}]
      old(before,pair);run(after,pair)
      for(const k of ['speed','yaw','pitch','bank','vx','vy','vz','normalG','surfaceRoll','surfacePitch','surfaceYaw'])
        assert.equal(after.p[0][k],before.p[0][k],jet+' '+i+' '+k)
    }
    for(const kmh of [450,550])assert.deepEqual(halfTurn(jet,kmh),halfTurn(jet,kmh,1500,1,defaultPack,run))
  }
})

test('E3 · 各机左右入弯更早压坡、受力和改变航迹，保留原机体过载上限',()=>{
  for(const jet of jetIds)for(const sign of [-1,1])for(const kmh of [800,916,1050]){
    const cfg={jet,kmh,sign}
    const next=entry(cfg),prev=entry(cfg,old)
    const id=JSON.stringify(cfg)
    assert.ok(next.bank60>0&&next.bank60<prev.bank60,id)
    assert.ok(next.sixG>0&&next.sixG<prev.sixG,id)
    assert.ok(next.marks[18].nose>prev.marks[18].nose,id)
    for(const k of ['nose','course'])assert.ok(next.marks[HZ][k]>prev.marks[HZ][k],id+' '+k)
    assert.ok(next.course45<prev.course45,id)
    assert.ok(next.peak<=designs[jet].positive+.05,id)
  }
})

test('E3 · 固定指向、斜下方和半秒后反打均须早到并连续保持，扫过一次不算',()=>{
  for(const jet of jetIds)for(const sign of [-1,1])for(const extra of [
    {bearing:10},{bearing:20},{bearing:30},{elevation:-6},{elevation:8},{reverse:true}
  ]){
    const cfg={jet,sign,...extra},next=capture(cfg),prev=capture(cfg,old)
    const id=JSON.stringify(cfg)
    assert.ok(next.held&&prev.held&&next.held<prev.held,id)
    assert.equal(next.lost,0,id)
    assert.ok(next.lastSecond<.10,id)
  }
  // A short sample crossing the centre never satisfies the half-second guard.
  const short=capture({jet:'falcon',seconds:1})
  assert.ok(short.first)
  assert.equal(short.held,null)
})

test('E3 · 指向圈匀速横移，换机与降低输入频率时仍能稳定跟随',()=>{
  for(const jet of jetIds)for(const cadence of [1,2,3,4])for(const sign of [-1,1]){
    const cfg={jet,cadence,sign,drift:5},r=capture(cfg)
    assert.ok(r.held!==null&&r.held<2*HZ,JSON.stringify(cfg))
    assert.equal(r.lost,0)
    assert.ok(r.lastSecond<.75)
  }
})

test('E3 · 单次甩动、停手和反向不保留持续拖动的预测',()=>{
  const a=start('wisp',916,1500,defaultPack,run).p[0]
  const dt=1/HZ
  trackDrag(a,.08,0,dt)
  assert.equal(a.cursorRun,0)
  for(let i=0;i<HZ;i++)trackDrag(a,i%2?0:.003,0,dt)
  assert.ok(a.cursorRun>.2&&Math.abs(a.cursorVX-.09)<.0001)
  trackDrag(a,-.003,0,dt)
  assert.equal(a.cursorVX,0)
  assert.equal(a.cursorRun,0)
  for(let i=0;i<20;i++)trackDrag(a,0,.002,dt)
  assert.ok(a.cursorVY<0)
  for(let i=0;i<5;i++)trackDrag(a,0,0,dt)
  assert.deepEqual([a.cursorRun,a.cursorVX,a.cursorVY],[0,0,0])
  assert.ok(a.cursorBrake>0)
})

test('E3 · 机库按实测刷新，半圈保留高度支撑和耗能，定高转率与 E2 一致',()=>{
  assert.equal(report.revision,run.revision)
  assert.equal(report.hz,HZ)
  assert.equal(report.pack,defaultPack)
  assert.deepEqual(report.samples.map(r=>r.jet),jetIds)
  for(const row of report.samples){
    const {jet}=row,b=baseline.samples.find(r=>r.jet===jet)
    assert.deepEqual(profile(jet),row)
    const turn=row.turns.find(r=>r.kmh===916)
    assert.deepEqual(row.e2,b.turns.find(r=>r.kmh===916))
    assert.ok(turn.energyChange<0&&Math.abs(turn.deltaHeight)<3&&turn.sec<row.e2.sec,jet)
    assert.equal(turn.stalled,0)
    for(const k of ['massKg','stallKmh','levelTopKmh','burstKmh','burstRate','sustainKmh','sustainRate'])
      assert.equal(row[k],b[k],jet+' '+k)
    assert.deepEqual(comparisonFor(report)(jet).map(c=>c.value),[Math.round(row.gain3Kmh),
      +row.slow180Sec.toFixed(2),Math.round(turn.exit),+(row.mouseReverseTicks/HZ).toFixed(2)])
    const orbitTest=orbit(jet,row.burstKmh,1500,-1,defaultPack,run)
    assert.ok(Math.abs(orbitTest.error)<.035&&orbitTest.heightDrift<1&&!orbitTest.stall)
  }
})

test('E3 · 首秒观察点和出弯比较来自两条独立航迹，接管保留前一帧的转动',()=>{
  for(const jet of jetIds){
    const setup=matchSetup(new URLSearchParams({jet,pack:'RRMSLLNB'}))
    const {frames,comparison,chapters,trace}=energyTour(setup,run)
    assert.equal(chapters.length,5)
    assert.equal(chapters[1],HZ)
    const lines=comparison[HZ].split('\n')
    for(const [i,sim] of [run,old].entries()){
      const marks=entry({jet,pack:'RRMSLLNB'},sim).marks[HZ]
      assert.equal(lines[i],sim.revision+'  首秒  机头 '+marks.nose.toFixed(1)+'°  ·  航迹 '+marks.course.toFixed(1)+'°')
    }
    assert.equal(comparison[2*HZ],comparison[HZ])
    assert.equal(trace.trial.length,chapters[3]+1)
    assert.equal(comparison[chapters[4]],comparison.at(-1))
    assert.match(comparison.at(-1),/^E3  出弯 .*\nE2  出弯 /)
    const s=clone(frames[HZ]),c=new FlightControls()
    c.lever=1
    c.cursor.resume(s.p[0]);c.pointer(s.p[0],60,0,720,1,0,false,true,1280)
    run(s,[c.steer(s.p[0],false,[0,0]),{}])
    assert.deepEqual(s,frames[HZ+1])
  }
})

test('E3 · 满载、损伤和连续反打不会绕过舵面行程，模拟不依赖录像之外的状态',()=>{
  for(const jet of jetIds){
    const s=start(jet,1100,1500,'RRMSLLNB',run)
    const a=s.p[0],limit=loadEnvelope(a).limit
    a.tail=.35;a.wing=.25
    assert.ok(loadEnvelope(a).limit<limit)
    const copy=clone(s)
    for(let i=0;i<4*HZ;i++){
      const right=i%90<45?1:-1
      const input=[{right,up:.4,lever:1},{}]
      run(s,input);run(copy,input)
      for(const k of ['surfaceRoll','surfacePitch','surfaceYaw'])assert.ok(Math.abs(a[k])<=1)
      assert.ok(Number.isFinite(a.speed+a.normalG+a.rollVelocity))
    }
    assert.deepEqual(s,copy)
  }
})
