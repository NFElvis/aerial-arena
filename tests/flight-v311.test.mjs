import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {BRAIN,HZ,EDGE,CEILING,bot,step,sense,clone,create,skyDist} from '../src/core.ts'
import {matchSetup,arenaIds} from '../src/catalog.ts'
import {aimRequest,trimStart} from '../src/aero.ts'
import {jetIds} from '../src/fleet.ts'
import {ground} from '../src/terrain.ts'
import {boundaryState} from '../src/boundary.ts'
import {compile} from '../src/brain.ts'
import {exampleFor} from '../src/legacy.ts'
import {recordSight} from '../src/sight.ts'

const examples=await Promise.all(['pilot','rival'].map(name=>readFile(new URL('../examples/'+name+'.js',import.meta.url),'utf8')))
const starts=JSON.parse(await readFile(new URL('./fixtures/flight-v310.json',import.meta.url)))
function fly(initial,level,until=9000){
  const s=clone(initial)
  assert.equal(s.tick%BRAIN,0)
  let actions,closest=Infinity,contact=false,last=null
  while(s.winner===null&&s.tick<until){
    if(s.tick%BRAIN===0)actions=s.p.map((_,id)=>bot(sense(s,id),level))
    const total=s.p[0].life+s.p[1].life
    step(s,actions)
    if(s.collision?.tick===s.tick)contact=true
    closest=Math.min(closest,skyDist(...s.p))
    if(s.p[0].life+s.p[1].life<total)last=s.tick
  }
  return {s,closest,contact,last}
}

test('天柱峰林旧版两次同向相撞，分别从旧帧和全新开局实飞，均无碰撞或触地',()=>{
  for(const r of starts.filter(r=>r.contact)){
    const seat=r.state.p[0]
    const config=matchSetup(new URLSearchParams({map:seat.map,gun:seat.initialGun,red_gun:r.state.p[1].initialGun}))
    const opening=create(false,r.state.seed,config)
    for(const start of [r.state,opening]){
      const {s,contact,closest}=fly(start,r.level)
      assert.equal(contact,false,'case '+r.index+' from '+start.tick+' nearest '+closest)
      assert.ok(closest>10)
      assert.ok(!s.p.some(p=>p.crashed))
      assert.notEqual(s.winner,null)
    }
  }
})

test('前方山脊限制下方空间时，换边和换装也不在同一条路径上汇合',()=>{
  for(const gun of ['stream','heavy','laser'])for(const reverse of [false,true]){
    const config=matchSetup(new URLSearchParams({map:'pillars',gun,red_gun:'classic'}))
    if(reverse)[config.blue,config.red]=[config.red,config.blue]
    const {s,contact,closest}=fly(create(false,209,config),'hunter')
    assert.equal(contact,false,gun+' '+reverse)
    assert.ok(closest>16)
    assert.ok(!s.p.some(p=>p.crashed))
  }
})

test('从旧局的长时间停滞片段继续，恢复机况变化并保持原记录独立',()=>{
  const quiet=starts.filter(r=>!r.contact)
  let resumed=0
  for(const {index,level,state} of quiet){
    const before=structuredClone(state)
    const {s,last,contact}=fly(state,level)
    assert.equal(contact,false,'case '+index)
    if(last&&!s.p.some(a=>a.crashed))resumed++
    assert.deepEqual(state,before)
  }
  assert.ok(resumed>=8,'regression set '+resumed+'/'+quiet.length)
})

test('六图外圈地形可采样，五机越过旧边线仍有操控权，新边界与小地图坐标一致',()=>{
  assert.equal(EDGE,8200)
  assert.equal(CEILING,4400)
  for(const map of arenaIds)for(let k=0;k<72;k++){
    const angle=k*Math.PI/36
    for(const r of [7001,7600,8199])assert.ok(Number.isFinite(ground(r*Math.cos(angle),r*Math.sin(angle),map)))
  }
  for(const jet of jetIds){
    const s=create(true,0,{physics:'realistic',blue:{jet}})
    const a=s.p[0]
    Object.assign(a,{x:7150,y:3990,z:0,yaw:-Math.PI/2,speed:310})
    trimStart(a)
    assert.ok(Math.abs(boundaryState(a).distance-1050)<.001)
    step(s,[{lever:1},{}])
    assert.ok(!a.returnTurn&&!a.returnDive)
    assert.ok(Math.abs(sense(s,0).edge-(EDGE-Math.hypot(a.x,a.z)))<1e-8)
    a.y=CEILING+5;a.vy=10
    step(s,[{},{}])
    assert.ok(a.returnDive)
  }
})

