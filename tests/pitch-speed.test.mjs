import test from 'node:test'
import assert from 'node:assert/strict'
import previous from '../docs/reports/energy-e3.json' with {type:'json'}
import report from '../docs/reports/energy-e4.json' with {type:'json'}
import {clone,create,HZ,step} from '../src/core.ts'
import {newCourt} from '../src/contestRules.ts'
import {matchSetup} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {defaultPack} from '../src/payload.ts'
import {FlightControls} from '../src/controls.ts'
import {loadEnvelope,designs,payload,dragParts} from '../src/e2/model.ts'
import {physical} from '../src/e2/instruments.ts'
import {performanceAt} from '../src/e2/envelope.ts'
import {linkedTestPoint,comparisonStart} from '../src/e2/entry.ts'
import {rating} from '../src/e4/limits.ts'
import {energyTour} from '../src/energyTour.ts'
import {crossing} from '../src/terrain.ts'
import {e4Step as fly,entryStep as old,e4For} from '../tools/envelope/physical.mjs'
import {start,halfTurn} from '../tools/envelope/e2-bench.mjs'
import {capture,entry} from '../tools/envelope/e3-bench.mjs'
import {route} from '../tools/envelope/e2-routes.mjs'
import {profile,release,releaseChecks} from '../tools/envelope/e4-bench.mjs'

const fast=['falcon','volt']
const ready=(jet,kmh=916,height=1500,pack=defaultPack)=>start(jet,kmh,height,pack,fly)
const stepOne=(s,input={})=>fly(s,[{lever:1,...input},{}])
const assertTravel=a=>{
  assert.ok(Number.isFinite(a.pitch+a.yaw+a.speed+a.normalG+a.pitchVelocity))
  for(const k of ['surfacePitch','surfaceYaw','surfaceRoll'])assert.ok(Math.abs(a[k])<=1,k)
}

test('E4 · 指定空速的试飞链接仅适用于云岬自由飞行，旧链接保持原速',()=>{
  const point=extra=>linkedTestPoint(new URLSearchParams({map:'coast',fly:'free',start:'entry',...extra}))
  for(const kmh of ['150','666','916','1050','1300','1500']){
    assert.deepEqual(point({kmh}),{height:1500,kmh:Number(kmh)})
  }
  for(const kmh of ['','-200','0','149','1501','1e3','Infinity','1000.5','1200km/h']){
    assert.deepEqual(point({kmh}),{height:1500,kmh:916})
  }
  assert.equal(point({}),comparisonStart)
  for(const cfg of [{map:'city'},{fly:'duel'},{physics:'classic'},{start:''},{fly:''}]){
    assert.equal(point({kmh:'1050',...cfg}),undefined)
  }
})

test('E4 · 首届、经典、既有演示隔离，两代试飞能同时运行',()=>{
  for(const route of [undefined,'energy','trial'])assert.equal(e4For(true,false,route),fly)
  const original=e4For(false,false)
  assert.notEqual(original,fly)
  for(const route of ['tracking','power','handling','tour','flaps'])assert.equal(e4For(true,false,route),original)
  assert.equal(e4For(true,true),original)
  assert.equal(fly.revision,'E4')
  assert.equal(fly.comparison,old)
  const setup=matchSetup(new URLSearchParams({jet:'falcon',red_jet:'volt'}))
  const cup=create(false,831,setup)
  assert.ok(cup.p.every(a=>!physical(a)&&!rating(a)))
  assert.ok(old.create(false,831,setup).p.every(a=>a.flightModel==='E3'&&!rating(a)))
  assert.deepEqual(fly.create(false,831,setup).p.map(a=>physical(a)&&rating(a)),[9.9,10])
  cup.court=newCourt()
  const copy=clone(cup),classic=clone(cup)
  for(let i=0;i<3*HZ;i++){
    const input=[1,-1].map(side=>({up:i<30?side:0,bodyAxes:i<30,lever:1}))
    step(cup,input);fly(copy,input);original(classic,input)
    if(i===30)assert.deepEqual(copy,cup)
  }
  assert.deepEqual(copy,cup)
  assert.deepEqual(classic,cup)
})

