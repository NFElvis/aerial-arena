import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import reference from '../docs/reports/energy-e2.json' with {type:'json'}
import {densityRatio,soundSpeed} from '../src/airdata.ts'
import {clone,create,HZ,orientation,step} from '../src/core.ts'
import {newCourt} from '../src/contestRules.ts'
import {matchSetup} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {defaultPack,plans} from '../src/payload.ts'
import {takeSlot} from '../src/stores.ts'
import {designs,g,dragParts,engineForce,inducedFactor,inertiaOf,loadEnvelope,massOf,
  maxLift,payload,pressure,revision,stallSpeed,waveDrag,wing,wingArea} from '../src/e2/model.ts'
import {envelopeFor,performanceAt} from '../src/e2/envelope.ts'
import {integrate} from '../src/e2/forces.ts'
import {setTestPoint} from '../src/e2/entry.ts'
import {physical} from '../src/e2/instruments.ts'
import {turnCostHint} from '../src/flightHints.ts'
import {comparisonFor} from '../src/flightComparison.ts'
import {readout} from '../src/ratings.ts'
import current from '../docs/reports/energy-e7.json' with {type:'json'}
import {energyTour} from '../src/energyTour.ts'
import {route} from '../tools/envelope/e2-routes.mjs'
import {flight,practiceStep as run} from '../tools/envelope/physical.mjs'
import {bankTrial,energyHeight,halfTurn,line,orbit,profile,start} from '../tools/envelope/e2-bench.mjs'

const near=(x,y,tolerance=1e-8)=>assert.ok(Math.abs(x-y)<tolerance,x+' vs '+y)
const aircraft=(...args)=>start(...args).p[0]

test('E2 · 相同升力下诱导阻力与动压成反比，升力加倍时为四倍',()=>{
  for(const jet of jetIds){
    const a=aircraft(jet,700)
    const induced=(v,n)=>{
      const qS=pressure(a.y,v)*wingArea(a)
      const cl=massOf(a)*g*n/qS
      return qS*dragParts(a,v/soundSpeed(a.y),cl,0,0).induced
    }
    const d=induced(150,1)
    near(induced(150,2),4*d)
    near(induced(300,1),d/4)
    near(induced(150,1),induced(150,-1))
    assert.ok(d>0&&inducedFactor(jet)>0)
    assert.equal(waveDrag(jet,.4,0),0)
    assert.ok(waveDrag(jet,.87,1)>waveDrag(jet,.87,0))
    assert.ok(waveDrag(jet,1.075,0)>waveDrag(jet,1.5,0))
  }
})

test('E2 · 展开襟翼推迟低速失速，空速门槛随海拔、挂载和战损变化',()=>{
  for(const jet of jetIds){
    const a=aircraft(jet,600)
    const stall=stallSpeed(a)
    near(pressure(a.y,stall)*wingArea(a)*maxLift(a),massOf(a)*g,1e-6)
    assert.ok(stallSpeed({...a,y:3000})>stall)
    assert.ok(stallSpeed({...a,flapPosition:1})<stall)
    assert.ok(stallSpeed({...a,wing:.5})>stall)
    assert.ok(stallSpeed({...a,stock:'--------'})<stall)
    const peak=wing(a,designs[jet].critical,0)
    const deep=wing(a,designs[jet].critical+.2,0)
    near(peak.lift,maxLift(a))
    assert.ok(deep.lift<peak.lift&&deep.separation>peak.separation)
    assert.ok(wing(a,designs[jet].critical,.3).lift<peak.lift)
    assert.equal(performanceAt({...a,speed:stall*.7}),null)
    const clean=dragParts(a,.5,.3,0,0).total
    assert.ok(dragParts({...a,flapPosition:1},.5,.3,0,0).total>clean)
    assert.ok(dragParts(a,.5,.3,.2,0).total>clean)
  }
})

test('E2 · 实际离架释放质量、惯量与阻力，机炮吊舱关闭后仍挂在机翼上',()=>{
  const a=aircraft('falcon',800,1500,'RRMSLLNB')
  const before=massOf(a),i=inertiaOf(a),area=payload(a).area
  a.missile='comet'
  assert.equal(takeSlot(a),0)
  assert.equal(a.stock,'--MSLLNB')
  assert.equal(before-massOf(a),350)
  near(area-payload(a).area,.04)
  assert.ok(inertiaOf(a).every((v,n)=>v<i[n]))
  const pod=aircraft('falcon',800,1500,'PPMMSSSS')
  assert.deepEqual(payload({...pod,pod:false}),payload({...pod,pod:true}))
  assert.ok(payload(pod).area>payload(aircraft('falcon',800)).area)
  assert.deepEqual(payload(aircraft('falcon',800,1500,'--------')),{mass:0,area:0})
  assert.ok(line('falcon',666,3,0,false,1500,'--------').v>line('falcon',666,3,0,false,1500,'PPMMSSSS').v)
})

