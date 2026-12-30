import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'
import {intercept,react} from '../../tools/raid/escape.mjs'
import {burstRadius} from '../../src/raid/escape.ts'

const engine=await loadEngine(await buildEngine())
const setup=async(jet='falcon',team=1)=>(await settings(['--rules','R6','--team',String(team),'--seed','7100','--kit1',jet+':classic:MMMMSSLB'])).config
const poll=(s,id=1)=>engine.senseRaid(s,id).bursts
const coords=q=>[q.x,q.y,q.z]

test('R6 · 空爆首次预警就固定五个点，逐发出舱不挪动、不重复预告、绝不提前直击',async()=>{
  const s=intercept(engine,await setup()),start=s.tick
  const marks=poll(s)
  assert.equal(marks.length,5)
  assert.ok(marks.every(q=>q.ticks===180&&q.radius===burstRadius))
  const plan=marks.map(coords)
  for(let i=0;i<plan.length;i++)for(let j=0;j<i;j++){
    const gap=Math.hypot(...plan[i].map((x,k)=>x-plan[j][k]))-2*burstRadius
    assert.ok(gap>74.99)
  }
  for(let time=1;time<=180;time++){
    engine.stepRaid(s,[{thrust:.55},time<25?{thrust:.55}:{right:1,thrust:1}])
    if(time<180){
      assert.ok(!s.contacts.some(h=>h.special==='fence'))
      const active=poll(s)
      assert.deepEqual(active.map(coords),plan)
      assert.ok(active.every(q=>q.ticks===180-time))
    }else{
      const blasts=s.contacts.filter(q=>q.airburst)
      assert.deepEqual(blasts.map(coords),plan)
      assert.equal(poll(s),undefined)
    }
    if(time===69)assert.ok(s.projectiles.length===5&&s.projectiles.every(q=>q.pop===start+180))
  }
})

test('R6 · 反应半秒后再移鼠标或按 S，低速、贴海、重型机都可以无伤离开',async()=>{
  for(const [jet,speed,y,descent] of [['volt',110,1700,0],['orca',110,1700,0],
    ['raven',170,118,-.09],['wisp',240,118,-.09],['falcon',170,1700,0]]){
    const s=intercept(engine,await setup(jet),{speed,y,descent})
    for(const mode of ['straight','pull','left','right','up']){
      const r=react(engine,s,mode,30)
      assert.equal(r.pops,5)
      assert.equal(r.direct,0)
      assert.ok(r.firstHit===null||r.firstHit===180)
      assert.equal(r.clear,mode!=='straight',jet+' '+mode+' '+JSON.stringify(r))
    }
  }
})

test('R6 · 编队交叉时避免重叠爆点，雷达失效不再分配给第二个目标',async()=>{
  const cfg=await setup('falcon',2)
  for(const broken of [false,true]){
    const s=engine.createRaid(cfg),a=s.p[0]
    for(const [i,p] of s.p.entries())Object.assign(p,{x:i===2?55:0,y:1810,z:i?-2300:-880,yaw:0,pitch:.03,
      vx:0,vy:0,vz:-170,speed:170,bank:0})
    a.modules.radar.disabled=broken
    a.powerUnit.lance=a.powerUnit.salvo=0
    s.phase.index=2;a.stage=3
    for(let i=0;i<12&&!a.arsenal;i++)engine.stepRaid(s,[{},{},{}])
    const plan=a.arsenal.spread
    assert.equal(plan.length,5)
    assert.equal(new Set(plan.map(q=>q.id)).size,broken?1:2)
    for(const [i,q] of plan.entries()){
      assert.ok(poll(s,q.id).some(r=>coords(r).every((x,k)=>x===q.aim[k])))
      for(const r of plan.slice(0,i))assert.ok(Math.hypot(...r.aim.map((x,k)=>x-q.aim[k]))>144.99)
    }
  }
})
