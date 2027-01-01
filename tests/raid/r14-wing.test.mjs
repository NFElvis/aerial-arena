import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {buildEngine,loadEngine,settings,play} from '../../tools/raid/train.mjs'
import {openPilot} from '../../tools/raid/pilot.mjs'
import {jetIds} from '../../src/fleet.ts'

const source=await readFile(new URL('../../examples/raid/wing14.js',import.meta.url),'utf8')
const engine=await loadEngine(await buildEngine())
const config=async args=>(await settings(args.split(' '))).config

test('雁阵 · 公开驾驶沙盒兼容旧版与 R14，各机位、六图、五机型及余烬，导出后重算',async()=>{
  const maps=['coast','canyon','fjord','city','caldera','pillars']
  const matches=['R13 22','R12 2b','R14 1b','R14 2b','R14 3b']
  for(let i=1;i<=3;i++)for(let j=1;j<=3;j++)matches.push('R14 '+i+j)
  let n=0
  for(const key of matches){
    const [rules,[blue,red]]=key.split(' ')
    const setup=red==='b'?'--boss elite':'--red '+red+' --map '+maps[n%maps.length]
    const c=await config('--rules '+rules+' --team '+blue+' '+setup+' --seconds 1 --seed '+(51500+n))
    const planes=[...c.team,...(c.rivals||[])]
    planes.forEach((kit,i)=>{kit.jet=jetIds[(n+i)%jetIds.length]})
    const pilots=planes.map((_,i)=>({id:c.rivals?i:i+1,source}))
    const {row,tape}=await play(engine,c,pilots,true)
    assert.ok(pilots.every(p=>row.planes[p.id].usage.calls===10))
    const replay=new engine.Projection(JSON.parse(JSON.stringify(tape)))
    assert.ok(replay.index())
    assert.equal(replay.state.winner,row.winner)
    n++
  }
})

// Give the ordinary program sandbox a deterministic public contact geometry.
// No private simulation object is passed to the pilot.
async function sample(edit){
  const c=await config('--rules R14 --team 3 --red 2 --seed 51700')
  const v=engine.senseRaid(engine.createRaid(c),2)
  const contact=(id,x,z)=>({id,x,y:1200,z,vx:0,vy:0,vz:-180,speed:180,life:100,maxLife:100,
    right:Math.atan2(x,-z),up:0,range:Math.hypot(x,z),visible:true,kind:'fighter'})
  const friend=contact(1,480,-1900)
  Object.assign(v.self,contact(2,0,0),{yaw:0,pitch:0,bank:0})
  Object.assign(v,{leaderId:1,requests:[],order:'attack',time:12,visible:true,locked:false,
    allies:[friend],allyStates:[{id:1,targetId:4,visible:true,locked:false,underThreat:false,incomingTime:null}],
    incomingTime:null,targetId:0,enemies:[contact(0,-590,-1400),contact(4,480,-1400)],
    clearance:1200,terrainAhead:0,terrainFan:null,obstacleAhead:null})
  edit(v)
  const target=v.enemies.find(e=>e.id===v.targetId)
  v.target=target
  v.other=target
  const vm=await openPilot(source,c.seed,2,c.rules)
  try{return vm.tick(v)}finally{vm.dispose()}
}

test('雁阵 · 识别友机身后的追兵，友机求援和主动集火指向不同敌机',async()=>{
  const chase=await sample(()=>{})
  assert.equal(chase.targetId,4)
  assert.equal(chase.radio.intent,'cover')
  assert.equal(chase.order,undefined)
  const help=await sample(v=>{
    v.enemies[1].vz=180
    v.requests=[{from:1,kind:'help',targetId:4,age:.2}]
  })
  assert.equal(help.targetId,4)
  assert.equal(help.radio.intent,'cover')
  const focus=await sample(v=>{
    v.enemies[1].vz=180
    v.requests=[{from:1,kind:'focus',targetId:0,age:.2}]
  })
  assert.equal(focus.targetId,0)
})

test('雁阵 · 递补长机可指挥，受威胁求援，地形优先于接应',async()=>{
  const threatened=await sample(v=>{
    v.leaderId=2
    v.allies[0].id=v.allyStates[0].id=3
    v.incomingTime=.48
  })
  assert.equal(threatened.request,'help')
  assert.equal(threatened.order,'cover')
  assert.equal(threatened.flare,true)
  const danger=await sample(v=>{v.clearance=40})
  assert.ok(danger.up>0)
  assert.ok(!danger.fire&&!danger.missile)
})

test('雁阵 · 收到共享航迹而无本机目视时禁止开火，友军进入射线时停火',async()=>{
  const hidden=await sample(v=>{
    v.visible=false
    v.enemies=v.enemies.map(e=>({id:e.id,visible:false,life:100,maxLife:100,shared:e}))
    v.locked=true
  })
  assert.ok(!hidden.fire&&!hidden.missile)
  const setup=v=>{
    v.locked=true
    v.enemies=[{...v.enemies[0],x:0,z:-700,right:0,range:700}]
  }
  const clear=await sample(setup)
  assert.ok(clear.fire&&clear.missile)
  const blocked=await sample(v=>{
    setup(v)
    Object.assign(v.allies[0],{x:0,z:-300})
  })
  assert.ok(!blocked.fire&&!blocked.missile)
})

test('雁阵 · 第三架已有更好的切入角时留给它接应，自身有射窗时继续射击',async()=>{
  const better=await sample(v=>{
    v.allies.push({...v.allies[0],id:3,x:480,z:-920})
    v.allyStates.push({...v.allyStates[0],id:3})
    v.requests=[{from:1,kind:'help',targetId:4,age:.1}]
  })
  assert.equal(better.targetId,0)
  assert.notEqual(better.radio.intent,'cover')
  const shot=await sample(v=>{
    Object.assign(v.enemies[0],{x:0,z:-650,range:650,right:0})
    v.requests=[{from:1,kind:'help',targetId:4,age:.1}]
  })
  assert.equal(shot.targetId,0)
  assert.equal(shot.fire,true)
})
