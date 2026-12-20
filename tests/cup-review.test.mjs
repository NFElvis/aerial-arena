import {test} from 'node:test'
import assert from 'node:assert/strict'
import {engine,play} from '../tools/armament-review.mjs'
import {entries,schedule,review,link} from '../tools/cup-review.mjs'
import {duelOpening} from '../src/exhibition.ts'
import {combatPilot} from '../src/combatPilot.ts'
import {trimStart} from '../src/aero.ts'
import {stageText} from '../src/duelHud.ts'
import {fileURLToPath} from 'node:url'
const g=await engine(fileURLToPath(new URL('../',import.meta.url)))

test('五机循环赛交换整套座位，每张图每种整备各飞五机，独立复核不重复开局',()=>{
  const tasks=schedule(g),starts=new Set(tasks.map(t=>t.seed))
  assert.equal(tasks.length,1680)
  assert.equal(entries.length,8)
  const combos=new Map()
  for(let n=0;n<tasks.length;n+=2){
    const a=tasks[n],b=tasks[n+1]
    assert.equal(a.seed,b.seed)
    assert.equal(a.map,b.map)
    assert.notEqual(a.blue.jet,a.red.jet)
    assert.deepEqual(a.blue,b.red)
    assert.deepEqual(a.red,b.blue)
    assert.deepEqual(a.names,[...b.names].reverse())
    for(const r of [a,b]){
      const k=[r.map,...r.names,r.blue.jet].join('/')
      combos.set(k,(combos.get(k)??0)+1)
    }
  }
  assert.equal(combos.size,tasks.length)
  assert.ok(schedule(g,{holdout:true}).every(t=>!starts.has(t.seed)))
})

test('同机同装比较飞行员，复现链接不丢地图、座次、首选和整备',()=>{
  const list=schedule(g,{suite:'tiers'})
  assert.equal(list.length,960)
  assert.ok(list.every(r=>r.pilots[0]!==r.pilots[1]&&r.blue.jet===r.red.jet&&r.names[0]===r.names[1]))
  const t=list.find(r=>r.names[0]==='双拍'&&r.pilots[0]==='ace')
  const q=new URL(link(t)).searchParams
  assert.deepEqual(duelOpening(q).pilots,t.pilots)
  assert.equal(duelOpening(q).seed,t.seed)
  assert.deepEqual(g.matchSetup(q),{blue:t.blue,red:t.red,map:t.map,physics:'realistic'})
  const row=play(g,t,'hunter')
  assert.deepEqual(row,play(g,t,'rookie'))
  const {tally}=review([row])
  assert.equal(tally['驾驶/ace-hunter'].n,1)
  assert.equal(tally['驾驶/hunter-ace'].n,1)
  assert.equal(q.get('silent'),null)
})

function encounter(kit,d){
  const s=g.create(false,108,g.matchSetup(new URLSearchParams(kit)))
  const [a,b]=s.p
  Object.assign(a,{x:0,y:2200,z:0,pitch:0,yaw:0,vx:0,vy:0,vz:-190})
  Object.assign(b,{x:0,y:2200,z:-d,pitch:0,yaw:Math.PI,vx:0,vy:0,vz:190})
  return s
}
test('火控看到的只有当前观测，保留已在积累的锁定，过近时换出长空',()=>{
  const s=encounter({pack:'MMSSLLNN',missile:'horizon'},880)
  const [a,b]=s.p
  const choose=()=>combatPilot(g.sense(s,0),'ace')
  a.warming=0
  assert.equal(choose().select,'swift')
  a.departure=501
  b.life=10
  assert.equal(choose().select,'nova')
  a.missile='standard'
  a.lock=15
  assert.equal(choose().select,undefined)
  a.lock=0
  a.flight=12
  assert.equal(choose().select,undefined)
  b.z=-10000
  const hidden=g.sense(s,0)
  assert.equal(hidden.visible,false)
  const action=g.bot(hidden,'ace')
  assert.ok(!action.fire&&!action.missile)
})

test('雷鸣定频和流光控热依赖当前机会，吊舱可独自填补主炮装填空档',()=>{
  const s=encounter({pack:'PPMMSSLB',gun:'heavy'},590)
  const [a,b]=s.p
  const choose=()=>combatPilot(g.sense(s,0),'hunter')
  a.cd=10
  assert.equal(choose().fire,false)
  a.reload=30
  assert.equal(choose().fire,true)
  a.reload=0
  b.life=1
  assert.equal(choose().fire,false)
  a.cd=g.BRAIN
  assert.equal(choose().fire,true)
  const f=encounter({pack:'MMSSLLBB',gun:'stream'},520)
  const [p,q]=f.p
  q.x=32
  const fire=()=>combatPilot(g.sense(f,0),'ace').fire
  assert.equal(fire(),true)
  p.heat=96
  assert.equal(fire(),false)
  q.x=0
  assert.equal(fire(),true)
})
test('补发资格由武器栏显示，不重复播报导弹落空',()=>{
  const s=encounter({pack:'SS',missile:'swift'},900)
  Object.assign(s.p[0],{resultCard:'swift',resultTick:s.tick,resultHits:0})
  for(const followUp of [true,false]){
    s.p[0].followUp=followUp
    assert.equal(stageText(s,0),'')
  }
})

