import test from 'node:test'
import assert from 'node:assert/strict'
import {settings,buildEngine,loadEngine,play} from '../../tools/raid/train.mjs'
import {heatPanel} from '../../src/raid/thermal.ts'

const engine=await loadEngine(await buildEngine())
const config=async(n=2,version='R9',seed=31503)=>(await settings(['--team',String(n),'--rules',version,'--boss','ace','--seed',String(seed)])).config
const level={right:0,up:0,thrust:.42}

test('R9 · 第二幕与决战有独立节奏。损失一架僚机和雷达受损不会跳段，允许直接击落',async()=>{
  const setup=()=>engine.createRaid(c)
  const c=await config()
  const attempt=(s,at)=>{
    s.tick=at
    engine.stepRaid(s,[level,level,level])
    return s.events.find(e=>e.type==='phase')
  }
  const s=setup(),a=s.p[0]
  s.phase.merge=300
  assert.equal(attempt(s,1079),undefined)
  assert.equal(attempt(s,1080).reason,'首次交会完成')
  s.p[2].life=0;a.modules.radar.disabled=true
  assert.equal(attempt(s,1080+1800),undefined)
  a.life=50
  assert.equal(attempt(s,1080+1801).reason,'机况降至 40% 以下')
  const fast=setup()
  fast.p[0].life=0
  attempt(fast,180)
  assert.equal(fast.winner,'team')
  assert.equal(fast.phase.index,0)
  const clean=setup()
  clean.phase.index=1;clean.phase.since=1100;clean.p[0].stage=2
  assert.equal(attempt(clean,1100+3899),undefined)
  assert.equal(attempt(clean,1100+3900).reason,'缠斗到时')
})

test('R9 · 余烬原本盯着长机，发现同速跟进的僚机后拉起，损毁喷口则不做眼镜蛇',async()=>{
  for(const broken of [false,true]){
    const s=engine.createRaid(await config()),a=s.p[0]
    s.phase.index=1;a.stage=2;a.sweep=.55;a.modules.vector.disabled=broken
    // Seat 2 is the real threat. Seat 1 is flying away in the forward sector.
    for(const [id,p] of s.p.entries())Object.assign(p,{x:id===1?800:0,y:1720,z:id===1?-1100:id===2?445:0,
      speed:177,vx:0,vy:0,vz:-177,yaw:0,pitch:.037,bank:0,rollVelocity:0,pitchVelocity:0,
      yawVelocity:0,alpha:.037,beta:0,surge:1})
    a.powerUnit.ready=280
    let peak=0,start=0,warning=0,shot=0
    for(let i=0;i<200;i++){
      engine.stepRaid(s,[undefined,level,level])
      for(const e of s.events){
        if(e.detail==='眼镜蛇反咬'){assert.equal(e.target,2);start=e.tick}
        if(e.detail==='越肩霜刃'){
          if(e.type==='warning')warning=e.tick
          if(e.type==='launch')shot=e.tick
        }
      }
      if(a.tactics.mode===13)peak=Math.max(peak,a.alpha)
    }
    if(broken)assert.equal(start,0)
    else{
      assert.ok(start>0&&peak>Math.PI/2)
      assert.ok(warning>start&&shot-warning===54)
      console.log('稳定咬尾',start,Math.round(peak*180/Math.PI),warning,shot)
    }
  }
})

test('R9 · 星弦持续跟住同一区域会升温，切换部位和间隔后重新散热',()=>{
  const a={}
  const heat=(t,z=1)=>heatPanel(a,t,'hull',0,z,1)
  const cold=heat(1)
  assert.ok(cold>0)
  for(let i=2;i<=50;i++)heat(i)
  assert.ok(heat(51)>1)
  assert.equal(heat(52,-7),cold)
  assert.equal(heat(200),cold)
})

test('R9 · 涂装、首发、阶段原因和热量随录像恢复，新旧版不能混用外观配置',async()=>{
  const {config:c}=await settings(['--team','2','--rules','R9','--boss','elite','--seed','87161',
    '--kit1','raven:laser:RRRRSSFF:comet','--kit2','raven:laser:RRRRSSFF:comet'])
  c.paints=[37,38]
  const {tape,row}=await play(engine,c,[],true)
  assert.equal(tape.format,'AA-R9')
  const movie=new engine.Projection(structuredClone(tape))
  assert.ok(movie.index())
  const phases=movie.events.filter(e=>e.type==='phase')
  assert.ok(phases.length&&phases.every(e=>e.reason))
  if(phases.length===2)assert.ok(phases[1].tick-phases[0].tick>=1800)
  const heat=structuredClone(movie.state.p[0].hotPanels)
  assert.deepEqual(movie.seek(10).config.paints,[37,38])
  assert.deepEqual(movie.seek(tape.ticks).p[0].hotPanels,heat)
  assert.equal(movie.state.winner,row.winner)
  for(const paints of [[-1,0],[37],[37,{}]])assert.throws(()=>new engine.Projection({...tape,config:{...c,paints}}))
  assert.throws(()=>new engine.Projection({...tape,format:'AA-R8',config:{...c,rules:'R8'}}))
})
