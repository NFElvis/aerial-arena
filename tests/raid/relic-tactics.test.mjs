import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'

const {createRaid,stepRaid,senseRaid,Recorder,Projection}=await loadEngine(await buildEngine())
const solo=(await settings(['--team','1','--rules','R4','--seed','7100'])).config
const pair=(await settings(['--team','2','--rules','R4','--seed','7100'])).config

function measured(stage,d=1000){
  const s=createRaid(solo)
  for(const [i,a] of s.p.entries())Object.assign(a,{x:0,y:1800,z:-d*i,speed:178,vx:0,vy:0,vz:-178,yaw:0,pitch:.035,bank:0})
  s.phase.index=stage-1
  s.p[0].stage=stage
  delete s.p[0].powerUnit
  return s
}
test('R4 · 首幕不能预锁或偷放导弹，教官机炮可用，长机发射不受限',()=>{
  const s=measured(1,1700),a=s.p[0],p=s.p[1]
  for(const key of ['yaw','vz'])p[key]=key==='yaw'?Math.PI:178
  const rack=a.rockets,other=p.rockets
  for(let n=0;n<64;n++){
    stepRaid(s,[{fire:true,missile:true,select:'standard',vector:6},{missile:true,select:'standard'}])
    assert.equal(a.lock,0)
    assert.equal(a.tactics.mode,0)
    assert.equal(a.shots,0)
  }
  assert.equal(a.rockets,rack)
  assert.ok(p.rockets<other)
  const close=measured(1)
  for(let n=0;n<60;n++)stepRaid(close,[{fire:true,missile:true,select:'twin'},{}])
  assert.ok(close.p[0].shots>0)
  assert.equal(close.p[0].rockets,rack)
  assert.equal(close.p[0].frostWindup,0)
})

test('R4 · 首幕滚剪、二幕过失速与三幕翻身反咬按阶段开放，喷口损坏禁止矢量动作',()=>{
  for(const [stage,vector,broken,allowed] of [[1,10,false,true],[1,5,false,false],[2,5,false,true],
    [2,12,false,false],[3,12,true,false],[3,12,false,true]]){
    const s=measured(stage),a=s.p[0]
    a.modules.vector.disabled=broken
    let starts=0,alpha=0,maxBank=0,lost=0
    for(let n=0;n<145;n++){
      const {x,y,z}=a
      stepRaid(s,[{vector:n?0:vector},{}])
      starts+=s.events.filter(e=>e.type==='maneuver').length
      alpha=Math.max(alpha,a.alpha);maxBank=Math.max(maxBank,Math.abs(a.bank))
      lost=Math.max(lost,178-a.speed)
      assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z)<6)
    }
    assert.equal(starts,+allowed)
    if(allowed&&vector===10)assert.ok(maxBank>1)
    if(allowed&&vector===12){assert.ok(alpha>1.1);assert.ok(lost>12)}
  }
})

test('R4 · 断层的爆点和警告只提供给被瞄准者，长机的输入照常生效',()=>{
  const s=createRaid(pair)
  const q={special:'fence',target:1,burst:[5,9,11],radius:66,pop:s.tick+53}
  s.projectiles.push(q,{...q,target:2,burst:[8,10,12]})
  assert.deepEqual(senseRaid(s,1).bursts,[{x:5,y:9,z:11,radius:66,ticks:53}])
  assert.deepEqual(senseRaid(s,2).bursts,[{x:8,y:10,z:12,radius:66,ticks:53}])
  assert.equal(senseRaid(s,0).bursts,undefined)
  s.projectiles.length=0
  assert.equal(senseRaid(s,1).bursts,undefined)
  const input={right:.8,up:-.21,thrust:.5,fire:true,missile:false}
  stepRaid(s,[{},input,{}])
  assert.deepEqual(s.actions[1],input)
})

test('R4 · 实战首轮从机鼻前交会，三幕回放签名、动作和变翼进度均可复算',()=>{
  const s=createRaid(solo),tape=new Recorder(solo),events=[]
  let nearest=Infinity,front=0,marker
  while(!s.winner){
    stepRaid(s)
    tape.append(s)
    events.push(...s.events)
    const [a,b]=s.p
    if(a.stage===1){
      assert.equal(a.sweep,0)
      const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z,d=Math.hypot(x,y,z)
      nearest=Math.min(nearest,d)
      const line=(-(x*Math.sin(b.yaw)+z*Math.cos(b.yaw))*Math.cos(b.pitch)+y*Math.sin(b.pitch))/d
      if(d<1500&&line>Math.cos(35*Math.PI/180)&&a.tactics.mode&&s.tracks[1].sight?.tick===s.tick)front++
      assert.ok(!s.events.some(e=>e.actor===0&&e.type==='launch'))
    }else if(!marker&&a.sweep>.1&&a.sweep<.5)marker={tick:s.tick,sweep:a.sweep}
  }
  assert.ok(nearest<600&&front>=15)
  assert.ok(marker)
  assert.ok(events.some(e=>e.type==='phase'&&e.value===3))
  const replay=new Projection(JSON.parse(JSON.stringify(tape.finish(s))))
  assert.equal(replay.index(),true)
  assert.deepEqual(replay.events,events)
  assert.deepEqual(replay.state.damage,s.damage)
  assert.equal(replay.seek(marker.tick).p[0].sweep,marker.sweep)
})
