import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {crew,opponents,assemble,assigned} from '../src/challengers.ts'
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
  ['大仰角交会提前错开','pillars',348610,'shear','needle',45],
  // The projected height order changed inside a single 0.1 s decision.
  // Different stick response times must not make both aircraft dive.
  ['水道交会前高度顺序翻转','city',2914,'wick','forge',24],
  ['群岛贴近时双方不同步拉杆','coast',2317,'wick','forge',24],
  ['红岩上空近乎同高迎头','canyon',50,'wick','forge',24],
  ['第二次接近时不双双下压','coast',2317,'gull','forge',56],
  ['一升一降的交点避开尾翼','canyon',1448,'needle','echo',26]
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
for(const id of opponents)test('代表战片段 · '+crew[id].signature,async()=>{
  const {seed,map,rival,at}=crew[id].showcase
  const pilots=await Promise.all([id,rival].map(key=>compile(key==='yaozi'?
    readFileSync('examples/challengers/yaozi.pilot.js','utf8'):assemble(key,body))))
  const s=create(false,seed,{map,blue:assigned(id),red:assigned(rival),physics:'realistic'})
  const [a,b]=s.p, fired=new Map(),hits=[]
  let actions,slowFlap,hook,passed,extended,bank=0,reversed,atOpening,decoy,low=false
  try{
    while(s.winner===null){
      if(s.tick%BRAIN===0)actions=pilots.map((p,i)=>p.tick(sense(s,i)))
      const before=b.flares
      step(s,actions)
      const age=s.tick/HZ-at
      if(age<0)continue
      const range=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
      if(age===0)atOpening=[a.life,b.life]
      if(age<11){
        if(b.flares<before)decoy??=age
        if(a.flapPosition>.5 && a.speed<132 && range<460)slowFlap??=age
        if(a.flapPosition>.6 && a.speed<120 && range<1050 && Math.abs(a.bank)>1.1)hook??=age
        if(Math.abs(a.bank)>.55){
          if(bank*a.bank<0)reversed??=age
          bank=a.bank
        }
        if(range<180)passed??=a.y
        if(a.y<480)low=true
      }
      if(passed && range>1650 && a.speed>250 && a.y>passed+220)extended??=age
      for(const p of s.projectiles)
        if(p.owner===0 && p.born===s.tick)fired.set(p.id,{range,age})
      for(const c of s.contacts)
        if(c.owner===0 && c.part && c.power)
          hits.push({group:c.gun??c.card,age,d:fired.get(c.id)?.range,shot:fired.get(c.id)?.age,splash:c.splash,beat:c.beat})
    }
  }finally{pilots.forEach(p=>p.dispose())}
  const first=group=>hits.filter(h=>h.group===group&&h.age<12)
  const behind=atOpening?.[0]<atOpening?.[1]
  assert.ok(s.tick>at*HZ && s.winner===0 && b.life===0 && !s.collision && !b.crashed)
  const check={
    gull:()=>behind&&first('classic').filter(h=>h.shot>reversed).length>=5,
    wick:()=>first('stream').some(h=>h.shot>slowFlap&&h.d<400),
    post:()=>extended<14&&hits.some(h=>h.group==='laser'&&h.shot>extended&&h.age<26),
    bell:()=>first('horizon').length&&first('comet').some(h=>h.d<1050&&h.shot>decoy&&!h.splash),
    shear:()=>low&&reversed&&[1,2].every(k=>first('twin').some(h=>h.beat===k)),
    needle:()=>hits.slice(-2).length===2&&hits.slice(-2).every(h=>h.age<10&&h.group==='heavy'&&h.d>1000),
    echo:()=>behind&&first('nova').some(h=>h.splash&&first('laser').some(c=>c.age===h.age)),
    forge:()=>behind&&first('pod').some(h=>h.d<500&&first('classic').some(c=>c.age===h.age)),
    yaozi:()=>first('swift').some(h=>h.shot>hook&&h.d>460&&h.d<560&&
      first('stream').some(c=>c.d<300&&c.age>h.age&&c.age-h.age<1))
  }
  assert.ok(check[id](),'复查代表战和起播时刻 '+id+' / '+seed)
})
