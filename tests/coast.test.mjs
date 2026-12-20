import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {create,step,clone,angle,HZ,sense,position,orientation} from '../src/core.ts'
import {obstacle,ground,crossing,beacon} from '../src/terrain.ts'
import {SkyCursor} from '../src/steering.ts'
import {chase,glanceFrom,centerLook} from '../src/chase.ts'
import {coastTour} from '../src/tour.ts'
import {comparison} from '../tools/decoy-fixture.ts'
import {highlights} from '../src/chapters.ts'
import {airMix} from '../src/sound.ts'
import {flyDrag,groupError} from '../tools/handling.mjs'

test('对角线鼠标输入在水平、仰角、上下限和分次上报时保持一致',()=>{
  for(const pitch of [0,.82,1.26,-1.38])for(const dy of [-600,-320,320,600]){
    assert.ok(groupError(340,dy,pitch)<1e-9)
    assert.ok(groupError(-180,dy,pitch)<1e-9)
  }
})

test('座舱滚到侧面和倒飞时，往屏幕右拖仍然向屏幕右侧移动',()=>{
  const a=create(true).p[0]
  for(const bank of [0,Math.PI/2,Math.PI,-Math.PI/2,1.15]){
    a.bank=bank
    const d=new SkyCursor()
    d.move(a,20,0,900,1,bank)
    const cam=new PerspectiveCamera(60,1.78,.35,48000)
    chase(cam,a,0,1,false,true,true)
    assert.ok(cam.quaternion.angleTo(orientation(a))<1e-6)
    const dir=new Vector3(-Math.sin(d.yaw)*Math.cos(d.pitch),Math.sin(d.pitch),-Math.cos(d.yaw)*Math.cos(d.pitch))
    dir.applyQuaternion(cam.quaternion.clone().invert())
    assert.ok(dir.x>.024&&Math.abs(dir.y)<.0001)
  }
})

test('鼠标小修正能收稳，高速有重量，快速反向不猛甩镜头',()=>{
  for(const speed of [185,320]){
    for(const amount of [12,80]){
      const {final,settled,overshoot}=flyDrag(speed,amount)
      assert.ok(final<.025&&overshoot<.035)
      assert.ok(settled<=(speed===185?30:41))
    }
    const reverse=flyDrag(speed,670,true)
    assert.ok(reverse.jump<1.05&&reverse.peak<2.8&&reverse.final<.025)
  }
  assert.ok(flyDrag(185,80).settled<flyDrag(320,80).settled)
})

test('环视松手后平顺归位，视距、方向和变焦与原追尾一致',()=>{
  const a=create(true).p[0]
  Object.assign(a,{cameraBank:.21,pitch:.23,yaw:-1.2,zoom:.74,surge:.65})
  const cam=new PerspectiveCamera(55,1.78,.35,48000)
  chase(cam,a,1,1,false,false)
  const p=cam.position.clone(),q=cam.quaternion.clone(),fov=cam.fov
  let look=[Math.PI,.52]
  for(let i=0;i<90;i++){
    const prev=Math.hypot(...look)
    look=centerLook(look,1/HZ)
    assert.ok(Math.hypot(...look)<=prev&&prev-Math.hypot(...look)<.17)
    chase(cam,a,1,1,false,false)
    glanceFrom(cam,a,look,false)
    assert.ok(Math.abs(cam.position.distanceTo(position(a))-p.distanceTo(position(a)))<1e-6)
  }
  assert.deepEqual(look,[0,0])
  assert.ok(cam.position.distanceTo(p)<1e-6&&cam.quaternion.angleTo(q)<1e-6&&cam.fov===fov)
})

test('海面上方 70 米水平飞行不被推高，缓降时介入，允许关闭或使用专家模式',()=>{
  for(const speed of [185,320]){
    const s=create(true),a=s.p[0]
    Object.assign(a,{speed,y:70})
    for(let i=0;i<2*HZ;i++){
      step(s,[{},{}]);assert.equal(a.y,70);assert.equal(a.lowAssist,false)
    }
    const sim=create(true),b=sim.p[0],d=new SkyCursor()
    Object.assign(b,{speed,y:50,pitch:-.16})
    d.move(b,0,120,900,1)
    let engaged=false
    for(let i=0;i<3*HZ;i++){
      step(sim,[d.guide(b),{}])
      engaged||=b.lowAssist
      assert.ok(b.y>12&&b.y<=50)
    }
    assert.ok(engaged)
    for(const opts of [{lowAssist:false},{manual:true}]){
      const other=create(),c=other.p[0]
      Object.assign(c,{x:0,z:1200,y:21,pitch:-.18})
      for(let i=0;i<2*HZ&&other.winner===null;i++){
        step(other,[{...opts,up:-.28,cursorX:0},{}]);assert.equal(c.lowAssist,false)
      }
      assert.ok(c.crashed)
    }
  }
})