test('天柱峰林两组斜向交叉在机翼拉平前就错层，保留地形与碰撞判定',()=>{
  // Both pairs previously had less than a second left to roll out.
  const events=[
    [130,'volt','stream','MMSSSSNF','swift','wisp','heavy','RRMSLLNB','comet'],
    [131,'volt','laser','MMSLFFBB','standard','orca','stream','MMSSSSNF','swift']
  ]
  // The new missile timing changes the route long before these crossings.
  // Exercise the exact closing velocities and attitudes from the old near
  // misses as well as replaying both seeds in full under the new rules.
  const entries=[
    [[869.435,1864.213,-97.662,-34.864,10.827,164.959,.084,.086,2.937],
     [684.529,1875.439,1.132,133.042,.432,69.535,-.968,.088,-2.148]],
    [[-1684.768,1499.775,811.531,-55.647,-3.932,-111.465,1.069,.015,.580],
     [-1843.656,1512.801,883.230,55.644,-13.195,-165.577,-1.082,-.064,-.341]]]
  for(const [seed,jet,gun,pack,missile,red_jet,red_gun,red_pack,red_missile] of events){
    const setup=g.matchSetup(new URLSearchParams({map:'pillars',jet,gun,pack,missile,red_jet,red_gun,red_pack,red_missile}))
    const close=g.create(false,seed,setup)
    for(const [i,[x,y,z,vx,vy,vz,bank,pitch,yaw]] of entries[seed-130].entries()){
      const p=close.p[i]
      Object.assign(p,{x,y,z,bank,pitch,yaw,speed:Math.hypot(vx,vy,vz)})
      trimStart(p)
      Object.assign(p,{vx,vy,vz,leg:'pass'})
    }
    assert.ok(g.skyDist(...close.p)>91)
    const response=[0,1].map(i=>g.bot(g.sense(close,i),'hunter'))
    assert.deepEqual(response.map(a=>a.leg),['split','split'])
    assert.equal(response[0].legSide,-response[1].legSide)
    const s=g.create(false,seed,setup)
    let actions
    while(s.winner===null){
      if(s.tick%g.BRAIN===0)actions=[0,1].map(i=>g.bot(g.sense(s,i),'hunter'))
      g.step(s,actions)
      assert.ok(!s.collision&&!s.p.some(p=>p.crashed))
    }
  }
})

test('飞行员只在有余量或风险较高时优先花费额外诱饵，开火前仍要等正式锁定',()=>{
  const s=encounter({pack:'MMSSLLFB',missile:'horizon'},2450)
  const [a,b]=s.p
  a.warming=0
  b.flight=40
  b.nearest=640
  b.rockets--
  const o=g.sense(s,0)
  const copy=structuredClone(o)
  assert.ok(g.bot(o,'hunter').flare)
  assert.deepEqual(o,copy)
  const before=a.rockets
  g.step(s,[g.bot(o,'hunter'),{}])
  assert.equal(a.rockets,before)
  assert.equal(a.flares,2)
  assert.equal(a.lock,1)
})

test('夜枭驾驶飞萤在持续转向中保速，余速够用才开襟翼，两种操作之间留有缓冲',()=>{
  function bend(speed,flaps=false){
    const s=g.create(false,11,g.matchSetup(new URLSearchParams({jet:'wisp'})))
    const [a,b]=s.p
    Object.assign(a,{x:0,y:1750,z:0,yaw:0,speed,bank:-1.12,boost:80,normalG:5,flaps})
    Object.assign(b,{x:1000,y:1750,z:-200,yaw:-1.1})
    for(const p of s.p)trimStart(p)
    const v=g.sense(s,0)
    return g.bot(v,'ace')
  }
  assert.equal(bend(175).boost,true)
  assert.equal(bend(175).flaps,false)
  assert.equal(bend(189).boost,false)
  assert.equal(bend(189).flaps,false)
  assert.equal(bend(189,true).flaps,true)
  assert.equal(bend(199).flaps,true)
  assert.equal(bend(199).boost,false)
})
