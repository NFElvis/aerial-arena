import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {configure,fromLink,arenaIds,guns,gunIds,missiles,missileIds,INCLUDE_ARCHIVED_MISSILES} from '../src/catalog.ts'
import {create,step,clone,setupOf,sense,openView,HZ,DECOY_CD,MAX_DECOYS,MAX_ROCKETS,skyDist} from '../src/core.ts'
import {ground,obstacle,obstructionAhead,crossing} from '../src/terrain.ts'
import {buildings,roof} from '../src/regions.ts'
import {coastTour,routeNames} from '../src/tour.ts'
import {socket} from '../src/stage.ts'
import {exhibition} from '../src/exhibition.ts'
import {interpolate} from '../src/interpolate.ts'

function duel(gun='classic',missile='standard'){
  const s=create(false,17,{blue:{gun,missile}})
  Object.assign(s.p[0],{x:0,y:1620,z:2500,yaw:0})
  Object.assign(s.p[1],{x:0,y:1620,z:1760,yaw:0})
  return s
}
function launch(missile,distance=740){
  const s=duel('classic',missile)
  s.p[1].z=s.p[0].z-distance
  const a=s.p[0],spec=missiles[missile]
  for(let k=0;k<spec.lock-1;k++)step(s,[{missile:true},{}])
  assert.equal(a.rockets,8)
  assert.equal(sense(s,0).locked,false)
  step(s,[{},{}])
  assert.equal(sense(s,0).locked,true)
  step(s,[{missile:true},{}])
  assert.equal(a.flight,spec.flight)
  assert.equal(a.rockets,8-spec.cost)
  assert.equal(a.recycle,spec.cycle)
  return s
}

test('六张地图、五种主武器与当前启用导弹可自由组合，阵营装备互不影响',()=>{
  const set=new Set()
  for(const map of arenaIds)for(const gun of gunIds)for(const missile of missileIds){
    const config=configure({map,blue:{gun,missile},red:{gun:'stream',missile:'horizon'}})
    const s=create(false,1237,config)
    assert.deepEqual(setupOf(s),config)
    assert.equal(s.p[0].ammo,guns[gun].clip)
    assert.equal(sense(s,1).map,map)
    assert.equal(sense(s,0).loadout.rounds,missiles[missile].cost)
    assert.equal(sense(s,1).loadout.missile,'horizon')
    assert.equal(s.p[0].gunAssist,false)
    set.add(JSON.stringify(config))
  }
  assert.equal(set.size,arenaIds.length*gunIds.length*missileIds.length)
})

test('配置与链接校验非法值，默认红方跟随蓝方，但不共享可变对象',()=>{
  assert.deepEqual(fromLink(new URLSearchParams('map=__proto__&gun=bad&missile=constructor')),configure())
  const config=fromLink(new URLSearchParams('map=city&gun=burst&missile=horizon&red_missile=swift'))
  assert.deepEqual(config,{map:'city',blue:{jet:'falcon',gun:'classic',missile:'horizon'},red:{jet:'falcon',gun:'classic',missile:'swift'}})
  const other=configure({blue:config.blue})
  assert.deepEqual(other.blue,other.red)
  assert.notEqual(other.blue,other.red)
  const s=create(false,23,config)
  config.blue.missile='standard'
  assert.equal(s.p[0].missile,'horizon')
})

test('每图 3000 个对战开局都留有净空，最大范围的装备也不能开局锁定',()=>{
  for(const map of arenaIds)for(let seed=0;seed<3000;seed++){
    const s=create(false,seed,{map,blue:{gun:'heavy',missile:'comet'}})
    for(const a of s.p){
      assert.ok(a.y-ground(a.x,a.z,map)>400)
      assert.equal(obstacle(a.x,a.y,a.z,map),'')
    }
    assert.ok(skyDist(...s.p)>Math.max(...missileIds.map(id=>missiles[id].range)))
  }
})