test('E4 · 各机松杆后从三秒内的每个峰值量回摆，并限制继续转头的幅度',()=>{
  const [before,now]=releaseChecks()
  assert.equal(now.total,280)
  assert.equal(now.unassisted,now.total)
  assert.equal(now.highSpeed,160)
  assert.ok(now.meanDrop<.22&&now.worstDrop<.55)
  assert.ok(now.drift<.4&&now.drift<before.drift)
  assert.ok(now.meanDrop<.08*before.meanDrop&&now.maxStallTicks<=before.maxStallTicks)
  for(const jet of jetIds)for(const key of ['pull','dive'])for(const expert of [false,true]){
    const cfg={jet,key,expert},r=release(cfg)
    assert.ok(r.airborne&&!r.assisted&&!r.stallTicks&&r.maxTravel<=1,JSON.stringify(cfg))
    assert.ok(Math.abs(r.pitch-r.after)<.45&&r.dropback<.42,JSON.stringify(cfg))
    // The path keeps turning under lift. Directly snapping velocity to the
    // nose would eliminate this difference at release.
    assert.ok(Math.abs(r.pitch-r.slope)>3)
    assert.ok(Math.abs(r.after-r.pathAfter)<Math.abs(r.pitch-r.slope))
  }
})

test('E4 · 俯仰配合滚转或脚舵，一起松开或继续按横向键均能卸载',()=>{
  for(const jet of jetIds)for(const key of ['pull','dive'])
    for(const side of ['bankLeft','bankRight','yawLeft','yawRight'])for(const keepSide of [0,12]){
      const cfg={jet,key,side,keepSide},r=release(cfg)
      const id=JSON.stringify(cfg)
      assert.ok(r.airborne&&!r.assisted&&!r.stallTicks&&r.maxTravel<=1,id)
      assert.ok(r.dropback<.65,id+' '+r.dropback)
    }
})

test('E4 · 新指令首帧接手，松杆中途复制状态可逐帧复演',()=>{
  for(const jet of jetIds)for(const key of ['pull','dive']){
    const s=ready(jet),a=s.p[0],c=new FlightControls()
    c.lever=1;c.down(key,false)
    for(let i=0;i<30;i++)stepOne(s,c.steer(a,false,[0,0]))
    assert.equal(a.pitchCenter,1)
    c.keys.delete(key)
    stepOne(s,c.steer(a,false,[0,0]))
    assert.equal(a.pitchCenter,2)
    const reversed=clone(s)
    stepOne(reversed,{up:key==='pull'?-1:1,bodyAxes:true})
    assert.equal(reversed.p[0].pitchCenter,1)
    for(const action of [{level:true},{right:.1},{roll:1},{cursorX:.1,cursorY:0,skyTarget:true}]){
      const fresh=clone(s)
      stepOne(fresh,action)
      assert.equal(fresh.p[0].pitchCenter,0,JSON.stringify(action))
    }
    const copy=clone(s)
    for(let n=0;n<4*HZ;n++){
      stepOne(s);stepOne(copy)
      assertTravel(a)
      if(n%HZ===0)assert.deepEqual(copy,s)
    }
    assert.equal(a.pitchCenter,0)
    assert.deepEqual(s,copy)
  }
})

test('E4 · 失速时仍能放下机头，低速重新配平后松杆辅助退出',()=>{
  for(const jet of jetIds)for(const kmh of [300,350]){
    const s=ready(jet,kmh),a=s.p[0]
    let stall=false
    for(let i=0;i<9*HZ;i++){
      stepOne(s,i<30?{up:1,bodyAxes:true}:{})
      assertTravel(a)
      stall||=a.stalled
      assert.ok(!a.respawned&&!a.lowAssist)
    }
    assert.ok(stall&&!a.stalled,jet)
    assert.equal(a.pitchCenter,0,jet)
    assert.ok(a.speed*3.6>kmh)
  }
})