test('E2 · 推力随高度和战损下降，加力平滑起停，低油门开启也能达到同一峰值',()=>{
  for(const jet of jetIds){
    const a=aircraft(jet,800)
    const thrust=(changes={})=>engineForce({...a,...changes},1,0)
    near(thrust(),designs[jet].dry)
    near(thrust({surge:1,throttle:-1}),designs[jet].wet)
    assert.ok(thrust({surge:.4})>thrust()&&thrust({surge:.4})<thrust({surge:1}))
    assert.equal(thrust({surge:1,engine:1}),thrust({engine:1}))
    assert.ok(thrust({engine:.5})<thrust())
    assert.ok(engineForce(a,densityRatio(3000),.55)<engineForce(a,densityRatio(500),.55))
    assert.ok(line(jet,800,3,0,true).v>line(jet,800,3).v)
    const s=start(jet,800),p=s.p[0]
    p.throttle=p.lever=-.5
    for(let i=0;i<2*HZ;i++)run(s,[{lever:-.5,boost:true},{}])
    assert.ok(p.surge>.98&&p.speed>800/3.6)
    for(let i=0;i<2*HZ;i++)run(s,[{lever:-.5},{}])
    assert.ok(p.surge<.005)
    near(p.lever,-.5)
  }
})

test('E2 · 检查每个受力分量做功，俯冲滑翔可加速但机械能下降',()=>{
  for(const jet of jetIds){
    for(const angle of [-.55,0,.55])for(const throttle of [-1,1]){
      const a=aircraft(jet,840)
      const v=a.speed,alpha=.12
      Object.assign(a,{throttle,alpha,pitch:angle+alpha})
      const velocity=new Vector3(0,v*Math.sin(angle),-v*Math.cos(angle))
      const initial=energyHeight(a),rho=densityRatio(a.y),mach=v/soundSpeed(a.y)
      const force=engineForce(a,rho,mach)*Math.cos(alpha)
      const cd=dragParts(a,mach,wing(a,alpha,0).lift,0,0).total
      const drag=pressure(a.y,v)*wingArea(a)*cd
      const dt=1/120
      integrate(a,orientation(a),velocity,{normal:1,rollRate:0,direct:false},dt)
      a.speed=velocity.length()
      // At finite dt the force axes rotate. Compare to first-order specific power.
      near((energyHeight(a)-initial)/dt,(force-drag)*v/(g*massOf(a)),.35)
    }
    const s=start(jet,800,2500),a=s.p[0],initial=energyHeight(a)
    const angle=-.74
    Object.assign(a,{pitch:a.pitch+angle,vy:a.speed*Math.sin(angle),vz:-a.speed*Math.cos(angle),throttle:-1,lever:-1})
    let last=initial
    for(let i=0;i<3*HZ;i++){
      run(s,[{lever:-1},{}])
      assert.ok(energyHeight(a)<last)
      last=energyHeight(a)
    }
    assert.ok(a.speed>800/3.6&&a.y<2500)
  }
})

test('E2 · 旧的持续重拉计时器不直接扣能量，战损仍降低载荷上限',()=>{
  for(const jet of jetIds){
    const a=start(jet,916),b=clone(a)
    b.p[0].sustained=1
    const {limit,negative}=loadEnvelope(a.p[0])
    assert.deepEqual(loadEnvelope(b.p[0]),{limit,negative})
    const damaged=loadEnvelope({...a.p[0],wing:.5})
    assert.ok(damaged.limit<limit&&damaged.negative>negative)
    for(let i=0;i<3*HZ;i++){
      const cmd={right:1,lever:1}
      run(a,[cmd,{}]);run(b,[cmd,{}])
    }
    for(const field of ['x','y','z','speed','pitch','yaw','bank','normalG','alpha'])
      assert.equal(a.p[0][field],b.p[0][field],jet+' '+field)
  }
})

test('E2 · 低速受升力限制，高速受结构限制，中间存在最佳转向速度',()=>{
  for(const jet of jetIds)for(const height of [500,1500,3000])for(const pack of [...plans.map(p=>p.pack),'RRMSLLNB','--------']){
    const a=aircraft(jet,800,height,pack)
    const {points,best,peak,top}=envelopeFor(a)
    assert.ok(peak.speed>best.speed&&peak.rate>best.rate&&peak.speed<top)
    assert.ok(peak.rate>points[0].instant&&peak.rate>points.at(-1).instant&&peak.rate<35)
    assert.ok(points.every(p=>p.steady===null||p.steady<=p.instant+1e-7))
    const firstHeld=points.find(p=>p.steady!==null)
    assert.ok(performanceAt({...a,speed:firstHeld.speed/3.6}).steady.normal>=1)
    assert.ok(points.find(p=>p.speed===peak.speed).ps<0)
    assert.equal(points.at(-1).steady,null)
    assert.ok(points.find(p=>p.speed===top).levelPs>=0)
    assert.ok(points.find(p=>p.speed===top+5).levelPs<0)
    const fast=performanceAt({...a,speed:1150/3.6})
    near(fast.instant.bodyG,loadEnvelope(a).limit,1e-6)
  }
})