test('各地图独立碰撞，城市建筑挡住游戏标记，接近时有提示，其他地图没有幽灵桥梁',()=>{
  const b=buildings.find(b=>b.h>310)
  assert.equal(roof(b.x,b.z),b.h)
  assert.equal(obstacle(b.x,100,b.z,'city'),'大楼')
  assert.equal(obstacle(b.x,b.h+15,b.z,'city'),'')
  assert.equal(obstacle(0,2,0,'city'),'','港口水面不应误报大楼')
  assert.equal(obstacle(0,crossing.deck,crossing.z),'跨海桥')
  for(const map of arenaIds.slice(1))assert.equal(obstacle(0,crossing.deck,crossing.z,map),'')
  const s=create(false,20,{map:'city'})
  Object.assign(s.p[0],{x:b.x,y:160,z:b.z+100,vx:0,vy:0,vz:-170})
  Object.assign(s.p[1],{x:b.x,y:160,z:b.z-100})
  assert.equal(obstructionAhead(s.p[0]).name,'大楼')
  assert.equal(openView(...s.p),false)
  for(const a of s.p)a.y=790
  assert.equal(openView(...s.p),true)
  Object.assign(s.p[0],{x:b.x,z:b.z,y:b.h-10})
  step(s,[{},{}])
  assert.equal(s.reason,'撞上大楼')
})

test('每条 30 秒试飞有四个章节，全程不中断，接管帧保留地图和挂载',()=>{
  for(const map of arenaIds){
    const {frames,chapters}=coastTour({map,blue:{gun:'heavy',missile:'horizon'}})
    assert.equal(frames.length,30*HZ+1)
    assert.equal(chapters.length,routeNames[map].length)
    assert.ok(chapters.every((t,i)=>i===0?t===0:t>chapters[i-1]&&t<frames.length))
    let prev=frames[0].p[0]
    for(const s of frames){
      const a=s.p[0]
      assert.ok(skyDist(a,prev)<7)
      assert.equal(a.map,map)
      assert.equal(a.missile,'horizon')
      assert.ok(a.y>ground(a.x,a.z,map)+5)
      assert.equal(obstacle(a.x,a.y,a.z,map),'')
      prev=a
    }
    const live=clone(frames[chapters[2]])
    step(live,[{fire:true},{}])
    assert.equal(live.p[0].ammo,guns.classic.clip-1)
    assert.equal(frames[chapters[2]].p[0].ammo,guns.classic.clip)
  }
})

test('自由飞行重生保留所选地图和挂载，避开屋顶',()=>{
  for(const map of arenaIds){
    const config=configure({map,blue:{gun:'burst',missile:'swift'}})
    const s=create(true,6,config)
    const b=buildings[14]
    Object.assign(s.p[0],{x:b.x,z:b.z,y:-14})
    step(s,[{},{}])
    assert.deepEqual(setupOf(s),config)
    assert.equal(s.p[0].ammo,guns.classic.clip)
    assert.equal(s.p[0].life,100)
    assert.ok(s.p[0].y>ground(s.p[0].x,s.p[0].z,map))
    if(map==='city')assert.ok(s.p[0].y>b.h)
  }
})

test('五种主武器的单次输入、连射和装填分别按所选数值结算',()=>{
  for(const gun of gunIds){
    const s=duel(gun)
    const a=s.p[0],b=s.p[1],g=guns[gun]
    if(gun==='pod')b.y-=.5 // both outer tracks cross the wing surfaces
    step(s,[{fire:true},{}])
    const count=gun==='pod'?2:1
    assert.equal(a.ammo,g.clip-count)
    assert.equal(b.life,100)
    assert.equal(s.projectiles.length,count)
    for(let i=0;i<8;i++)step(s,[{},{}])
    assert.equal(a.shots,gun==='burst'?3:count)
    step(s,[{reload:true},{}])
    assert.equal(a.reload,g.reload)
    for(let i=0;i<g.reload;i++)step(s,[{},{}])
    assert.equal(a.ammo,g.clip)
    assert.equal(a.hits,a.shots)
    assert.equal(b.life,100-g.damage*a.hits)
    const f=create(true,0,{blue:{gun,missile:'swift'}})
    while(f.p[0].reload===0&&f.tick<650)step(f,[{fire:true},{}])
    assert.equal(f.p[0].shots,g.clip)
    assert.equal(f.p[0].ammo,0)
    assert.equal(f.p[0].burst,0)
  }
})

