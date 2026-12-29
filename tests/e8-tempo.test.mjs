import assert from 'node:assert/strict'
import test from 'node:test'
import {BRAIN,HZ,LIMIT,clone,relative} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {singlePack,specials,glyph} from '../src/payload.ts'
import {e7Step as before,e8Step as fly,e8For} from '../tools/envelope/physical.mjs'
import {setRange,drone} from '../src/e6/range.ts'
import {sense} from '../src/e6/observe.ts'
import {pointsByCard,runs,railTicks,stream} from '../src/e8/weapons.ts'
import {aimPoint,tactics} from '../src/e8/tactics.ts'
import {warningBand} from '../src/warning.ts'
import {defenseCue} from '../src/threatHud.ts'
import {packDetail} from '../src/packEditor.ts'

function range(id,drill='trail',sim=fly){
  const setup=matchSetup(new URLSearchParams({gun:'classic',jet:'falcon',missile:id,pack:singlePack(id)}))
  setup.red={jet:'falcon',gun:'classic',missile:'standard',pack:'--------'}
  const s=sim.create(false,92,setup)
  setRange(s,drill,sim.trim)
  return s
}
test('E8 · 机库单发标称值、实际弹体和尾追直击吻合，六弹同样锁定，无开局保护',()=>{
  for(const id of specials){
    const s=range(id),[a,b]=s.p
    const note=packDetail(glyph[id],'E8')
    assert.ok(note.type.includes(String(pointsByCard[id])))
    for(let i=0;i<36;i++)fly(s,[{lever:.26,missile:true},drone('trail',i)])
    assert.equal(a.departure,36)
    assert.equal(a.recycle,railTicks)
    assert.equal(s.projectiles.length,id==='twin'?2:1)
    for(const q of s.projectiles)assert.equal(q.power,pointsByCard[id])
    for(let i=0;i<230&&a.flight;i++)fly(s,[{lever:.26},drone('trail',s.tick)])
    assert.equal(100-b.life,pointsByCard[id]*(id==='twin'?2:1),id)
  }
  assert.ok(pointsByCard.horizon+pointsByCard.comet<100)
  assert.equal(runs.swift.full,6)
  assert.equal(runs.horizon.ignition,29)
  assert.equal(runs.horizon.guide,40)
})
test('E8 · 过热调校不改变满转射速和双岚的独立弹仓，旧版不受影响',()=>{
  for(const sim of [before,fly]){
    const s=sim.create(true,12,matchSetup(new URLSearchParams('gun=stream&pack=PPFF----&jet=volt')))
    const a=s.p[0],born=[]
    while(!a.overheat&&s.tick<120){
      sim(s,[{fire:true},{}])
      if(s.projectiles.some(p=>p.born===s.tick&&p.gun==='stream'))born.push(s.tick)
    }
    assert.equal(a.podShots,12)
    assert.equal(born.at(-1)-born.at(-2),2)
    assert.equal(born.length,sim===fly?30:25)
    assert.equal(a.overheat,sim===fly?stream.pause:138)
    assert.equal(a.ammo,108-born.length)
  }
})

test('E8 · 变向预警早于新驾驶策略，诱饵时机与旧版一致',()=>{
  const current=range('standard').p[0],legacy=range('standard','trail',before).p[0]
  assert.equal(warningBand(1.9,'standard',current),'turn')
  assert.equal(warningBand(1.9,'standard',legacy),'far')
  assert.equal(defenseCue(current,1.9,'G',false,'standard'),'变向')
  assert.equal(defenseCue(current,.65,'G',false,'standard'),'G 诱饵')
  assert.equal(defenseCue(legacy,.65,'G',false,'standard'),'G 诱饵')
})
test('E8 · 慢目标跟瞄用炮口、弹速和连续可见样本，转弯修正不改变弹头方向',()=>{
  const s=range('standard'),o=sense(s,0),a=o.self,b=o.other
  assert.ok(o.visible)
  b.vx=80;b.vz=0
  o.target=relative(a,b)
  const untracked=aimPoint(o,0)
  assert.ok(untracked.right>.04)
  a.track={time:o.time-BRAIN/HZ,vx:74,vy:b.vy,vz:0,until:0}
  assert.ok(aimPoint(o,0).right>untracked.right)
  a.track={...a.track,time:o.time-2*BRAIN/HZ}
  assert.deepEqual(aimPoint(o,0),untracked)
  const pilot=Object.freeze({cursorX:0,cursorY:0,fire:true,missile:false,thrust:.4})
  const c=tactics(o,'hunter',pilot)
  assert.ok(c.cursorX>0&&c.fire&&!c.missile)
  assert.equal(c.track.vx,80)
  const split={leg:'split',right:-1,up:.8}
  const pass=tactics(o,'ace',split)
  assert.equal(pass.leg,'split');assert.equal(pass.right,-1);assert.equal(pass.up,.8)
  const e=clone(s)
  fly(s,[c,{}]);fly(e,[{...c,fire:false},{}])
  assert.equal(s.p[0].yaw,e.p[0].yaw)
  assert.equal(s.p[0].pitch,e.p[0].pitch)
})
test('E8 · 首届和经典保持冻结，飞行参考沿用 E6，普通限时仍为 150 秒',()=>{
  assert.equal(LIMIT,150*HZ)
  assert.equal(fly.comparison.revision,'E6')
  assert.equal(e8For(true,false),fly)
  assert.equal(e8For(true,true),e8For(false,false))
  assert.equal(e8For(true,true),e8For(true,false,'crossing'))
})

test('E8 · 苍鲸沿原坡度持续盘旋，飞萤抢内圈，接近障碍、来弹与防撞优先',()=>{
  const o=sense(range('standard'),0)
  Object.assign(o,{incoming:false,obstacleAhead:false,clearance:1700,terrainAhead:0,edge:4600,closeTime:2})
  const a=o.self
  Object.assign(a,{jet:'orca',bank:.9,speed:164,engine:0,wing:0,flaps:false,y:1900,hitAge:5})
  Object.assign(o.target,{range:620,right:2.25})
  const act={right:.3,up:.12,fire:false,missile:false,leg:'space'}
  const wide=tactics(o,'hunter',act)
  assert.equal(wide.right,-1);assert.equal(wide.flaps,false)
  a.jet='wisp'
  const tight=tactics(o,'hunter',act)
  assert.equal(tight.right,1);assert.equal(tight.flaps,true)
  assert.ok(tight.thrust<wide.thrust)
  assert.equal(tactics(o,'hunter',{...act,leg:'pass'}).right,.3)
  for(const obstacle of [{obstacleAhead:true},{incoming:true},{clearance:260}]){
    assert.equal(tactics({...o,...obstacle},'hunter',act).right,.3)
  }
  a.hitAge=o.other.hitAge=o.closeTime=9
  assert.equal(tactics(o,'hunter',act).right,.3)
})
