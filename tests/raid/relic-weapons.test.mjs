import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'

const {createRaid,stepRaid}=await loadEngine(await buildEngine())
const {config}=await settings(['--rules','R4','--team','1','--seed','7100'])
function range(kind,elite=false){
  const s=createRaid({...config,boss:elite?'elite':'ace'})
  for(const [i,a] of s.p.entries())
    Object.assign(a,{x:0,y:1850,z:-1550*i,speed:178,vx:0,vy:0,vz:-178,yaw:0,pitch:.034,bank:0})
  const a=s.p[0]
  a.stage=kind==='salvo'?2:3
  a.sweep=a.stage===3?1:.55
  s.phase.index=a.stage-1
  if(kind==='fence')a.powerUnit.lance=0
  for(let i=0;!a.arsenal&&i<10;i++)stepRaid(s,[{},{}])
  assert.equal(a.arsenal?.kind,kind)
  return s
}

test('R4 · 贯星锁线后不再追踪，直飞会被击中，离开炮线可以无伤躲开',()=>{
  for(const elite of [false,true])for(const evade of [false,true]){
    const s=range('lance',elite),[a,p]=s.p,r=a.arsenal
    const lock=elite?43:56
    assert.equal(r.charge,elite?76:94)
    while(r.charge-r.age>lock)stepRaid(s,[{},{}])
    const aim=r.aim.slice()
    if(evade)p.x+=90
    while(r.age<r.charge){
      stepRaid(s,[{},{}])
      assert.deepEqual(r.aim,aim)
    }
    assert.equal(s.projectiles.filter(q=>q.special==='lance').length,1)
    assert.equal(s.projectiles[0].pace,142)
    assert.equal(a.powerUnit.lance,3)
    assert.equal(a.vent,elite?92:144)
    for(let i=0;i<20;i++)stepRaid(s,[{},{}])
    assert.equal(p.life<100,!evade)
    const remaining=a.vent
    for(let i=0;i<remaining;i++)stepRaid(s,[{},{}])
    assert.equal(a.vent,0)
    assert.equal(a.arsenal,undefined)
  }
})

test('R4 · 断层五弹依序出舱，同一时刻在固定爆点起爆，离开范围不会受伤',()=>{
  const s=range('fence'),[a,p]=s.p
  for(let i=0;i<94&&s.projectiles.length<5;i++)stepRaid(s,[{},{}])
  const rounds=s.projectiles.map(q=>({...q}))
  assert.equal(rounds.length,5)
  assert.equal(new Set(rounds.map(q=>q.pop)).size,1)
  assert.equal(new Set(rounds.map(q=>q.id)).size,5)
  assert.deepEqual(rounds.map(q=>q.born-rounds[0].born),[0,4,8,12,16])
  assert.equal(a.powerUnit.fence,2)
  p.y+=440
  let contacts=[]
  for(let i=0;i<110;i++){
    stepRaid(s,[{},{}])
    if(s.contacts.some(h=>h.airburst)){contacts=s.contacts.filter(h=>h.airburst);break}
  }
  assert.equal(contacts.length,5)
  assert.deepEqual(contacts.map(h=>[h.x,h.y,h.z]),rounds.map(q=>q.burst))
  assert.equal(p.life,100)
})

test('R4 · 赤潮使用独立挂点依次发射，雷达失效会中断齐射',()=>{
  for(const damaged of [false,true]){
    const s=range('salvo'),a=s.p[0],lanes=new Set()
    for(let i=0;i<125;i++){
      stepRaid(s,[{},{}])
      for(const q of s.projectiles)if(q.special==='salvo')lanes.add(q.rail)
      if(damaged&&lanes.size===2)a.modules.radar.disabled=true
    }
    assert.deepEqual([...lanes],damaged?[0,1]:[0,1,2,3,4,5])
    assert.equal(a.powerUnit.salvo,0)
    assert.equal(a.powerUnit.sun,0)
  }
})
