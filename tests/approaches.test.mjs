import {test} from 'node:test'
import assert from 'node:assert/strict'
import {matchSetup,arenaIds,missileIds,missiles} from '../src/catalog.ts'
import {approaches,playStart,startPair} from '../src/approaches.ts'
import {entryProfile,profileStrip} from '../src/entryProfile.ts'
import {create,sense,skyDist,EDGE,openView,HZ} from '../src/core.ts'
import {contestView} from '../src/contestView.ts'
import {aboveSkyline,ground,obstacle,skyline} from '../src/terrain.ts'
import {roof} from '../src/regions.ts'
import {terrainFan} from '../src/terrainFan.ts'
import {loadEnvelope} from '../src/aero.ts'
import {start,reverse,mouseTurn,sprint} from '../tools/envelope/measure.mjs'
import {jetIds} from '../src/fleet.ts'
import {comparisonFor} from '../src/flightComparison.ts'
import c1 from '../docs/reports/flight-v351.json' with {type:'json'}

test('双向入场 · 颜色交换连同私人偏移一起交换位置，每座只知道自己的偏移',()=>{
  for(const map of arenaIds){
    assert.equal(approaches[map].length,4)
    const routes=new Set()
    for(let c=0;c<256;c++){
      const x=Math.imul(c+3,0x9e3779b9)&0xffffff
      const y=Math.imul(c+1,0x85ebca6b)&0xffffff
      const [a,b]=startPair(map,(c<<24)|x,y)
      const flipped=startPair(map,((c^1)<<24)|y,x)
      assert.deepEqual(flipped,[b,a])
      assert.deepEqual(startPair(map,c<<24,y)[1],b)
      assert.deepEqual(startPair(map,(c<<24)|x,0)[0],a)
      assert.equal(a.y,b.y)
      if(c<8)routes.add([a.x,a.z].join(','))
    }
    assert.equal(routes.size,8)
    const hits=new Set()
    for(let seed=0;seed<3000;seed++){
      const [a,b]=playStart(map,seed)
      hits.add(a.y)
      assert.equal(a.y,b.y)
      assert.ok(skyDist(a,b)>Math.max(...missileIds.map(id=>missiles[id].range))+1300)
      for(const p of [a,b]){
        assert.ok(Math.hypot(p.x,p.z)<EDGE-2450)
        const h=Math.max(ground(p.x,p.z,map),map==='city'?roof(p.x,p.z,5):0)
        assert.ok(p.y-h>100,map+' / '+seed+' / '+(p.y-h))
        assert.equal(obstacle(p.x,p.y,p.z,map),'')
      }
    }
    assert.ok(hits.size>=80)
  }
})

test('航线侧视 · 六图 24 条中线和实际视线一致，接近楼尖的航线也能识别',()=>{
  for(const map of arenaIds)for(const [i,[x,z,u,w,y]] of approaches[map].entries()){
    const profile=entryProfile(map,i)
    assert.equal(profile.height,y)
    assert.equal(profile.blocked,!openView({x,y,z,map},{x:u,y,z:w,map}),map+' / '+i)
    assert.ok(profile.samples.every(h=>Number.isFinite(h)&&h>=0))
    assert.doesNotMatch(profileStrip(profile),/NaN|undefined|Infinity/)
  }
  assert.equal(entryProfile('city',0).blocked,false)
  assert.equal(entryProfile('city',3).blocked,true)
})

test('每组六图开局的横向、纵向、航向边缘均留出五秒平飞净空',()=>{
  for(const map of arenaIds)for(let i=0;i<4;i++){
    for(const x of [0,64,127,191,255])for(const z of [0,255])for(const yaw of [0,127,255]){
      const shift=x+(z<<8)+(yaw<<16)
      const [a,b]=startPair(map,(i<<25)|shift,shift)
      for(const p of [a,b])for(let j=0;j<=50;j++){
        const x=p.x-Math.sin(p.yaw)*18.5*j,z=p.z-Math.cos(p.yaw)*18.5*j
        const h=Math.max(ground(x,z,map),map==='city'?roof(x,z,6):0)
        assert.ok(p.y-h>60,map+' / '+i+' / '+j+' / '+(p.y-h))
        assert.equal(obstacle(x,p.y,z,map),'')
      }
    }
  }
})

test('六图各自既有遮挡也有可交战空间，贴地和越岭共享同一视线',()=>{
  for(const map of arenaIds){
    const setup=matchSetup(new URLSearchParams({map}))
    let hidden=0,clear=0
    for(let seed=0;seed<96;seed++){
      const s=create(false,seed,setup)
      const [a,b]=s.p
      assert.equal(openView(a,b),openView(b,a))
      if(s.sight)clear++
      else{
        hidden++
        assert.equal(sense(s,0).lastSeen,null)
        assert.equal(sense(s,1).other.x,null)
      }
      a.y=b.y=3500
      a.clouded=b.clouded=false
      assert.ok(openView(a,b),map)
    }
    assert.ok(hidden>0,map)
    if(map!=='pillars')assert.ok(clear>0,map)
  }
})

test('远距视线不会跳过峡谷中的窄岩柱，双向观察、抬高后重见一致',()=>{
  const [a,b]=create(false,0,matchSetup(new URLSearchParams('map=canyon'))).p
  Object.assign(a,{x:335,y:332,z:3520,clouded:false})
  Object.assign(b,{x:335,y:332,z:-3210,clouded:false})
  assert.ok(ground(335,620,'canyon')>a.y)
  assert.equal(openView(a,b),false)
  assert.equal(openView(b,a),false)
  a.y=b.y=850
  assert.equal(openView(a,b),true)
})

