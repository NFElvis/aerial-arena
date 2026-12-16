import test from 'node:test'
import assert from 'node:assert/strict'
import {create,clone,step,sense,position,BRAIN,HZ} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {guns,missiles} from '../src/catalog.ts'
import {previewFrame} from '../src/lead.ts'
import {advancePieces,capturePose,outlet,spawnPiece,travel} from '../src/projectiles.ts'
import {gunAim} from '../tools/gun-aim.mjs'

function laser(){
  const s=create(false,0,{blue:{gun:'laser'}})
  Object.assign(s.p[0],{x:0,y:2200,z:1600,yaw:0})
  Object.assign(s.p[1],{x:0,y:2200,z:600,yaw:0})
  return s
}

test('类人档只延迟精瞄，单席历史独立，失去视野后清空',()=>{
  const s=laser(),o=sense(s,0)
  const cmd={cursorX:.22,cursorY:0,fire:true,boost:true,missile:false,flare:true}
  const run=gunAim('human',2),other=gunAim('human',2)
  assert.equal(gunAim('bot',0)(o,cmd),cmd)
  const history=[0,1,2].map(i=>run({...o,time:i*BRAIN/HZ},cmd))
  assert.ok(history.slice(0,2).every(r=>Math.abs(r.cursorX)<.005))
  assert.ok(history[2].cursorX>.07&&history[2].cursorX<.09)
  for(const key of ['fire','boost','missile','flare'])assert.equal(history[2][key],cmd[key])
  assert.equal(run({...o,visible:false},cmd),cmd)
  assert.deepEqual(run(o,cmd),other(o,cmd))
  assert.deepEqual(run(o,{right:1}),{right:1})
})

test('激光横穿预瞄符合匀速交点，180 米一步穿过目标仍由扫掠命中',()=>{
  const s=laser(),[a,b]=s.p,origin=outlet(a)
  const vx=185/HZ,d=1000,t=d/travel.laser
  Object.assign(b,{x:origin.x-vx*t,y:origin.y,z:origin.z-d,vx:vx*HZ,vy:0,vz:0})
  const mark=previewFrame(a,b).sub(position(a)).normalize()
  assert.ok(Math.abs(mark.x)<1e-6&&Math.abs(mark.y)<1e-6&&mark.z<0)
  a.shots=1
  spawnPiece(s,0,-1)
  for(let i=1;i<=Math.ceil(t);i++){
    const before=s.p.map(capturePose)
    s.tick++;b.x+=vx
    advancePieces(s,before)
    assert.equal(a.hits,i===Math.ceil(t)?1:0)
  }
  assert.equal(s.contacts.length,1)
  assert.ok(s.contacts[0].fromZ-b.z>50)
})

test('单次点按覆盖后续两帧的真实指向，不能补空枪或重复扣血，克隆可重演',()=>{
  const s=laser(),a=s.p[0]
  a.yaw=.04
  step(s,[{fire:true},{}])
  const miss=clone(s)
  a.yaw=0
  step(s,[{},{}])
  const replay=clone(s)
  for(const f of [s,miss,replay])while(f.tick<14)step(f,[{},{}])
  assert.deepEqual(s,replay)
  assert.deepEqual([a.ammo,a.shots,a.hits,s.p[1].life],[guns.laser.clip-1,1,1,99])
  assert.equal(miss.p[1].life,100)
  const held=laser()
  for(let i=0;i<24;i++)step(held,[{fire:i<12},{}])
  assert.deepEqual([held.p[0].shots,held.p[0].hits,held.p[1].life],[4,4,96])
})

function horizon(distance){
  const s=create(false,41,{physics:'realistic',blue:{missile:'horizon'}})
  const [a,b]=s.p
  Object.assign(a,{x:0,y:2200,z:2200,yaw:0,lock:missiles.horizon.lock-1})
  Object.assign(b,{x:0,y:2200,z:2200-distance,yaw:Math.PI})
  trimStart(a);trimStart(b)
  step(s,[{missile:true},{}])
  assert.equal(s.projectiles.length,1)
  return s
}
function finish(s,press=-1){
  while(s.projectiles.length&&s.tick<=missiles.horizon.flight)step(s,[{},{flare:s.tick===press}])
  assert.equal(s.projectiles.length,0)
  return s.p[1].life
}

test('长空按发射时距离结算，远射单按可断追，近射仍需配合机动',()=>{
  const far=horizon(4300),near=horizon(2600)
  assert.equal(far.projectiles[0].longShot,true)
  assert.equal(finish(clone(far)),60)
  const wounded=clone(far)
  wounded.p[1].life=60
  assert.equal(finish(wounded),20)
  assert.equal(finish(clone(near)),56)
  assert.equal(finish(near,30),56)
  const replay=clone(far)
  assert.equal(finish(far,30),100)
  assert.equal(far.p[1].flares,1)
  finish(replay,30)
  assert.deepEqual(far,replay)
  const late=horizon(4300),b=late.p[1]
  Object.assign(late.projectiles[0],{x:b.x,y:b.y,z:b.z+2})
  step(late,[{},{flare:true}])
  assert.equal(b.life,60)
})