test('E4 · 默认低空辅助接管松杆俯冲，允许安全穿桥，关闭辅助后保留碰撞',()=>{
  for(const jet of jetIds){
    const s=ready(jet,1450,500),a=s.p[0]
    let assisted=0
    for(let i=0;i<9*HZ;i++){
      stepOne(s,i<90?{bodyAxes:true,up:-1}:{})
      if(i<90)assert.ok(!a.lowAssist)
      if(a.lowAssist){assisted++;assert.equal(a.pitchCenter,0)}
      assert.ok(!a.crashed&&!a.respawned,jet)
      assertTravel(a)
    }
    assert.ok(assisted&&a.z<crossing.z-36,jet)
  }
  for(const [height,lowAssist,collision] of [[78,true,false],[112,false,true],[112,true,false]]){
    const s=ready('volt'),a=s.p[0]
    Object.assign(a,{z:crossing.z+420,y:height})
    fly.trim(a)
    let reset=false,assist=false
    for(let i=0;i<2*HZ;i++){
      stepOne(s,{lowAssist})
      reset||=a.respawned
      assist||=a.lowAssist
    }
    assert.equal(reset,collision)
    assert.equal(assist,height===112&&lowAssist)
    if(height===78)assert.ok(a.y<crossing.deck-13)
  }
})

test('E4 · 两机依靠升力余量和载重放宽指令，损伤和高空仍受限',()=>{
  for(const jet of jetIds){
    const a=ready(jet,1050).p[0],base=designs[jet].positive
    assert.equal(payload(a).mass,750)
    const limit=(kmh,height,pack)=>loadEnvelope(ready(jet,kmh,height,pack).p[0]).limit
    assert.equal(limit(550,500),base)
    assert.equal(loadEnvelope(a).negative,designs[jet].negative)
    const expected=rating(a)||base
    assert.equal(loadEnvelope(a).limit,expected)
    assert.equal(limit(1050,1500,'--------'),expected)
    if(fast.includes(jet)){
      assert.ok(limit(800,500)>limit(800,3000))
      assert.ok(limit(1050,1500,'RRMSLLNB')<expected)
      assert.ok(limit(1050,1500,'RRMSLLNB')>base)
    }else assert.equal(limit(800,500),base)
    const previous=start(jet,1050,1500,defaultPack,old).p[0]
    const now=performanceAt(a),prior=performanceAt(previous)
    if(fast.includes(jet)){
      assert.ok(now.instant.rate>prior.instant.rate)
      assert.ok(now.instant.ps<prior.instant.ps)
      assert.ok(Math.abs(now.steady.rate-prior.steady.rate)<.0001)
    }else assert.deepEqual(now,prior)
    assert.deepEqual(dragParts(a,.9,.75,0,0),dragParts(previous,.9,.75,0,0))
    assert.equal(dragParts(a,.9,.50,0,0).induced,4*dragParts(a,.9,.25,0,0).induced)
    a.tail=.2;a.wing=.35;a.hull=.1
    assert.ok(loadEnvelope(a).limit<base)
  }
})

test('E4 · 高速左右大弯在 90° 和 180° 都缩短，用掉的速度计入出弯',()=>{
  for(const jet of jetIds)for(const kmh of [550,800,916,1050,1200])for(const sign of [-1,1]){
    const turn=run=>halfTurn(jet,kmh,1500,sign,defaultPack,run,true)
    const prev=turn(old),now=turn(fly),id=[jet,kmh,sign].join('/')
    if(!fast.includes(jet)||kmh<800){
      assert.deepEqual(now,prev,id)
      continue
    }
    assert.ok(now.quarter<prev.quarter&&now.sec<prev.sec,id)
    assert.ok(now.exit<prev.exit&&now.energyChange<prev.energyChange,id)
    assert.ok(now.peakG<=rating(ready(jet).p[0])+.05&&!now.stalled,id)
    assert.ok(Math.abs(now.deltaHeight)<6&&Math.abs(now.quarterHeight)<6,id)
    if(kmh<916)continue
    assert.ok(now.sec<=prev.sec*.93,id)
    const n=entry({jet,kmh,sign},fly).marks[HZ],p=entry({jet,kmh,sign},old).marks[HZ]
    assert.ok(n.nose>p.nose&&n.course>p.course,id)
  }
})

