import test from 'node:test'
import assert from 'node:assert/strict'
import report from '../docs/reports/energy-e5.json' with {type:'json'}
import prior from '../docs/reports/energy-e4.json' with {type:'json'}
import {clone,create,HZ,step} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {defaultPack} from '../src/payload.ts'
import {spawnPiece} from '../src/projectiles.ts'
import {takeSlot} from '../src/stores.ts'
import {energyTour} from '../src/energyTour.ts'
import {loadEnvelope,dragParts,designs,payload} from '../src/e2/model.ts'
import {ratings} from '../src/e5/limits.ts'
import {e5For,e5Step as fly,e4Step as old} from '../tools/envelope/physical.mjs'
import {start,halfTurn} from '../tools/envelope/e2-bench.mjs'
import {profile} from '../tools/envelope/e5-bench.mjs'

test('E5 · 普通拟真、首届、旧演示与经典模式分别路由，急转可接管',()=>{
  const cup=e5For(true,true)
  const source=create(false,37,matchSetup(new URLSearchParams({gun:'classic',pack:'PPSSNNFF'})))
  const check=clone(source)
  for(let i=0;i<90;i++){
    const actions=[{fire:true,rudder:i<30?1:0,flaps:true},{right:.3}]
    cup(source,actions)
    step(check,actions)
  }
  assert.deepEqual(source,check)
  for(const key of [undefined,'trial','energy'])assert.equal(e5For(true,false,key),fly)
  for(const key of ['tracking','handling','flaps','crossing'])assert.equal(e5For(true,false,key),cup)
  assert.notEqual(cup,fly)
  assert.equal(e5For(false,false),cup)
  assert.equal(fly.comparison,old)
  const {frames,comparison,chapters}=energyTour(matchSetup(),fly)
  assert.match(comparison[HZ],/^E5  首秒.*\nE4  首秒/)
  const i=chapters[3]
  assert.equal(frames[i].p[0].flightModel,'E5')
  const s=clone(frames[i])
  fly(s,[{level:true,lever:1},{}])
  assert.deepEqual(s,frames[i+1])
})

test('E5 · 高速上限受动压、挂重、损伤限制，大过载会增加阻力',()=>{
  for(const jet of jetIds){
    const a=start(jet,916,1500,defaultPack,fly).p[0]
    const limit=b=>loadEnvelope({...a,...b}).limit
    assert.equal(limit(),ratings[jet])
    assert.equal(limit({speed:120}),designs[jet].positive)
    assert.ok(limit({y:4400})<limit())
    assert.ok(limit({stock:'RRRRLLLL'})<limit())
    assert.equal(limit({stock:'--------'}),limit())
    assert.ok(limit({wing:.4,tail:.2})<limit())
    assert.ok(limit({flapPosition:1})<=limit())
    assert.equal(dragParts(a,.7,.8,0,0).induced,4*dragParts(a,.7,.4,0,0).induced)
  }
})

test('E5 · 五机双向高速航迹都更早通过两处测量点，实测对应机库数据，慢速保留分工',()=>{
  assert.equal(report.revision,fly.revision)
  assert.equal(report.hz,HZ)
  assert.equal(report.pack,defaultPack)
  assert.deepEqual(report.samples.map(r=>r.jet),jetIds)
  for(const [i,row] of report.samples.entries()){
    const {jet}=row
    assert.deepEqual(row,profile(jet))
    assert.deepEqual(row.e4,prior.samples[i].turns.find(t=>t.kmh===916))
    assert.equal(row.sustainRate,prior.samples[i].sustainRate)
    for(const gate of row.gates){
      const {kmh,now,old:before}=gate
      const left=halfTurn(jet,kmh,1500,-1,defaultPack,fly,true)
      assert.equal(left.sec,now.sec)
      assert.equal(left.quarter,now.quarter)
      assert.ok(Math.abs(left.exit-now.exit)<.01)
      assert.ok(now.sec<before.sec&&now.quarter<before.quarter)
      assert.ok(now.exit<before.exit&&now.energyChange<before.energyChange)
      assert.ok(!now.stalled&&Math.abs(now.deltaHeight)<10&&now.peakG<=ratings[jet]+.1)
    }
  }
})

function firing(sim,gun,pack='PPSSNNFF'){
  const s=sim.create(true,0,matchSetup(new URLSearchParams({gun,pack})))
  const shots=[],pairs=[]
  let atSpeed=0,scatter
  for(let i=0;i<60;i++){
    sim(s,[{fire:true},{}])
    if(!atSpeed&&s.p[0].spinUp===12)atSpeed=s.tick
    for(const p of s.projectiles){
      if(p.born!==s.tick)continue
      if(p.gun==='pod'){if(p.lane===-1)pairs.push(p.born)}
      else{
        shots.push(p.born)
        if(shots.length===10)scatter=Math.abs(p.dx)
      }
    }
  }
  return {shots,pairs,atSpeed,scatter}
}