test('高度上界不会略过可碰撞的山体、岩柱或地标',()=>{
  let seed=972
  const draw=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1)*8300
  for(const map of arenaIds){
    const cells=skyline(map)
    for(let n=0;n<2100;n++){
      const x=draw(),z=draw(),h=Math.max(ground(x,z,map),map==='city'?roof(x,z,5):0)
      assert.equal(aboveSkyline(cells,x,h,z),false,map+' / '+n)
    }
  }
})

test('弯道扫描按本机速度方向和当前滚转投影，只读地形，不读取对手机动',()=>{
  const state=create(false,812,matchSetup(new URLSearchParams('map=pillars')))
  const [a,b]=state.p
  Object.assign(a,{x:28,y:800,z:980,vx:0,vy:0,vz:-190,bank:0,yaw:0})
  const fan=terrainFan(a)
  assert.ok(fan.center.eta>2.5&&fan.center.eta<=5)
  assert.ok(fan.center.crest>1500&&fan.center.near<750)
  assert.ok(Math.min(fan.left.crest,fan.right.crest)<fan.center.crest)
  const left=contestView(sense(state,0))
  assert.deepEqual(left.terrainFan,fan)
  left.terrainFan.center.near=9000
  Object.assign(b,{x:20000,z:-20000,vx:125,vy:-14,bank:-2})
  a.yaw=1.2
  assert.deepEqual(contestView(sense(state,0)).terrainFan,fan)
  a.vz=190
  assert.notDeepEqual(terrainFan(a),fan)
})

test('C1 实际控制 · 低速抢弯、高速加速、保速长弯、反打各有不同领先机体',()=>{
  const flightComparison=comparisonFor(c1)
  const rows=jetIds.map(id=>({
    id,slow:mouseTurn(id,1000,450,180).seconds,gain:sprint(id,1000,666).gain,
    exit:mouseTurn(id,1000,666,180).exit,swap:reverse(id,1000,666,1,true)
  }))
  const rank=key=>rows.slice().sort((a,b)=>a[key]-b[key]).map(a=>a.id)
  assert.equal(rank('slow')[0],'wisp')
  assert.equal(rank('gain').at(-1),'volt')
  assert.equal(rank('exit').at(-1),'orca')
  assert.equal(rank('swap')[0],'raven')
  for(const {id,slow,gain,exit,swap} of rows){
    const measured=flightComparison(id)
    assert.deepEqual(measured.map(c=>c.value),
      [Math.round(gain),+slow.toFixed(2),Math.round(exit),+(swap/HZ).toFixed(2)])
    assert.deepEqual(measured.map(c=>c.peak),['volt','wisp','orca','raven'].map(k=>k===id))
    assert.ok(measured.every(c=>c.ratio>0&&c.ratio<=1&&Number(c.text)===c.value))
  }
  const test=(id,sustained)=>loadEnvelope({...start(id,1000,666).p[0],sustained}).limit
  assert.ok(test('raven',0)>test('falcon',0))
  assert.ok(test('falcon',1)>test('raven',1))
})
test('低空迎头错开与俯冲拉起 · 同一开局用正式观察和实际弹道复飞',async()=>{
  const {readFile}=await import('node:fs/promises')
  const {assemble,assigned}=await import('../src/challengers.ts')
  const {runContest}=await import('../src/contest.ts')
  const template=await readFile(new URL('../examples/challenge/flight.template.js',import.meta.url),'utf8')
  const entrant=id=>({card:{kit:assigned(id)},source:assemble(id,template)})
  for(const [map,blue,red,draw,dive] of [
    ['coast','shear','wick','ea32ccd0eadcd0d6a01cd546863e2986'],
    ['pillars','post','wick','7ea686638a0ae372139468e55ff9cf03',true],
    ['pillars','post','echo','7ea686638a0ae372139468e55ff9cf03',true],
    // The second ridge filled the inside of the committed bank. Two of
    // these ended before either side could see the other.
    ['pillars','gull','shear','1054102685d4f63f0b83973c6f716b80'],
    ['pillars','post','gull','894adc4e1a4c2d35f44b46f1ea3d16df'],
    ['pillars','echo','gull','19fe895175cb3394084f03e7daf542fe'],
    // The volcano was alternately inside and outside the clearance scan.
    // Don't swap from vertical separation to lateral avoidance mid-pass.
    ['caldera','bell','needle','bdb06074cdcd0958aeaa7a671ca1b032'],
    ['caldera','gull','bell','dc82e35791193a98dde88d7724b82393']
  ]){
    let crashed=false,first=Infinity,seen=Infinity,down=0,min=Infinity
    const d=await runContest([entrant(blue),entrant(red)],map,draw,{frame(s){
      if(s.p.some(p=>p.crashed))crashed=true
      if(s.sight?.tick===s.tick)seen=Math.min(seen,s.tick)
      if(s.projectiles.length)first=Math.min(first,s.tick)
      down=Math.min(down,s.p[0].vy)
      min=Math.min(min,skyDist(...s.p))
    }})
    assert.deepEqual(d.failures,[])
    assert.equal(crashed,false,map+' / '+red)
    assert.equal(d.contact,false)
    assert.ok(seen<60*30 && first<60*40 && min<500,blue+' / '+red+' / '+draw)
    if(dive)assert.ok(down< -100)
  }
})
