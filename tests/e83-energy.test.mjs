import test from 'node:test'
import assert from 'node:assert/strict'
import {tactics} from '../src/e8/tactics.ts'
import {sense} from '../src/e6/observe.ts'
import {e8Step as fly} from '../tools/envelope/physical.mjs'

function setup(jet='volt',distance=1360){
  const kit={jet,gun:'classic',missile:'standard',pack:'MMMMSSLB'}
  const s=fly.create(false,29,{map:'coast',physics:'realistic',blue:kit,red:kit})
  for(const [i,a] of s.p.entries()){
    Object.assign(a,{x:0,y:1500,z:-distance*i,speed:i?192:185,yaw:0})
    fly.trim(a)
  }
  const o=sense(s,0)
  assert.ok(o.visible)
  Object.assign(o.self,{boost:52,normalG:1,hitAge:20})
  return o
}
const stores=Object.freeze({fire:true,reload:false,pod:false,missile:true,select:'swift',flare:false})
const cruise=Object.freeze({...stores,right:.2,up:0,thrust:.15,flaps:true,boost:false})
const turn=Object.freeze({...cruise,right:1,thrust:.54,boost:true,flaps:false})

test('E8 · 逐电短距回攻加速，近距尾追、对冲、危险航段和余量不足不抢加力',()=>{
  const o=setup()
  const exit={...cruise,leg:'space',legEnd:2}
  o.self.speed=176
  o.target.right=1.1
  for(const skill of ['ace','hunter']){
    const go=v=>tactics(v,skill,exit)
    const commit=go(o)
    assert.ok(commit.boost&&!commit.flaps&&commit.thrust===1)
    for(const key of Object.keys(stores))assert.equal(commit[key],stores[key])
    for(const patch of [
      {incoming:true},
      {obstacleAhead:{}},{clearance:220},{edge:630},{terrainAhead:o.self.y-175},
      ...[{boost:4},{stalled:true},{engine:.7},{wing:.76},{returnTurn:1},{lowAssist:true},
        {speed:252}].map(p=>({self:{...o.self,...p}}))
    ])assert.equal(go({...o,...patch}).boost,false,JSON.stringify(patch))
    for(const leg of ['pass','split'])assert.equal(tactics(o,skill,{...cruise,leg}).boost,false)
    assert.equal(go(setup('falcon')).boost,false)
    for(const distance of [610,1280]){
      const tail=setup('volt',distance)
      tail.self.speed=176
      assert.equal(tactics(tail,skill,cruise).boost,false)
      tail.other.vz=-tail.other.vz
      assert.equal(tactics(tail,skill,cruise).boost,false)
    }
  }
})

test('E8 · 逐电盘旋保留回攻余量，失速、被追打、来弹与避障仍可用加力',()=>{
  const o=setup('volt',850)
  Object.assign(o.target,{right:1.85})
  Object.assign(o.self,{speed:161,boost:28,normalG:6.2,bank:1})
  const run=patch=>tactics({...o,...patch},'ace',turn)
  assert.equal(run({}).boost,false)
  for(const patch of [{incoming:true},{clearance:145},{obstacleAhead:{}},
    ...[{speed:134},{stalled:true},{hitAge:.61},{boost:80,speed:181}].map(p=>({self:{...o.self,...p}}))])
    assert.equal(run(patch).boost,true)
})

test('E8 · 逆翎只在近距短时抢角，拉不开时退出，不接管安全动作和武器',()=>{
  const o=setup('raven',650)
  Object.assign(o.target,{right:-1.45})
  Object.assign(o.self,{speed:172,normalG:3,bank:.7})
  const run=(patch,cmd=turn)=>tactics({...o,...patch},'hunter',cmd)
  const attack=run({closeTime:.7})
  assert.equal(attack.leg,'settle')
  assert.equal(attack.right,-1)
  assert.equal(attack.boost,false)
  for(const key of Object.keys(stores))assert.equal(attack[key],stores[key])
  for(const patch of [{closeTime:5},{incoming:true},{clearance:150},{obstacleAhead:{}},
    ...[{speed:139},{engine:.8},{stalled:true}].map(p=>({self:{...o.self,...p}}))])
    assert.notEqual(run(patch).right,-1,JSON.stringify(patch))
  const escape=run({self:{...o.self,hitAge:.5}})
  assert.equal(escape.restUntil,o.time+4)
  assert.ok(escape.boost)
  for(const leg of ['pass','split'])assert.equal(run({},{...turn,leg}).leg,leg)
})