test('从同一处海面向上升的山脊飞去，低空辅助保持净空',()=>{
  for(const speed of [185,322]){
    const s=create(true),a=s.p[0]
    Object.assign(a,{speed,y:80,x:115,z:240,yaw:-Math.PI/2})
    let high=0
    for(let i=0;i<315;i++){
      const last=a.y
      step(s,[{},{}])
      const terrain=ground(a.x,a.z)
      assert.ok(a.y-terrain>29&&Math.abs(last-a.y)<6)
      high=Math.max(high,terrain)
    }
    assert.ok(high>215)
  }
})

test('桥下和桥上均能通过，撞桥、桥塔和灯塔使用独立碰撞体',()=>{
  const {z,deck:y,towers}=crossing
  for(const h of [45,y+31])assert.equal(obstacle(0,h,z),'')
  assert.equal(obstacle(0,y,z),'跨海桥')
  assert.equal(obstacle(towers[0],50,z),'桥塔')
  assert.equal(obstacle(beacon.x,beacon.y+34,beacon.z),'灯塔')
  for(const free of [false,true]){
    const s=create(free),a=s.p[0]
    Object.assign(a,{x:0,y,z:z+26,speed:322})
    step(s,[{},{}])
    if(free){assert.equal(a.y,420);assert.equal(a.life,100)}
    else {assert.equal(s.winner,1);assert.equal(s.reason,'撞上跨海桥')}
  }
})

test('自编程序的障碍提示识别桥面和灯塔，正常穿桥不会误报',()=>{
  const s=create(),a=s.p[0]
  Object.assign(a,{y:45,x:0,z:crossing.z+220,vz:-200})
  assert.equal(sense(s,0).obstacleAhead,null)
  a.y=crossing.deck
  const hit=sense(s,0).obstacleAhead
  assert.equal(hit.name,'跨海桥')
  assert.ok(hit.seconds>.95&&hit.seconds<1.06)
  Object.assign(a,{x:beacon.x,z:beacon.z+190,y:beacon.y+28})
  assert.equal(sense(s,0).obstacleAhead.name,'灯塔')
  a.vz=200
  assert.equal(sense(s,0).obstacleAhead,null)
})

test('30 秒低空试飞可重复生成，全程连续、真实穿桥，中途接管不改变原回放',()=>{
  const {frames,chapters}=coastTour()
  assert.equal(frames.length,HZ*30+1)
  assert.equal(chapters.length,4)
  assert.ok(chapters.every((t,i)=>i===0?t===0:t>chapters[i-1]))
  let min=Infinity,crossed=false,spun=false
  for(let i=1;i<frames.length;i++){
    const a=frames[i].p[0],b=frames[i-1].p[0]
    const travel=position(a).distanceTo(position(b))
    assert.ok(Math.abs(travel-a.speed/HZ)<1e-6)
    assert.ok(!a.crashed&&Math.abs(angle(a.yaw-b.yaw))<.035)
    min=Math.min(min,a.y-ground(a.x,a.z))
    if(Math.abs(a.z-crossing.z)<4&&a.speed>310&&a.y<crossing.deck-30)crossed=true
    if(crossed&&Math.abs(a.spin)>Math.PI)spun=true
  }
  assert.ok(min>24&&min<30&&crossed&&spun)
  const mid=chapters[2],branch=clone(frames[mid])
  step(branch,[{right:1,thrust:.45},{}])
  assert.notEqual(branch.p[0].yaw,frames[mid+1].p[0].yaw)
  assert.deepEqual(frames[mid+1],coastTour().frames[mid+1])
})

test('精彩时刻按这一局的事件选取，能跳到对应一方且不混淆不同分支',()=>{
  const {turn,straight}=comparison()
  const a=highlights(turn,0),b=highlights(straight,0)
  assert.equal(a.find(x=>x.label==='机动')?.focus,0)
  assert.equal(b.find(x=>x.label==='命中')?.focus,1)
  assert.ok(!b.some(x=>x.label==='机动'))
  assert.deepEqual(highlights(coastTour().frames,0),[])
})

test('掠过声音按左右位置、接近与离开、桥下和自由飞行状态变化',()=>{
  const s=create(),[a,b]=s.p
  Object.assign(a,{x:0,z:0,y:75,vz:-190})
  Object.assign(b,{x:43,z:-80,y:75,vz:220})
  const near=airMix(s,0)
  b.x=-43;b.z=80
  const far=airMix(s,0)
  assert.ok(near.pan>0&&far.pan<0&&near.frequency>far.frequency)
  s.free=true
  const water=airMix(s,0)
  assert.ok(water.volume>0&&water.volume<far.volume&&Math.abs(water.pan)<1e-9)
  a.y=250
  assert.equal(airMix(s,0).volume,0)
  a.y=75
  a.z=crossing.z
  assert.ok(airMix(s,0).volume-water.volume>.22)
})