test('E4 · 正侧、斜向、反打和移动瞄准要持续跟上，不能只扫过一次',()=>{
  for(const jet of fast)for(const sign of [-1,1])for(const kmh of [916,1050,1200]){
    for(const variant of [{},{reverse:true},{elevation:8},{elevation:-6},{drift:5}]){
      const cfg={jet,kmh,sign,bearing:20,...variant},a=capture(cfg,fly),b=capture(cfg,old)
      assert.ok(a.held&&b.held&&a.held<=b.held&&!a.lost,JSON.stringify(cfg))
    }
  }
})

test('E4 · 五机报告与实飞一致，首秒、两个过线时刻和接管不互相干扰',()=>{
  assert.equal(report.revision,fly.revision)
  assert.equal(report.hz,HZ)
  assert.equal(report.pack,defaultPack)
  assert.deepEqual(report.samples.map(s=>s.jet),jetIds)
  for(const row of report.samples){
    const {jet}=row,b=previous.samples.find(s=>s.jet===jet)
    assert.deepEqual(profile(jet),row)
    assert.deepEqual(row.e3,b.turns.find(t=>t.kmh===916))
    for(const k of ['massKg','stallKmh','levelTopKmh','sustainKmh','sustainRate'])assert.equal(row[k],b[k])
    const setup=matchSetup(new URLSearchParams({jet,pack:defaultPack}))
    const {chapters,frames,comparison}=energyTour(setup,fly)
    assert.equal(chapters.length,5)
    const tick=t=>Math.round(t*HZ)
    const gates=[fly,old].map(run=>halfTurn(jet,916,1500,1,defaultPack,run,true))
    const later=Math.max(...gates.map(g=>tick(g.quarter)))
    assert.equal(chapters[2],tick(gates[0].quarter))
    assert.equal(chapters[3],tick(gates[0].sec))
    assert.equal(comparison[later],comparison[later+2*HZ])
    for(const [i,g]of gates.entries()){
      const label=(i?'E3':'E4')+'  '
      assert.ok(comparison[HZ].split('\n')[i].startsWith(label+'首秒'))
      const when=t=>comparison[t].split('\n')[i]
      const stamp=label+'90° '+g.quarter.toFixed(2)+' 秒  ·  '+Math.round(g.quarterSpeed)+' km/h'
      assert.ok(!when(tick(g.quarter)-1).includes('90° '))
      assert.ok(when(tick(g.quarter)).startsWith(stamp))
      assert.ok(when(later).startsWith(stamp))
      assert.ok(when(chapters[4]).startsWith(label+'出弯 '+g.sec.toFixed(2)+' 秒'))
    }
    const frame=chapters[2],s=clone(frames[frame]),a=s.p[0],c=new FlightControls()
    c.lever=1;c.cursor.resume(a);c.pointer(a,60,0,720,1,0,false,true,1280)
    fly(s,[c.steer(a,false,[0,0]),{}])
    assert.deepEqual(s,frames[frame+1])
  }
})

test('E4 · 高速转弯提前探测窄山脊，低空辅助仍可关闭',()=>{
  const cases=[
    {map:'pillars',jet:'falcon',kmh:1120,mode:'half',yaw:.94},
    {map:'pillars',jet:'volt',kmh:1120,mode:'full',yaw:.94},
    {map:'canyon',jet:'volt',kmh:1120,mode:'full',yaw:-.61}
  ]
  for(const opt of cases){
    const on=route({...opt,seconds:22},fly)
    const off=route({...opt,seconds:22,lowAssist:false},fly)
    assert.ok(on.assist>0&&on.crash===0,JSON.stringify(on))
    assert.equal(off.assist,0)
  }
})