test('E2 · 用操纵量实际飞 12 秒，定高左右盘旋与力平衡曲线相符',()=>{
  for(const jet of jetIds)for(const height of [500,1500,3000]){
    const {best,peak}=envelopeFor(aircraft(jet,720,height))
    for(const sign of [1,-1])for(const v of [best.speed,peak.speed]){
      const r=orbit(jet,v,height,sign)
      assert.ok(Math.abs(r.error)<.035&&r.heightDrift<1&&r.speedDrift<.5&&!r.stall,
        [jet,height,sign,v,JSON.stringify(r)].join(' '))
    }
  }
})

test('E2 · 机库与试飞同源，四项分工保留，转弯损失的高度也计入能量',()=>{
  assert.equal(reference.revision,revision)
  assert.equal(reference.pack,defaultPack)
  assert.equal(reference.hz,HZ)
  assert.deepEqual(reference.samples.map(r=>r.jet),jetIds)
  for(const row of reference.samples){
    const {jet}=row
    assert.deepEqual(profile(jet),row)
    const reverse=halfTurn(jet,916,1500,-1),hard=row.turns.find(t=>t.kmh===916)
    near(reverse.exit,hard.exit,.01)
    near(reverse.sec,hard.sec)
    assert.ok(hard.energyChange<0&&hard.peakG>7&&hard.peakG<designs[jet].positive+.25)
    assert.ok(row.climb.deltaHeight>0&&row.climb.v<800&&row.dive.deltaHeight<0&&row.dive.v>800)
    assert.equal(row.e1.kmh,hard.kmh)
    assert.notEqual(row.e1.exit,hard.exit)
    const stats=comparisonFor(reference)(jet)
    assert.deepEqual(stats.map(c=>c.value),[Math.round(row.gain3Kmh),+row.slow180Sec.toFixed(2),
      Math.round(hard.exit),+(row.mouseReverseTicks/HZ).toFixed(2)])
    assert.deepEqual(stats.map(c=>c.peak),['volt','wisp','orca','raven'].map(k=>k===jet))
    const live=current.samples.find(x=>x.jet===jet)
    assert.deepEqual(readout(jet,true).map(c=>c.value),[live.levelTopKmh,+live.burstRate.toFixed(1),
      +live.sustainRate.toFixed(1),+live.boostSec.toFixed(1)])
  }
})

test('E2 · 对比试飞固定在各自的出弯时刻，接管与保留一帧后继续完全一致',()=>{
  for(const jet of jetIds){
    const setup=matchSetup(new URLSearchParams({jet,pack:'MMSSFF--'}))
    const {frames,chapters,trace,comparison}=energyTour(setup,run)
    const end=frames[chapters[2]]
    assert.ok(physical(end.p[0]))
    assert.equal(trace.trial.length,chapters[2]+1)
    assert.equal(comparison[chapters[3]],comparison.at(-1))
    const [now,previous]=comparison.at(-1).split('\n')
    assert.match(now,/^E2  出弯 .*秒.*km\/h.*降.*米/)
    assert.match(previous,/^E1  出弯 .*秒.*km\/h/)
    assert.ok(now.includes('降'+Math.round(1500-end.p[0].y)+' 米'))
    const next=clone(end)
    run(next,[{level:true,lever:1},{}])
    assert.deepEqual(next,frames[chapters[2]+1])
  }
})

test('E2 · 用速度换高度时不误报急转耗能，也不遮盖地形和战损提示',()=>{
  const a={...aircraft('falcon',880),speedRate:-5,normalG:7,sustained:.7,bank:1.2}
  assert.equal(turnCostHint(a,''),'急转掉速 · 松杆')
  assert.equal(turnCostHint({...a,vy:130},''),'')
  assert.equal(turnCostHint(a,'左翼受损'),'左翼受损')
  assert.equal(turnCostHint({...a,lowAssist:true},''),'')
})

