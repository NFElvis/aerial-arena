import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {clone,create,step,sense,inZone,HZ} from '../src/core.ts'
import {capturePose,sweepHull,travel} from '../src/projectiles.ts'
import {crossing} from '../src/terrain.ts'
import {jetIds} from '../src/fleet.ts'
import {fins} from '../src/planform.ts'
import {missiles} from '../src/catalog.ts'
import {interpolate} from '../src/interpolate.ts'

function match(d,missile='standard'){
  const s=create(false,41,{blue:{missile}})
  Object.assign(s.p[0],{x:0,y:1620,z:600,yaw:0})
  Object.assign(s.p[1],{x:0,y:1620,z:600-d,yaw:0})
  return s
}
function serve(d,missile){
  const s=match(d,missile)
  s.p[0].lock=missiles[s.p[0].missile].lock-1
  step(s,[{missile:true},{}])
  assert.ok(s.projectiles.length)
  return s
}
function finish(s,input={}){
  for(let i=0;i<250&&s.projectiles.length;i++)step(s,[{},input])
  assert.equal(s.projectiles.length,0)
  return s
}

test('横穿目标在准星内能离开弹道，在准星外也能与提前到达的炮弹相交',()=>{
  const leadX=-Math.round(520/travel.classic*185/HZ)
  for(const x of [0,leadX]){
    const s=match(520),[a,b]=s.p
    Object.assign(b,{x,yaw:-Math.PI/2})
    assert.equal(inZone(a,b),x===0)
    step(s,[{fire:true},{}])
    assert.equal(b.life,100)
    const [piece]=s.projectiles,prior=clone(s)
    step(s,[{},{}])
    const mid=interpolate(prior,s,.5)
    assert.equal(mid.projectiles[0].z,(prior.projectiles[0].z+piece.z)/2)
    assert.notEqual(piece,prior.projectiles[0])
    finish(s)
    assert.equal(a.hits,x===0?0:1)
    assert.equal(b.life,x===0?100:98)
    if(x!==0)assert.equal(s.contacts[0].surface,'wing')
    finish(prior);assert.deepEqual(s,prior)
  }
})

test('同一组操作在近处碰撞，远处擦过，结果取决于相交',()=>{
  const near=serve(740),far=serve(1350)
  for(const s of [near,far]){
    assert.equal(sense(s,1).incoming,true)
    while(s.projectiles.length&&s.tick<210)step(s,[{},s.tick<=59?{right:1}:{}])
    assert.equal(sense(s,1).incomingRange,null)
  }
  assert.deepEqual([near.p[1].life,far.p[1].life],[100-missiles.standard.damage,100])
  assert.deepEqual([near.p[1].dodges,far.p[1].dodges],[0,1])
})

test('同种弹体不同接触时间，寿命到期不补伤害，改变机头角度不能免除已经发生的相交',()=>{
  const a=finish(serve(740)),b=finish(serve(1530))
  assert.ok(a.tick<b.tick&&b.tick<missiles.standard.flight)
  assert.equal(a.p[1].life,b.p[1].life)
  const miss=serve(1530)
  miss.projectiles[0].remaining=1
  finish(miss);assert.equal(miss.p[1].life,100);assert.deepEqual(miss.contacts,[])
  const hit=serve(1530),target=hit.p[1]
  target.yaw=2
  Object.assign(hit.projectiles[0],{x:target.x,y:target.y,z:target.z+2})
  step(hit,[{},{}])
  assert.equal(hit.p[1].life,100-missiles.standard.damage)
  assert.equal(hit.contacts.length,1)
})

test('无操作时飞过的弹体只显示来袭结束，最后一帧的诱饵也不会抹掉接触',()=>{
  const idle=serve(740)
  idle.projectiles[0].x+=160
  finish(idle)
  assert.equal(idle.p[1].life,100)
  assert.equal(idle.p[1].dodges,0)
  const s=serve(740)
  const b=s.p[1]
  Object.assign(s.projectiles[0],{x:b.x,y:b.y,z:b.z+2})
  step(s,[{},{flare:true}])
  assert.equal(b.flares,1)
  assert.equal(b.life,100-missiles.standard.damage)
  assert.equal(b.dodges,0)
})

test('双星归档逻辑直接挂装时两条路径仍独立，只有一枚接触时只算一次',()=>{
  const s=match(740,'standard')
  s.p[0].missile='twin'
  s.p[0].lock=missiles.twin.lock-1
  step(s,[{missile:true},{}])
  assert.equal(s.projectiles.length,2)
  s.projectiles[0].remaining=1
  finish(s)
  assert.equal(s.p[0].rocketHits,1)
  assert.equal(s.p[1].life,100-missiles.twin.damage/2)
  assert.equal(s.p[1].dodges,0)
})

test('两帧端点都在外面时检查整个移动线段，翼外空隙不会被算成机身',()=>{
  const a=match(740).p[0]
  a.y=a.z=0
  const before=capturePose(a)
  a.x=3
  const after=capturePose(a)
  const cross=x=>sweepHull(new Vector3(x,0,100),new Vector3(x,0,-100),before,after,a.jet,.1)
  assert.equal(cross(1).hit,'body')
  assert.equal(cross(7).hit,'wing')
  assert.equal(cross(13).hit,undefined)
  assert.ok(cross(1).time>.4&&cross(1).time<.6)
})

test('五种机型各自的垂尾都能被穿过，单垂尾和双垂尾的中线留空不同',()=>{
  const a=match(740).p[0]
  a.y=a.z=0
  const pose=capturePose(a)
  for(const id of jetIds){
    const [x,y]=fins[id][1]
    const hit=t=>sweepHull(new Vector3(t,y-.12,12),new Vector3(t,y-.12,-12),pose,pose,id,.12).hit
    assert.equal(hit(x),'tail',id)
    assert.equal(hit(0),id==='wisp'?'tail':undefined,id)
  }
})

test('一步内同时经过桥面和机身，优先处理更早的接触',()=>{
  const s=match(740),b=s.p[1]
  step(s,[{fire:true},{}])
  Object.assign(b,{x:0,y:crossing.deck-22,z:crossing.z})
  Object.assign(s.projectiles[0],{x:0,y:crossing.deck+18,z:crossing.z-3,dx:0,dy:-1,dz:0,pace:56})
  step(s,[{},{}])
  assert.equal(b.life,100)
  assert.equal(s.contacts.length,1)
  assert.equal(s.contacts[0].surface,'building')
  assert.equal(s.p[0].hits,0)
})

test('海面与桥面截断轨迹，在接触处记录特效，历史帧可单独重放',()=>{
  for(const surface of ['water','building']){
    const s=create(true)
    step(s,[{fire:true},{}])
    const deck=surface==='water'?0:crossing.deck
    Object.assign(s.projectiles[0],{x:0,y:deck+14,z:deck?crossing.z:0,dx:0,dy:-1,dz:0})
    step(s,[{},{}])
    assert.equal(s.projectiles.length,0)
    const copy=clone(s)
    assert.equal(s.contacts[0].surface,surface)
    assert.ok(Math.abs(s.contacts[0].y-deck)<8)
    s.contacts[0].y=1000
    assert.notEqual(s.contacts[0].y,copy.contacts[0].y)
    step(s,[{},{}]);assert.deepEqual(s.contacts,[])
    assert.equal(copy.contacts.length,1)
  }
})
