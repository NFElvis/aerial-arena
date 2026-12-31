import test from 'node:test'
import assert from 'node:assert/strict'
import {watchFormation,readBreak,crossfire,crossingTarget,breakFormation} from '../../src/raid/pursuit.ts'
import {evaluateRun} from '../../src/raid/intercept.ts'
import {transition} from '../../src/raid/mission.ts'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'

const {createRaid,stepRaid,Recorder,Projection}=await loadEngine(await buildEngine())
const config=async (team=2,seed=38206)=>(await settings(['--rules','R7','--team',String(team),
  '--seed',String(seed),'--boss','ace'])).config

test('R7 · 两次独立同向规避才形成预判，失去视线不再追读，反向规避能骗过记忆',async()=>{
  const s=createRaid(await config()),b=s.p[1]
  let heading=0
  function turn(count,rate,seen=true){
    for(let n=0;n<count;n++){
      s.tick+=6;heading+=rate
      b.vx=Math.sin(heading)*190;b.vz=-Math.cos(heading)*190
      if(seen)s.tracks[1].sight={tick:s.tick}
      watchFormation(s)
    }
  }
  turn(48,.045)
  assert.equal(readBreak(s,1),0)
  turn(11,0);turn(10,.045)
  assert.equal(readBreak(s,1),1)
  assert.equal(readBreak(s,2),0)
  const learned=s.phase.pursuit.contacts[1]
  turn(18,-.052,false)
  assert.equal(readBreak(s,1),0)
  assert.equal(learned.repeats,2)
  turn(1,0)
  assert.equal(readBreak(s,1),1)
  turn(11,-.045)
  assert.equal(readBreak(s,1),0)
  assert.equal(createRaid(s.config).phase.pursuit,undefined)
})

test('R7 · 穿阵决策只考虑可见目标，转入截击时清除旧发射锁',async()=>{
  const s=createRaid(await config()),[a,b,c]=s.p
  for(const [i,p] of s.p.entries())Object.assign(p,{x:i===1?765:0,y:1750,z:i===2?-1540:0,
    yaw:i===2?Math.PI:0,pitch:0,bank:0,vx:0,vy:0,vz:i===2?175:-175,speed:175})
  s.phase.index=2;a.stage=3
  a.lock=15;a.track={};s.target[0]=1
  s.tracks[1].sight={tick:s.tick};s.tracks[2].sight=null
  assert.equal(crossingTarget(s,1,false),1)
  const clear=crossfire(s)
  assert.ok(clear>0)
  c.x=-995
  assert.equal(crossfire(s),clear)
  s.tracks[2].sight={tick:s.tick}
  assert.ok(crossfire(s)<clear)
  c.x=0
  evaluateRun(s)
  assert.equal(s.target[0],2)
  assert.equal(a.run?.target,2)
  assert.equal(a.run.leg,'attack')
  assert.equal(a.lock,0)
  assert.equal(a.track,undefined)
  assert.ok(s.events.some(e=>e.type==='switch'&&e.target===2))
  assert.equal(b.life,100)
})

test('R7 · 反咬后进入末幕，未分胜负时可继续缠斗，已开舱的齐射不会被转段中止',async()=>{
  const s=createRaid(await config()),a=s.p[0]
  s.phase={index:1,since:922,pursuit:{contacts:{}}};a.stage=2
  s.tick=2190;transition(s)
  assert.equal(a.stage,2)
  s.phase.pursuit.reversal=2184
  a.arsenal={kind:'salvo',fired:2}
  transition(s)
  assert.equal(a.stage,2)
  delete a.arsenal
  transition(s)
  assert.equal(a.stage,3)
  assert.equal(s.events.at(-1).type,'phase')
})

test('R7 · 贯星发射后保留反击时间，第二架进入视线才向交叉火力薄处横切',async()=>{
  const s=createRaid(await config()),a=s.p[0]
  for(const [i,p] of s.p.entries())Object.assign(p,{x:i===2?545:0,y:1880,z:i?-1100:0,
    yaw:i?Math.PI:0,pitch:0,bank:0,vx:0,vy:0,vz:i?166:-183,speed:i?166:183})
  a.stage=3;a.vent=83;a.ventStart=600
  const observe=(tick,count)=>{
    s.tick=tick
    s.tracks[1].sight={tick};s.tracks[2].sight=count===2?{tick}:null
    watchFormation(s)
    return breakFormation(s,{terrainAhead:0,clearance:1800,edge:2750},{})
  }
  assert.equal(observe(696,2),undefined)
  assert.equal(observe(702,1),undefined)
  const c=observe(708,2)
  assert.ok(c.right<0)
  assert.equal(c.manual,false)
  assert.ok(c.thrust>0)
  a.vent=0
  assert.equal(observe(714,2),undefined)
})

test('R7 · 可见追兵的习惯、换目标和变翼回转可从输入录像重演',async()=>{
  const cfg=await config(),s=createRaid(cfg),tape=new Recorder(cfg)
  const events=[]
  let mark
  while(!s.winner){
    stepRaid(s)
    tape.append(s)
    events.push(...s.events)
    if(!mark&&s.phase.pursuit&&s.tick>1650)mark={tick:s.tick,phase:structuredClone(s.phase)}
  }
  const saved=tape.finish(s)
  assert.equal(saved.format,'AA-R7')
  const projection=new Projection(JSON.parse(JSON.stringify(saved)))
  assert.ok(projection.index())
  assert.deepEqual(projection.events,events)
  assert.deepEqual(projection.seek(mark.tick).phase,mark.phase)
  assert.deepEqual(projection.seek(s.tick).phase,s.phase)
})
