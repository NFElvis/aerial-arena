import test from 'node:test'
import assert from 'node:assert/strict'
import {HZ,BRAIN,clone} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {sense} from '../src/e6/observe.ts'
import {intercept} from '../src/e8/interceptor.ts'
import {e7Step as before,e8Step as now} from '../tools/envelope/physical.mjs'

const board={gun:'classic',missile:'standard',pack:'MMMMSSLB'}
function game(fly,jet='volt'){
  return fly.create(false,18245,{map:'coast',physics:'realistic',
    blue:{...board,jet},red:{...board,jet:'falcon'}})
}
function reading(jet='volt'){
  const s=game(now,jet)
  Object.assign(s.p[0],{x:0,y:1700,z:1100,speed:190,yaw:0})
  Object.assign(s.p[1],{x:0,y:1800,z:-1300,speed:185,yaw:Math.PI})
  for(const p of s.p)now.trim(p)
  const o=sense(s,0)
  assert.ok(o.visible)
  return o
}
const armament={fire:false,missile:true,reload:false,flare:true,select:'swift',pod:false}
const command=Object.freeze({...armament,right:.12,up:-.17,boost:false,flaps:true,thrust:-.4})

test('E8 · 截击只调整逐电的飞行输入，失去视线和安全动作优先',()=>{
  for(const id of jetIds.filter(id=>id!=='volt'))
    assert.equal(intercept(reading(id),'ace',command),command)
  const o=reading(),other=new Proxy({},{get(){throw Error('读到了不可见对手')}})
  assert.equal(intercept({...o,visible:false,other},'ace',command),command)
  for(const patch of [{obstacleAhead:{}},{edge:580},{clearance:210},{terrainAhead:o.self.y-100}]){
    assert.equal(intercept({...o,...patch},'hunter',command),command)
  }
  for(const patch of [{wing:.71},{engine:.86},{stalled:true},{lowAssist:true},{returnDive:true},{returnTurn:1},
    {realistic:false},{pack:undefined},{y:3910}])
    assert.equal(intercept({...o,self:{...o.self,...patch}},'hunter',command),command)
  for(const leg of ['pass','split']){
    const c={...command,leg}
    assert.equal(intercept(o,'ace',c),c)
  }
})

test('E8 · 远截加速，有余速时转回目标，近距同向追尾保留减速',()=>{
  const o=reading()
  o.target.range=3400
  o.other.z=o.self.z-3400
  const copy=structuredClone(o)
  for(const skill of ['hunter','ace']){
    const c=intercept(o,skill,command)
    assert.ok(c.boost&&!c.flaps&&c.thrust===1)
    assert.equal(c.right,command.right)
    assert.equal(c.up,command.up)
    for(const k of Object.keys(armament))assert.equal(c[k],armament[k])
    const lowReserve={...o,self:{...o.self,boost:4}}
    assert.equal(intercept(lowReserve,skill,command).boost,false)
    const tail={...o,other:{...o.other,vz:o.self.vz},target:{...o.target,range:450}}
    assert.equal(intercept(tail,skill,command),command)
    for(const sign of [-1,1])for(const leg of ['open','space','reverse']){
      const cross={...o,time:42,target:{range:1150,right:sign*.97,up:0}}
      const opening={...command,leg,right:0,legEnd:47}
      const cut=intercept(cross,skill,opening)
      assert.equal(cut.leg,'settle')
      assert.ok(cut.legEnd>=cross.time&&cut.legEnd<cross.time+1)
      assert.ok(cut.right*sign>.75&&Math.abs(cut.up)<=1)
      for(const k of Object.keys(armament))assert.equal(cut[k],armament[k])
      assert.equal(intercept({...cross,incoming:true},skill,opening).leg,leg)
      assert.equal(intercept({...cross,target:{...cross.target,right:sign*2.8}},skill,opening).leg,leg)
    }
  }
  assert.deepEqual(o,copy)
})

test('E8 · 同输入逐电沿用 E7 动力，内置飞行员可复现开局高速截击',()=>{
  for(const skill of ['hunter','ace']){
    const old=game(before),modern=game(now),same=game(before)
    let slow,fast
    for(let i=0;i<6*HZ;i++){
      if(i%BRAIN===0){
        slow=before.bot(sense(old,0),skill)
        fast=now.bot(sense(modern,0),skill)
      }
      before(old,[slow,{}])
      now(modern,[fast,{}])
      before(same,[fast,{}])
      // Same thrust and motion during the pass. E8 waits to replenish.
      assert.ok(modern.p[0].boost<=same.p[0].boost)
      for(const k of ['x','y','z','vx','vy','vz','pitch','bank','yaw','normalG','boosting','surge','speed']){
        assert.equal(modern.p[0][k],same.p[0][k],k)
      }
    }
    const v=modern.p[0]
    assert.ok(v.speed>old.p[0].speed+12&&v.speed*3.6>800,skill)
    assert.ok(v.boost<old.p[0].boost&&!v.lowAssist&&!v.stalled,skill)
    const copy=clone(modern)
    for(let i=0;i<3*BRAIN;i+=BRAIN){
      const replay=[modern,copy].map(s=>now.bot(sense(s,0),skill))
      assert.deepEqual(replay[0],replay[1])
      for(let t=0;t<BRAIN;t++){
        now(modern,[replay[0],{}])
        now(copy,[replay[1],{}])
      }
      assert.deepEqual(modern,copy)
    }
  }
})