test('扩大空域保留试飞起点，逐电中心高速直飞至少多出三秒空间',()=>{
  const s=create(true,1,matchSetup(new URLSearchParams({jet:'volt'}))),a=s.p[0]
  assert.equal(a.z,1370)
  Object.assign(a,{z:0,x:0,speed:340,y:1800,lever:1,throttle:1})
  trimStart(a)
  let before
  while(!a.returnTurn&&s.tick<HZ*30){
    step(s,[{lever:1,boost:true},{}])
    if(Math.hypot(a.x,a.z)>7000)before??=s.tick
  }
  assert.ok(a.returnTurn&&s.tick-before>=3*HZ)
  const pair=create(false,0,matchSetup()).p
  assert.ok(skyDist(...pair)>6300&&pair.every(p=>Math.hypot(p.x,p.z)<EDGE-2400))
})

test('盘旋后让出空间的意图写入回放，玩家接管立即清空，不改变原局',()=>{
  const s=create(false,0,matchSetup()),a=s.p[0]
  step(s,[{leg:'space',legSide:1,legEnd:2,restUntil:20},{}])
  const original=clone(s)
  step(s,[{manual:true},{}])
  assert.equal(a.leg,undefined)
  assert.equal(a.restUntil,undefined)
  assert.equal(original.p[0].restUntil,20)
  const o=sense(original,1)
  assert.ok(!('restUntil' in o.other))
  assert.ok(!('legSide' in o.other))
})

test('长航、吊舱与空载使用同一套驾驶规则，有额外储备时才提早恢复速度',()=>{
  const sample=pack=>{
    const s=create(false,5,matchSetup(new URLSearchParams({pack})))
    s.tick=25*HZ
    const [a,b]=s.p
    Object.assign(a,{x:0,y:1680,z:1900,yaw:0,speed:191,boost:85})
    Object.assign(b,{x:0,y:1680,z:-1900,yaw:Math.PI,speed:210})
    trimStart(a);trimStart(b)
    const o=sense(s,0)
    assert.ok(o.visible)
    const p=bot(o,'hunter')
    return {p,o}
  }
  assert.equal(sample('MMSLFFBB').p.boost,true)
  assert.equal(sample('MMMMSSLB').p.boost,false)
  assert.ok(sample('PPMMSSSS').p.thrust<sample('--------').p.thrust)
})

test('自编程序的指向输入与鼠标飞行教员一致，只读本机，非法和冲突输入会报错',async()=>{
  const s=create(false,0,matchSetup()),o=sense(s,0)
  const read=await compile('function pilot(){return {pointer:{right:0.27,up:-0.13},thrust:0.4}}')
  try{
    const expected={...aimRequest(o.self,.27,-.13,true),thrust:.4}
    assert.deepEqual(read.tick(o),expected)
    assert.deepEqual(read.tick({...o,other:null,target:null,visible:false}),expected)
  }finally{read.dispose()}
  for(const code of ['{pointer:{right:0}}','{pointer:[1,2]}','{pointer:{right:0,up:1},manual:true}']){
    const bad=await compile('function pilot(){return '+code+'}')
    try{assert.throws(()=>bad.tick(o),/pointer/)}finally{bad.dispose()}
  }
  assert.equal(exampleFor(0,examples[0]+'\n// my own flight',examples[0]),examples[0]+'\n// my own flight')
})

test('示例 A 改平有时限，前方失去空间时立即中止，不能刚出弯就反复拉开',async()=>{
  const s=create(false,2,matchSetup())
  // Parallel flight, with the second plane behind the right wing.
  // Range and relative velocity must describe the same encounter.
  for(const [i,p] of s.p.entries()){
    Object.assign(p,{x:i*970,y:1700,z:i*230,yaw:0,speed:136})
    trimStart(p)
  }
  s.sight=null
  recordSight(s)
  const o=sense(s,0)
  assert.ok(o.visible&&o.target.right>1.1)
  const a=await compile(examples[0])
  try{
    const at=(time,extra={})=>a.tick({...o,time,...extra})
    assert.ok(at(12).right>0)
    assert.equal(at(32).right,0)
    assert.equal(at(33).right,0)
    assert.ok(at(34,{edge:660}).right>0)
    assert.ok(at(34.5).right>0)
    assert.ok(at(42).right>0)
    assert.equal(at(58).right,0)
    assert.ok(at(63).right>0)
    assert.equal(at(80,{clearance:120}).up,1)
  }finally{a.dispose()}
})

test('示例程序 A、B 在城区旧版四个碰撞开局都能安全交会，未改输入频率',async()=>{
  const left={jet:'wisp',gun:'laser',pack:'PPMMSSSS'},right={jet:'volt',gun:'stream',pack:'MMSLFFBB'}
  for(let j=0;j<4;j++){
    const crew=await Promise.all(examples.map(compile))
    const s=create(false,j>>1,{physics:'realistic',map:'city',blue:j%2?right:left,red:j%2?left:right})
    if(j%2)crew.reverse()
    let actions
    try{
      while(s.winner===null){
        if(s.tick%BRAIN===0)actions=crew.map((p,i)=>p.tick(sense(s,i)))
        step(s,actions)
        assert.notEqual(s.collision?.tick,s.tick)
      }
    }finally{crew.forEach(p=>p.dispose())}
    assert.notEqual(s.reason,'空中相撞')
  }
})