test('启用导弹沿各自轨迹直接触碰才扣分',()=>{
  for(const id of missileIds){
    const s=launch(id,id==='horizon'?2200:740),m=missiles[id]
    const [a,b]=s.p
    assert.ok(sense(s,1).incoming)
    const start=s.tick
    while(a.flight&&s.tick-start<m.flight){
      assert.equal(b.life,100)
      step(s,[{},{}])
    }
    assert.ok(s.tick-start>1&&s.tick-start<m.flight)
    assert.equal(s.contacts.length,m.cost)
    assert.equal(b.life,100-m.damage)
    assert.equal(b.boost,id==='pulse'?60:100)
    assert.equal(a.rocketHits,m.cost)
    assert.equal(a.flight,0)
    assert.ok(!sense(s,1).incoming)
  }
})

test('精简后的主流弹体均可单靠机动避开，未开归档开关时旧归档弹种映射为青隼',()=>{
  for(const id of ['standard','swift','horizon']){
    const s=launch(id,id==='swift'?1500:id==='horizon'?2400:1350),[a,b]=s.p
    for(let j=0;j<missiles[id].flight;j++)
      step(s,[{},{right:1}])
    assert.equal(b.flares,2)
    assert.equal(a.rocketHits,0,id)
    assert.equal(b.life,100)
    assert.equal(b.evadeKind,1)
    assert.equal(b.dodges,1)
  }
  if(!INCLUDE_ARCHIVED_MISSILES){
    for(const archived of ['comet','nova','twin','pulse']){
      assert.equal(configure({blue:{missile:archived}}).blue.missile,'standard')
      assert.equal(configure({blue:{missile:'swift'},red:{missile:archived}}).red.missile,'standard')
    }
  }
})

test('诱饵只有两次，冷却仅限制连续释放，等待不会补充',()=>{
  const s=duel(),a=s.p[0]
  assert.equal(MAX_DECOYS,2);assert.equal(DECOY_CD,6*HZ)
  for(let j=0;j<DECOY_CD;j++)step(s,[{flare:true},{}])
  assert.equal(a.flares,1)
  step(s,[{flare:true},{}]);assert.equal(a.flares,0)
  for(let j=0;j<DECOY_CD+3;j++)step(s,[{flare:true},{}])
  assert.equal(a.flares,0);assert.equal(a.flareCD,0);assert.ok(a.flareAge>6)
})

test('导弹从翼下挂架按序离开，剩余挂载与回放画面一致',()=>{
  const s=launch('standard'),[a]=s.p,spec=missiles.standard
  for(let i=0;i<4;i++){
    if(i){
      s.projectiles=[];a.recycle=0;a.flight=0;a.lock=spec.lock
      step(s,[{missile:true},{}])
    }
    assert.equal(a.rockets,MAX_ROCKETS-(i+1))
    const out=new Vector3().copy(s.projectiles.find(o=>o.lane===i))
    assert.ok(out.distanceTo(socket(a,i))<.000001)
    const before=clone(s)
    step(s,[{},{}])
    const partial=interpolate(before,s,.52)
    assert.equal(partial.p[0].missile,'standard')
    assert.equal(partial.p[0].rockets,before.p[0].rockets)
  }
  a.rockets=0;a.recycle=0;a.flight=0
  for(let i=0;i<100;i++)step(s,[{missile:true},{}])
  assert.equal(a.rockets,0)
  assert.equal(a.flight,0)
})

test('地图切换、另开一局和历史分支不会串改装备或地形',()=>{
  const config=configure({map:'caldera',blue:{gun:'heavy',missile:'horizon'},red:{gun:'stream',missile:'swift'}})
  const frames=exhibition(1237,config)
  const f=frames.find(s=>s.p.some(a=>a.flight>0))
  assert.ok(f)
  const saved=clone(f),branch=clone(f)
  const separate=create(false,10,{map:'fjord'})
  step(branch,[{right:-1},{}]);step(separate,[{},{}])
  assert.deepEqual(f,saved)
  assert.deepEqual(setupOf(branch),config)
  assert.equal(separate.p[0].map,'fjord')
  assert.equal(setupOf(separate).blue.missile,'standard')
})
