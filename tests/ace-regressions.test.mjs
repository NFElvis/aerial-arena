import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {crew,opponents,assemble,assigned} from '../src/challengers.ts'
import {BRAIN,HZ,create,sense,step} from '../src/core.ts'
import {compileAce} from '../src/aceRuntime.ts'

const body=readFileSync('examples/challenge/flight.template.js','utf8')
test('地图对照 · 鹞子与礁钟只换地图，同一开局分别遇到开阔长射界与隔峰近战',async()=>{
  const guest=readFileSync('examples/challengers/yaozi.pilot.js','utf8')
  for(const map of ['coast','pillars']){
    const s=create(false,935,{map,physics:'realistic',blue:assigned('yaozi'),red:assigned('bell')})
    const pilots=await Promise.all([compileAce(guest),compileAce(assemble('bell',body))])
    let actions,firstSight,firstHit
    try{
      while(s.winner===null){
        if(s.sight?.tick===s.tick)firstSight??=s.tick
        if(s.tick%BRAIN===0)actions=pilots.map((p,i)=>p.tick(sense(s,i)))
        step(s,actions)
        firstHit??=s.contacts.find(c=>c.part&&c.power)
      }
    }finally{for(const p of pilots)p.dispose()}
    assert.equal(s.p.some(p=>p.crashed),false)
    if(map==='coast'){
      assert.equal(firstSight,0)
      assert.equal(firstHit.owner,1)
      assert.equal(firstHit.card,'horizon')
      assert.equal(s.winner,1)
    }else{
      assert.ok(firstSight>16*HZ&&firstSight<20*HZ)
      assert.equal(firstHit.owner,0)
      assert.equal(firstHit.card,'swift')
      assert.equal(s.winner,0)
    }
  }
})

test('环礁 · 剪霞在山肩前抬高，不在互见前来回反打，也不提前知道对手位置',async()=>{
  const {runContest}=await import('../src/contest.ts')
  const pair=['shear','bell'].map(id=>({card:{kit:assigned(id)},source:assemble(id,body)}))
  let first,roll=0,prev=0,low=0,bank=0,changes=0
  const {score,failures,contact}=await runContest(pair,'caldera','f7838ffb9ed3c9cd0282a0b525aeebaa',{frame(s){
    if(first)return
    const a=s.p[0],v=sense(s,0)
    if(a.y<500)low++
    const direction=Math.abs(a.bank)>.75?Math.sign(a.bank):0
    if(direction&&bank&&bank!==direction)changes++
    if(direction)bank=direction
    roll+=Math.abs(a.bank-prev)
    prev=a.bank
    if(v.visible)first={time:v.time,off:Math.abs(v.target.right),height:a.y}
    else assert.equal(v.other.x,null)
  }})
  assert.ok(low>3*HZ)
  assert.ok(first.time>9 && first.time<16)
  assert.ok(first.height>550&&first.height<1000)
  assert.ok(first.off<.48)
  assert.ok(changes===0&&roll<Math.PI*2)
  assert.deepEqual(failures,[])
  assert.ok(!contact && score.tick>first.time*HZ)
})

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
  const pilots=await Promise.all(jets.map(id=>compileAce(assemble(id,body))))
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
  const pilots=await Promise.all([id,rival].map(key=>compileAce(key==='yaozi'||key==='voyager'?
    readFileSync('examples/challengers/'+key+'.pilot.js','utf8'):assemble(key,body))))
  const s=create(false,seed,{map,blue:assigned(id),red:assigned(rival),physics:'realistic'})
  const [a,b]=s.p, fired=new Map(),hits=[]
  let actions,slowFlap,hook,passed,extended,bank=0,reversed,atOpening,decoy,low=false,shadow=0,clearAgain=false,highApex=false,inverted=false
  try{
    while(s.winner===null){
      if(s.tick%BRAIN===0)actions=pilots.map((p,i)=>p.tick(sense(s,i)))
      const before=b.flares
      step(s,actions)
      const age=s.tick/HZ-at
      if(age<0)continue
      const range=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
      if(age===0)atOpening=[a.life,b.life]
      if(age<5 && age>0){
        if(s.sight?.tick!==s.tick&&!a.clouded&&range<6000)shadow++
        else if(shadow>=HZ)clearAgain=true
      }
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
        if(a.y>3200)highApex=true
        if(a.y>2800&&Math.abs(a.bank)>2.4)inverted=true
      }
      if(passed && range>1100 && a.speed>238 && a.y>passed+215)extended??=age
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
    gull:()=>behind&&first('swift').length&&first('classic').filter(h=>h.shot>reversed).length>=5,
    wick:()=>clearAgain&&first('stream').some(h=>h.shot>slowFlap&&h.d<400),
    post:()=>clearAgain&&extended<14.5&&hits.some(h=>h.group==='laser'&&h.shot>extended&&h.age<26)&&
      hits.some(h=>h.group==='comet'&&h.shot>extended&&!h.splash&&h.d<800),
    bell:()=>first('horizon').length&&first('comet').some(h=>Math.round(h.d)===965&&h.shot>decoy&&!h.splash),
    shear:()=>clearAgain&&first('horizon').length&&low&&reversed&&[1,2].every(k=>first('twin').some(h=>h.beat===k)),
    needle:()=>behind&&hits.slice(-3).length===3&&hits.slice(-3).every(h=>h.age<10&&h.group==='heavy'&&h.d>1000),
    echo:()=>behind&&first('nova').some(h=>h.splash&&first('laser').filter(c=>Math.abs(c.age-h.age)<1.8).length>=4)&&
      hits.at(-1)?.group==='laser',
    forge:()=>behind&&atOpening[0]===2&&first('pod').some(h=>h.d<500&&first('classic').some(c=>c.age===h.age)),
    yaozi:()=>behind&&atOpening[0]===8&&atOpening[1]===64&&first('swift').length===2&&
      first('swift').some(h=>h.shot>hook&&h.d>215&&h.d<690&&
        first('stream').filter(c=>c.d<400&&c.age>h.age&&c.age-h.age<2.1).length>=4),
    voyager:()=>highApex&&inverted&&hits.filter(h=>h.group==='stream').length>=8&&hits.filter(h=>h.group==='pod').length>=4
  }
  assert.ok(check[id](),'复查代表战和起播时刻 '+id+' / '+seed)
})