test('E5 · 使用实弹离膛时刻检查四门主炮和吊舱，旧版可以交错运行',()=>{
  assert.equal(firing(fly,'classic').shots.length,20)
  assert.deepEqual(firing(fly,'heavy').shots,[1,40])
  const laser=firing(fly,'laser')
  assert.deepEqual(laser.shots.slice(0,3),[1,3,5])
  assert.ok(laser.shots.length>firing(old,'laser').shots.length)
  const stream=firing(fly,'stream'),e4=firing(old,'stream')
  assert.equal(stream.atSpeed,16)
  assert.equal(e4.atSpeed,12)
  assert.ok(stream.scatter>e4.scatter)
  assert.deepEqual(stream.pairs,[1,4,7,35,38,41])
  assert.deepEqual(e4.pairs,[1,4,7,31,34,37])
  assert.deepEqual(firing(fly,'stream','SSNNFF--').shots,stream.shots)
  assert.deepEqual(firing(old,'heavy').shots,[1,46])
  assert.equal(firing(old,'classic').shots.length,15)
  assert.deepEqual(firing(fly,'stream'),stream)
})

test('E5 · 雷鸣和星弦近距伤害只在本版生效，星弦远距仍为 1 点',()=>{
  function hit(sim,gun,distance,focusHits=0){
    const s=sim.create(false,0,matchSetup(new URLSearchParams({gun,pack:'SSNNFF--'})))
    const [a,b]=s.p
    for(const p of s.p){
      Object.assign(p,{x:0,y:2000,z:900,yaw:0,speed:205})
      sim.trim(p)
    }
    Object.assign(b,{x:-1.13,z:a.z-distance})
    a.focusHits=focusHits
    sim(s,[{fire:true},{}])
    const p=s.projectiles[0]
    // Start the target on the path of this actual round, with no
    // tracking correction after the shot. Both pilots keep level flight.
    b.y=p.y+distance*p.dy
    for(let n=0;n<40&&s.projectiles.length;n++)sim(s,[{},{}])
    return 100-b.life
  }
  assert.equal(hit(fly,'heavy',220),17)
  assert.equal(hit(old,'heavy',220),14)
  assert.equal(hit(old,'laser',480),1)
  assert.equal(hit(fly,'laser',480),2)
  assert.equal(hit(fly,'laser',480,3),3)
  assert.equal(hit(fly,'laser',955,6),1)
})

test('E5 · 吊舱和额外诱饵按格计重，岩鹰离架卸去双格载荷',()=>{
  const a=start('wisp',916,1500,'PPRRSSFF',fly).p[0]
  const b=start('wisp',916,1500,'PPRRSSFF',old).p[0]
  assert.equal(payload(a).mass,304+318+140+110)
  assert.equal(payload(b).mass,264+350+140+78)
  const fixed={...a,stock:'PP----FF'}
  assert.equal(payload(fixed).mass,414)
  assert.equal(payload({...fixed,podLinked:false,spareAmmo:0}).mass,414)
  assert.ok(payload(fixed).area>payload({...b,stock:fixed.stock}).area)
  a.missile='comet'
  takeSlot(a)
  assert.equal(a.stock,'PP--SSFF')
  assert.equal(payload(a).mass,554)
})

test('E5 · 同一开局下岩鹰转向增强，长空减弱，青隼不变，释放诱饵后仍可复制复演',()=>{
  function turn(sim,missile,flare=false){
    const s=sim.create(false,0,matchSetup(new URLSearchParams({missile})))
    Object.assign(s.p[0],{x:0,y:2200,z:1370,yaw:0})
    Object.assign(s.p[1],{x:1200,y:2300,z:-800,yaw:0})
    s.p.forEach(a=>sim.trim(a))
    spawnPiece(s,0,0)
    for(let i=0;i<22;i++)sim(s,[{},{flare:flare&&i===0}])
    if(!flare)return s.projectiles[0].dx
    const fork=clone(s)
    assert.ok(s.projectiles[0].echo)
    while(s.projectiles[0].echo&&s.tick<90){
      sim(s,[{},{}])
      sim(fork,[{},{}])
    }
    assert.deepEqual(s,fork)
    return s.tick
  }
  for(const flare of [false,true]){
    const difference=m=>turn(fly,m,flare)-turn(old,m,flare)
    assert.equal(difference('standard'),0)
    assert.ok((flare?-1:1)*difference('comet')>0)
    assert.ok((flare?-1:1)*difference('horizon')<0)
  }
})
