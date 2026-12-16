import {test} from 'node:test'
import assert from 'node:assert/strict'
import {angle,clone,create,HZ,sense,step,toDeg} from '../src/core.ts'
import {EASE_LIMIT,turningPower} from '../src/flight.ts'
import {jetIds} from '../src/fleet.ts'
import {FlightControls} from '../src/controls.ts'
import {bindingFor,defaults,fromSaved,rebind,saveBindings} from '../src/bindings.ts'
import {interpolate} from '../src/interpolate.ts'
import {turnRun,fixedRate} from '../tools/turns.mjs'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`)

test('隼影中速入弯仍然灵敏，急转的首圈快于下一圈',()=>{
  const {first,peak,half,full,secondLap,end,samples}=turnRun()
  assert.ok(first>62&&first<66&&peak>70&&peak<73)
  assert.ok(half>2.6&&half<2.9&&full>6&&full<6.5)
  assert.ok(end.rate>48&&end.rate<51&&end.rate<.72*peak)
  assert.ok(samples[0].kmh>600&&samples[2].kmh<490)
  assert.ok(Math.abs(end.rate-samples[7].rate)<.3)
  assert.ok(secondLap>full+.8&&secondLap<full+1.3)
})

test('同一转向输入在中速最快，过慢和接近极速都会减弱，斜向拉杆共用限幅',()=>{
  const a=create(true).p[0]
  function power(kmh,turn=1,lift=0){
    a.speed=kmh/3.6
    return turningPower(a,turn,lift)*Math.hypot(turn,lift)
  }
  const mid=power(600)
  // During a live pass through 600 km/h the bank is still settling.
  const ceiling=fixedRate(600).rate,peak=turnRun().peak
  assert.ok(peak<=ceiling&&ceiling-peak<.001)
  assert.ok(fixedRate(1159.2).rate<38&&fixedRate(400).stall>0)
  close(power(565),mid)
  close(power(645),mid)
  assert.ok(power(450)<.7*mid&&power(500)<power(540)&&power(540)<mid)
  assert.ok(mid>power(700)&&power(700)>power(900)&&power(900)>power(1159.2))
  assert.ok(power(1159.2)<.55*mid&&power(1159.2)>.5*mid)
  for(const speed of [450,600,900,1159.2])close(power(speed,1,1),power(speed))
})

test('半油门先急转一秒再缓转，掉头稍慢，整圈更快且保有更多速度',()=>{
  const hard=turnRun(),ease=turnRun('falcon',t=>({right:t<1?1:EASE_LIMIT}))
  close(ease.first,hard.first)
  assert.ok(ease.half>hard.half&&ease.half<hard.half+.35)
  assert.ok(ease.full<hard.full-.15)
  assert.ok(ease.samples[7].kmh>hard.samples[7].kmh+80)
  assert.ok(ease.end.rate>hard.end.rate+6&&ease.end.rate<.85*hard.peak)
  const release=turnRun('falcon',t=>({right:t<6?1:0}),.5,666,8)
  assert.ok(release.end.kmh>hard.samples[7].kmh+80)
})

test('五架飞机半油门持续转弯都能保持高度，逐步收杆可以保速',()=>{
  for(const jet of jetIds){
    const {end,peak,first,samples}=turnRun(jet)
    assert.ok(first>59&&peak>69&&end.rate<peak*.84,jet)
    assert.ok(samples.every(v=>v.alt===2100&&v.stall===0),jet)
    let speed=end.kmh
    for(const pull of [.95,.90,.85,EASE_LIMIT]){
      const eased=turnRun(jet,pull)
      assert.ok(eased.end.kmh>speed,jet+' '+pull)
      speed=eased.end.kmh
    }
    assert.ok(speed>end.kmh+35,jet)
  }
})

test('补油能恢复急转能力，持续大幅转向仍需付出速度代价',()=>{
  const hard=turnRun()
  const added=turnRun('falcon',t=>({right:1,lever:t<5?0:1}))
  assert.deepEqual(added.samples.slice(0,5),hard.samples.slice(0,5))
  assert.ok(added.samples[6].kmh>hard.samples[6].kmh+30)
  assert.ok(added.end.rate>hard.end.rate+7&&added.end.rate<hard.peak*.85)
  for(const throttle of [.5,.6,.7,.8,.9,1]){
    for(const turn of [.8,.85,.875,.885,.89,.9,.925,.95,.975,1]){
      const {end}=turnRun('falcon',turn,throttle)
      assert.ok(end.rate<hard.peak*.915,`${throttle} ${turn} ${end.rate}`)
    }
  }
})

test('专家模式的侧飞拉杆和鼠标平转有同样的速度代价，短暂松手不清空负荷',()=>{
  const s=create(true),a=s.p[0]
  Object.assign(a,{bank:Math.PI/2,y:2100})
  let peak=0,rate=0
  for(let i=0;i<8*HZ;i++){
    const before=a.yaw
    step(s,[{manual:true,up:1},{}])
    rate=Math.abs(angle(a.yaw-before))*toDeg*HZ
    peak=Math.max(rate,peak)
  }
  close(a.speed*3.6,turnRun().samples[7].kmh)
  close(a.y,2100)
  assert.ok(rate<peak*.75&&a.sustained>.95)
  for(let i=0;i<5;i++)step(s,[{manual:true},{}])
  const prev=clone(s)
  step(s,[{manual:true},{}])
  assert.ok(a.sustained>.85&&a.sustained<prev.p[0].sustained)
  close(interpolate(prev,s,.5).p[0].sustained,(prev.p[0].sustained+a.sustained)/2)
  assert.equal(sense(s,0).self.sustained,a.sustained)
  const copy=clone(s)
  for(const state of [s,copy])for(let i=0;i<3*HZ;i++)step(state,[{manual:true},{}])
  assert.deepEqual(s,copy)
  assert.ok(a.sustained<.22)
})

test('T 观察不改变原来的鼠标目标、朝向输入和油门',()=>{
  for(const physics of ['classic','realistic'])for(const dx of [12,620]){
    const a=create(true,0,{physics}).p[0],ctl=new FlightControls()
    ctl.wheel(-1)
    ctl.pointer(a,dx,dx===12?0:-170,900,1,0,false)
    const normal=ctl.steer(a,false,[0,0])
    ctl.down('targetView',false)
    assert.deepEqual(ctl.steer(a,false,[0,0]),normal)
    ctl.keys.delete('targetView')
    assert.deepEqual(ctl.steer(a,false,[0,0]),normal)
  }
})

test('目标视角不限制拉杆、滚转、加力或回正',()=>{
  for(const manual of [false,true]){
    const a=create(true).p[0],ctl=new FlightControls()
    for(const k of ['targetView','pull','bankRight','boost'])ctl.down(k,manual)
    const c=ctl.steer(a,manual,[0,0])
    assert.equal(c.up,1)
    assert.equal(c.bankKey,1)
    if(manual)assert.equal(c.right,1)
    assert.equal(c.lever,1)
    assert.equal(c.boost,false)
    a.throttle=1
    assert.equal(ctl.steer(a,manual,[0,0]).boost,true)
    ctl.down('level',manual)
    assert.equal(ctl.steer(a,manual,[0,0]).level,true)
  }
})

test('V 换驾驶视角，T 分别观察和接管，旧版默认组合自动升级，自定义键位不丢失',()=>{
  const keys=defaults()
  const legacy={...keys,layoutVersion:2,ease:'KeyT',camera:'Digit3',rear:'KeyV',targetView:'KeyY'}
  assert.deepEqual(fromSaved(JSON.stringify(legacy)),keys)
  assert.ok(!('ease' in keys))
  assert.equal(bindingFor(keys,'KeyV',false),'camera')
  assert.equal(bindingFor(keys,'Digit3',false),undefined)
  assert.equal(bindingFor(keys,'KeyY',false),undefined)
  assert.equal(bindingFor(keys,'KeyT',false),'targetView')
  assert.equal(bindingFor(keys,'KeyT',true),'take')
  const custom={...legacy,level:'KeyV',rear:'KeyZ',pull:'KeyT',ease:'KeyS'}
  const kept=fromSaved(JSON.stringify(custom))
  assert.equal(kept.pull,'KeyT')
  assert.equal(kept.level,'KeyV')
  assert.equal(kept.rear,'KeyZ')
  assert.equal(kept.targetView,'KeyY')
  assert.equal(kept.camera,'Digit3')
  const old={...keys,pull:'KeyT',dive:'KeyY'}
  delete old.targetView
  const upgraded=fromSaved(JSON.stringify(old))
  for(const key in old)assert.equal(upgraded[key],old[key])
  assert.equal(bindingFor(upgraded,upgraded.targetView,false),'targetView')
  const edited=rebind(keys,'targetView','KeyY').map
  assert.deepEqual(fromSaved(saveBindings(edited)),edited)
  assert.equal(bindingFor(edited,'KeyT',true),'take')
})
