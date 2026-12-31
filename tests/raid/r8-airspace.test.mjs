import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'
import {intercept,react} from '../../tools/raid/escape.mjs'
import {jetIds} from '../../src/fleet.ts'

const engine=await loadEngine(await buildEngine())

test('R8 · 同一起点延迟半秒操作，五机各有可飞出的方向，爆点从首次预警开始固定',async()=>{
  let cases=0,blocked=0
  for(const jet of jetIds){
    const {config}=await settings(['--rules','R8','--boss','ace','--team','1','--seed','7100','--kit1',jet+':classic:MMMMSSLB'])
    for(const profile of [{y:1700,descent:0},{y:118,descent:-.09}])for(const speed of [110,170,240]){
      const sample=intercept(engine,config,{...profile,speed})
      const initial=engine.senseRaid(sample,1).bursts
      assert.equal(initial.length,5)
      const held=structuredClone(sample)
      for(let step=1;step<=68;step++)engine.stepRaid(held,[{thrust:.55},{right:1,thrust:1}])
      assert.deepEqual(engine.senseRaid(held,1).bursts,initial.map(x=>({...x,ticks:x.ticks-68})))
      const result=['straight','pull','left','right','up'].map(mode=>react(engine,sample,mode,30))
      assert.ok(!result[0].clear&&result[0].damage>0)
      assert.ok(result.slice(1).filter(x=>x.clear).length>=2,[jet,speed,profile.y].join(' '))
      assert.ok(result.every(x=>x.direct===0&&x.clock===initial[0].ticks))
      if(!result[2].clear||!result[3].clear)blocked++
      cases++
    }
  }
  assert.ok(blocked>0)
  console.log({cases,blocked})
})

test('R8 · 交叉编队分两批出舱，六发共享一组库存，第二波仍需雷达',async()=>{
  const {config}=await settings(['--rules','R8','--team','3','--boss','ace','--seed','7157'])
  for(const fail of [false,true]){
    const s=engine.createRaid(config),boss=s.p[0]
    s.phase.index=1;boss.stage=2
    for(const [i,a] of s.p.entries())Object.assign(a,{x:i?(i-2)*245:0,y:1700,z:i?-2050:0,
      vx:0,vy:0,vz:-180,speed:180,pitch:.02,bank:0,yaw:0,rollVelocity:0,pitchVelocity:0,yawVelocity:0})
    const releases=[],level=s.p.map(()=>({thrust:.51}))
    for(let t=0;t<135;t++){
      if(fail&&releases.length===3)boss.modules.radar.disabled=true
      engine.stepRaid(s,level)
      for(const q of s.projectiles)if(q.special==='salvo'&&q.born===s.tick)releases.push([s.tick,q.target])
    }
    assert.equal(boss.powerUnit.salvo,2)
    assert.equal(new Set(releases.map(x=>x[1])).size,3)
    assert.equal(releases.length,fail?3:6)
    if(!fail)assert.ok(releases[3][0]-releases[2][0]>=35)
  }
})

test('R8 · 高速横滚前检查改平航线，山谷和损伤样本不再自行撞山',async()=>{
  for(const seed of [52909,52947]){
    const {config}=await settings(['--rules','R8','--team','3','--boss','ace','--seed',String(seed)])
    const s=engine.createRaid(config)
    while(!s.winner){
      engine.stepRaid(s)
      assert.equal(s.events.some(e=>e.type==='crash'&&e.actor===0&&e.detail==='触地'),false)
    }
  }
})
