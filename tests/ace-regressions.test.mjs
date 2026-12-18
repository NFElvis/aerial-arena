import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {crew,roster,assemble,assigned} from '../src/challengers.ts'
import {BRAIN,HZ,create,sense,step} from '../src/core.ts'
import {compile} from '../src/brain.ts'

const body=readFileSync('examples/challenge/flight.template.js','utf8')
const cases=[
  // These fixtures exposed different failures. Keep both the map and the
  // actual starting seat, not just a nearby seed or an end-of-game score.
  ['熔火双机对冲','caldera',53975,'bell','post',21],
  ['群岛低速交叉','coast',55441,'bell','shear',78],
  ['低空交会与山脊同时临近','fjord',61305,'bell','forge',31],
  ['石峰后的低速转弯','pillars',67902,'bell','wick',60],
  ['重机提前避峰','pillars',67902,'forge','bell',34],
  ['峡湾受损后的爬升','fjord',56907,'wick','echo',64],
  ['峰林丢失目视后重新搜索','pillars',163396,'echo','wick',65],
  ['隼影发动机受损后绕开雪脊','fjord',174391,'bell','gull',180],
  ['飞萤慢速低加力避山','fjord',603637,'wick','needle',180],
  ['逆翎高速转弯越过岛峰','coast',610967,'forge','shear',180],
  ['同向慢速追近，避免同时向下让路','fjord',333217,'needle','forge',60],
  ['大仰角交会提前错开','pillars',348610,'shear','needle',45]
]
for(const [title,map,seed,blue,red,until] of cases)test('王牌回归 · '+title,async()=>{
  const jets=[blue,red]
  const pilots=await Promise.all(jets.map(id=>compile(assemble(id,body))))
  const s=create(false,seed,{physics:'realistic',map,blue:assigned(blue),red:assigned(red)})
  let commands,firstSeen=Infinity,firstLoss=Infinity,firstEngagement=Infinity
  try{
    while(s.winner===null&&s.tick<HZ*until){
      if(s.tick%BRAIN===0){
        commands=pilots.map((p,i)=>{
          const v=sense(s,i)
          if(v.visible)firstSeen=Math.min(firstSeen,s.tick)
          return p.tick(v)
        })
      }
      step(s,commands)
      assert.equal(s.collision,undefined,'接触发生在 '+s.tick)
      if(s.projectiles.length)firstEngagement=Math.min(firstEngagement,s.tick)
      if(s.p[0].life+s.p[1].life<200)firstLoss=Math.min(firstLoss,s.tick)
    }
  }finally{for(const p of pilots)p.dispose()}
  assert.ok(!s.p.some(p=>p.crashed),'地形撞击发生在 '+s.tick)
  if(seed===163396){
    assert.ok(firstSeen>0&&firstSeen<22*HZ)
    // A missed opening no longer counts as failing to return to combat.
    assert.ok(firstEngagement<38*HZ)
    assert.ok(firstLoss<45*HZ)
    assert.ok(s.p.every(p=>p.y<4100))
  }
})

// The named chapters are curated. Warn the editor if a change to pilots,
// terrain or weapons invalidates the on-screen hint; never force the result.
for(const id of roster)test('代表战片段 · '+crew[id].signature,async()=>{
  const {seed,map,rival,at}=crew[id].showcase
  const pilots=await Promise.all([id,rival].map(key=>compile(assemble(key,body))))
  const s=create(false,seed,{map,blue:assigned(id),red:assigned(rival),physics:'realistic'})
  const [a,b]=s.p, fired=new Map(), hits=[]
  let actions,flap=false,passed=false,extended=false,bank=0,reverse=false,atOpening
  try{
    while(s.winner===null){
      if(s.tick%BRAIN===0)actions=pilots.map((p,i)=>p.tick(sense(s,i)))
      step(s,actions)
      const age=s.tick/HZ-at
      const range=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
      if(age===0)atOpening=[a.life,b.life]
      if(age>0 && age<10){
        if(a.flapPosition>.12 && range<850)flap=true
        if(Math.abs(a.bank)>.55){
          if(bank*a.bank<0)reverse=true
          bank=a.bank
        }
        if(range<640)passed=true
      }
      if(passed && range>1650 && a.speed>250)extended=true
      for(const p of s.projectiles)
        if(p.owner===0 && p.born===s.tick)fired.set(p.id,range)
      for(const c of s.contacts)
        if(c.owner===0 && c.part && age>=0)
          hits.push({group:c.gun??c.card,age,d:fired.get(c.id),splash:c.splash,beat:c.beat})
    }
  }finally{pilots.forEach(p=>p.dispose())}
  const first=group=>hits.filter(h=>h.group===group&&h.age<12)
  assert.ok(s.tick>at*HZ)
  const check={
    gull:()=>reverse&&first('classic').length,
    wick:()=>flap&&first('stream').length,
    post:()=>extended,
    bell:()=>first('comet').length,
    shear:()=>reverse&&first('twin').some(h=>h.beat===2),
    needle:()=>atOpening?.[0]===42 && atOpening[1]===42 && first('heavy').filter(h=>h.d>1000).length===3 && s.winner===0,
    echo:()=>first('twin').some(h=>h.beat===1)&&hits.some(h=>h.group==='nova'&&h.splash&&hits.some(c=>c.group==='laser'&&c.age===h.age)),
    forge:()=>first('pod').length&&first('classic').length
  }
  assert.ok(check[id](),'复查代表战和起播时刻 '+id+' / '+seed)
})
