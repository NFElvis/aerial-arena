import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'

const {createRaid,stepRaid,Recorder,Projection}=await loadEngine(await buildEngine())
const basic=(await settings(['--team','1','--rules','R2'])).config

// The same measured 1.7 km tail chase for each variant. Commands use the
// real rack, lock, trigger, damage, decoy and per-step movement paths.
function chase(stage,boss='ace'){
  const s=createRaid({...basic,boss})
  for(const [i,p] of s.p.entries())Object.assign(p,{x:0,y:1850,z:-i*1700,
    vx:0,vy:0,vz:-185,yaw:0,pitch:.02,bank:0,speed:185})
  if(s.phase){s.phase.index=stage-1;s.p[0].stage=stage}
  return s
}
const trigger=()=>({missile:true,select:'twin'})
test('R2 · 霜刃先预警，左右分离后合拢，消耗同一组的两枚弹',()=>{
  const s=chase(2),a=s.p[0],separation=[],events=[]
  assert.equal(a.rockets,6)
  for(let i=0;i<245;i++){
    // Switch after the first launch so the second pair is never armed.
    stepRaid(s,[i<60?trigger():{select:'standard'},{}])
    events.push(...s.events)
    const pair=s.projectiles.filter(p=>p.special==='frost')
    if(pair.length===2){
      const [left,right]=pair
      assert.deepEqual([left.beat,right.beat],[1,2])
      assert.equal(left.target,right.target)
      separation.push(Math.hypot(left.x-right.x,left.y-right.y,left.z-right.z))
    }
  }
  const warnings=events.filter(e=>e.type==='warning'),launched=events.filter(e=>e.type==='launch')
  assert.equal(warnings.length,1);assert.equal(launched.length,1)
  assert.equal(warnings[0].weapon,'frost')
  assert.equal(warnings[0].target,launched[0].target)
  assert.ok(launched[0].tick-warnings[0].tick>=30)
  assert.equal(a.rockets,4)
  assert.equal(a.stock.split('D').length-1,2)
  assert.ok(Math.max(...separation)>30)
  assert.ok(separation.at(-1)<Math.max(...separation)*.25)
  assert.equal(a.rocketHits,2)
  assert.ok(s.p[1].life>0&&s.p[1].life<100)
})

test('R2 · 霜刃不是必中，目标转向并在末段投诱饵能避开整波',()=>{
  const s=chase(2)
  let distracted=false
  for(let i=0;i<290;i++){
    stepRaid(s,[i<60?trigger():{},i>=110?{right:1,up:.15,boost:true,flare:i===190}:{}])
    distracted||=s.projectiles.some(q=>q.special==='frost'&&q.lured)
  }
  assert.ok(distracted)
  assert.equal(s.projectiles.length,0)
  assert.equal(s.p[0].rocketHits,0)
  assert.equal(s.p[1].life,100)
})

test('R2 · 迎击阶段保留霜刃，雷达失效取消双轨预警但青隼仍可发射',()=>{
  const early=chase(1)
  for(let i=0;i<50;i++)stepRaid(early,[trigger(),{}])
  assert.equal(early.p[0].rockets,6)
  assert.equal(early.p[0].frostWindup,0)
  const s=chase(2),a=s.p[0]
  for(let i=0;i<22;i++)stepRaid(s,[trigger(),{}])
  assert.ok(a.frostWindup>0)
  a.modules.radar.disabled=true
  for(let i=0;i<50;i++)stepRaid(s,[trigger(),{}])
  assert.equal(a.frostWindup,0)
  assert.equal(a.frostTarget,-1)
  assert.equal(a.rockets,6)
  for(let i=0;i<42;i++)stepRaid(s,[{missile:true,select:'standard'},{}])
  assert.equal(a.rockets,5)
  assert.equal(s.projectiles[0].card,'standard')
  assert.equal(s.projectiles[0].special,undefined)
})

test('R2 · 鹞击短扫连续六发，尾舵失效降为三发，不覆盖普通机炮',()=>{
  for(const [stage,broken,n] of [[2,false,1],[3,false,6],[3,true,3]]){
    const s=chase(stage),a=s.p[0],events=[]
    a.modules.control.disabled=broken
    const clip=a.ammo
    for(let i=0;i<20;i++){
      stepRaid(s,[{fire:i===0},{}])
      events.push(...s.events.filter(e=>e.type==='burst'))
    }
    assert.equal(a.shots,n)
    assert.equal(a.ammo,clip-n)
    assert.equal(a.talonBurst,0)
    if(stage===3){
      assert.equal(events.length,1)
      assert.equal(events[0].value,n)
      assert.ok(s.projectiles.every(q=>q.special==='talon'&&q.pace>26))
    }else{
      assert.equal(events.length,0)
      assert.equal(s.projectiles[0].special,undefined)
    }
  }
})

test('R2 · 矢量急转消耗空速且无法连用，作动器失效后保留原飞行积分',()=>{
  const turn=chase(3),coast=chase(3),disabled=chase(3)
  disabled.p[0].modules.vector.disabled=true
  let peak=0,fired=0
  for(let i=0;i<80;i++){
    const a=turn.p[0],prev=[a.x,a.y,a.z]
    for(const s of [turn,coast,disabled])stepRaid(s,[{vector:s===coast?0:4,thrust:.7},{}])
    peak=Math.max(peak,a.normalG)
    fired+=turn.events.filter(e=>e.type==='maneuver').length
    assert.ok(Math.hypot(a.x-prev[0],a.y-prev[1],a.z-prev[2])<6)
  }
  assert.equal(fired,1);assert.ok(peak>7)
  assert.ok(coast.p[0].speed-turn.p[0].speed>5)
  assert.equal(disabled.p[0].speed,coast.p[0].speed)
  assert.equal(disabled.p[0].vectorBurn,0)
})

test('R2 · 复算保留每次阶段变化、转向和开火结果，普通陪练未装专武',async()=>{
  const {config}=await settings(['--team','2','--rules','R2','--seed','4608'])
  const s=createRaid(config),rec=new Recorder(config),events=[]
  assert.equal(chase(1,'spar').p[0].aceMark,undefined)
  assert.equal(s.p[0].aceMark,2)
  assert.equal(s.p[1].aceMark,undefined)
  while(!s.winner){
    stepRaid(s)
    rec.append(s)
    events.push(...s.events)
  }
  const replay=new Projection(JSON.parse(JSON.stringify(rec.finish(s))))
  assert.equal(replay.index(),true)
  assert.deepEqual(replay.events,events)
  assert.deepEqual(replay.state.damage,s.damage)
  assert.equal(replay.state.winner,s.winner)
})