test('E2 · 大厅与练习入口启用，旧影片、裁判和首届挑战逐帧保留原飞行模型',()=>{
  for(const route of [undefined,'trial','energy'])assert.equal(flight.flightFor(true,false,route),run)
  for(const route of ['power','handling','tracking','flaps','tour'])assert.notEqual(flight.flightFor(true,false,route),run)
  assert.notEqual(flight.flightFor(true,true),run)
  assert.notEqual(flight.flightFor(false,false),run)
  const setup=matchSetup(new URLSearchParams({jet:'orca',red_jet:'raven',map:'coast'}))
  const first=create(false,1237,setup),trial=run.create(false,1237,setup)
  assert.ok(first.p.every(a=>!physical(a))&&trial.p.every(physical))
  first.court=newCourt()
  const copy=clone(first)
  for(let i=0;i<6*HZ;i++){
    const input=[1,-1].map(right=>({right:i>2*HZ?right:0,lever:1,boost:i<2*HZ}))
    step(first,input);run(copy,input);run(trial,input)
    if(i%HZ===0)assert.deepEqual(copy,first)
  }
  assert.deepEqual(first,copy)
  assert.notEqual(first.p[0].speed,trial.p[0].speed)
})

test('E2 · 曲线选点直接设置自由试飞的速度与高度，比赛和已开始的飞行拒绝改动',()=>{
  const point={kmh:835,height:3000}
  for(const jet of jetIds){
    const s=start(jet,666,1500,'RRMSLLNB')
    setTestPoint(s,point,run.trim)
    const p=s.p[0]
    assert.equal(p.y,point.height)
    near(p.speed*3.6,point.kmh)
    near(-p.vz,p.speed)
    assert.equal(p.vy,0)
    assert.equal(p.stock,'RRMSLLNB')
    assert.equal(p.lever,1)
    near(p.alpha,p.pitch)
    const initial=clone(s)
    for(const unsafe of [{...s,free:false},{...s,court:newCourt()},{...s,tick:1}])
      assert.throws(()=>setTestPoint(unsafe,point,run.trim))
    for(const outside of [{height:300,kmh:700},{height:3100,kmh:666},{height:500,kmh:NaN}])
      assert.throws(()=>setTestPoint(s,outside,run.trim))
    assert.deepEqual(s,initial)
    run(s,[{lever:1},{}])
    assert.ok(!p.crashed&&!p.returnDive&&!p.lowAssist)
  }
})

test('E2 · 横向辅助转弯根据实际可用升力压坡度，低速不会因为横向输入不断下沉',()=>{
  for(const jet of jetIds)for(const kmh of [350,550,916,1250]){
    for(const mode of ['full','half','reverse']){
      const r=bankTrial(jet,kmh,1500,defaultPack,mode)
      assert.equal(r.overridden,0)
      assert.equal(r.stall,0)
      assert.ok(r.drift<(mode==='full'?4:mode==='half'?7:23),[jet,kmh,mode,r.drift].join(' '))
    }
  }
})

test('E2 · 辅助转弯保留入弯的爬升角，推拉杆或转入专家操纵后放开',()=>{
  const s=start('falcon',620),a=s.p[0]
  const theta=.09
  a.pitch+=theta
  a.vy=a.speed*Math.sin(theta)
  a.vz=-a.speed*Math.cos(theta)
  for(let i=0;i<4*HZ;i++)run(s,[{right:1,lever:1},{}])
  near(a.turnSlope,Math.sin(theta))
  assert.ok(a.y>1540&&a.vy>0)
  const copy=clone(s)
  run(s,[{manual:true,up:-1,right:1,lever:1},{}])
  run(copy,[{up:.5,right:1,lever:1},{}])
  assert.equal(a.turnSlope,null)
  assert.equal(copy.p[0].turnSlope,null)
})

test('E2 · 高速半幅转弯和反打要留出拉起时间，低空保护仍受开关和专家操纵约束',()=>{
  for(const jet of jetIds){
    for(const [kmh,mode] of [[1250,'half'],[666,'reverse']]){
      const trial=route({jet,kmh,mode})
      assert.ok(!trial.crash&&trial.minimum>5&&trial.assist>0&&trial.peak<10.1,
        JSON.stringify(trial))
    }
  }
  const offline=route({lowAssist:false})
  assert.ok(offline.crash&&!offline.assist)
  assert.equal(route({manual:true}).assist,0)
  assert.equal(route({mode:'full',seconds:12}).assist,0)
})

test('E2 · 重拉耗能在入弯后提示一次，保速长弯不催松杆',()=>{
  for(const jet of jetIds){
    const {frames,chapters}=energyTour(matchSetup(new URLSearchParams({jet})),run)
    const flags=frames.slice(0,chapters[2]).map(s=>!!turnCostHint(s.p[0],''))
    if(jet==='orca'){
      assert.ok(flags.every(v=>!v))
      continue
    }
    const first=flags.indexOf(true),last=flags.lastIndexOf(true)
    assert.ok(first>HZ*.65&&first<2*HZ&&last-first>HZ&&last<4*HZ)
    assert.ok(flags.slice(first,last+1).every(Boolean))
  }
})
