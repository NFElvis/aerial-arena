import assert from 'node:assert/strict'
import test from 'node:test'
import {BRAIN,HZ,create,relative} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {primaryIds} from '../src/payload.ts'
import {outlet,podDirection,travel} from '../src/projectiles.ts'
import {sense} from '../src/e6/observe.ts'
import {playPrimary,setStores} from '../src/e6/armament.ts'
import {guns} from '../src/e8/weapons.ts'
import {strideOf} from '../src/e8/rounds.ts'
import {aimPoint,gunnery,trackingPoint} from '../src/e8/gunnery.ts'
import {tactics} from '../src/e8/tactics.ts'

// Only take one public reading. No roll-out, enemy inputs or future frames.
function scene(gun,d=500,x=0,vx=0,pack='PPFF----'){
  const s=create(false,42,{map:'coast',physics:'realistic',blue:{jet:'falcon',gun,pack}})
  for(const p of s.p)Object.assign(p,{flightModel:'E8',x:0,y:1900,z:0,pitch:0,yaw:0,bank:0,vx:0,vy:0,vz:0})
  Object.assign(s.p[1],{x,z:-d,vx})
  return s
}
const read=s=>sense(s,0)
const pilot=Object.freeze({right:.27,up:-.12,thrust:.6,boost:true,flaps:true,
  cursorX:0,cursorY:0,flare:true,select:'swift',missile:true})
const order=s=>gunnery(read(s),'ace',pilot)
const shoot=(s,c)=>{setStores(s.p[0],c);playPrimary(s,0,c)}

test('E8.4 · 五机滚转时双岚的两条枪线独立计算，交汇前后均可指向正确的提前点',()=>{
  const o=read(scene('laser')),a=o.self,b=o.other
  for(const jet of jetIds)for(const lane of [-1,-2])for(const meters of [180,430,800]){
    Object.assign(a,{jet,bank:1.03,pitch:.17,yaw:-.38,spin:.2})
    const end=outlet(a,lane,'pod').addScaledVector(podDirection(a,lane),meters)
    const dt=meters/(travel.pod*HZ)
    Object.assign(b,{x:end.x-130*dt,y:end.y-30*dt,z:end.z,vx:130,vy:30})
    o.target=relative(a,b)
    const p=aimPoint(o,0,'pod',lane)
    assert.ok(Math.hypot(p.right,p.up)<.0001,jet+' '+lane+' '+meters)
    assert.ok(Math.abs(p.range-meters)<.1)
  }
})
test('E8.4 · 四款主炮按各自炮口和弹速瞄准，星弦直瞄，已有驾驶、挂载与防御命令保留',()=>{
  for(const gun of primaryIds)for(const level of ['hunter','ace']){
    const s=scene(gun,500,0,220,'FFBB----'),o=read(s)
    const direct=gunnery(o,level,Object.freeze({...pilot,fire:true,pod:true,reload:true}))
    assert.deepEqual(direct,{...pilot,fire:gun==='laser',pod:false,reload:false})
    const t=gun==='laser'?0:500/(strideOf(o.self,gun)*HZ)
    o.other.x=-o.other.vx*(t+1/HZ)
    o.target=relative(o.self,o.other)
    const frozen=structuredClone(o)
    assert.deepEqual(gunnery(o,level,pilot),{...pilot,fire:true,pod:false,reload:false})
    assert.deepEqual(o,frozen)
  }
  assert.equal(gunnery({visible:false,get other(){throw Error('hidden')}},'ace',pilot),pilot)
})
test('E8.4 · 星弦和双岚的横穿瞄点分离，过热时只在双岚提前点开火',()=>{
  const s=scene('laser',500,0,200),a=s.p[0]
  assert.deepEqual(order(s),{...pilot,fire:true,pod:false,reload:false})
  const direct=tactics(read(s),'ace',pilot)
  a.overheat=60
  const assist=tactics(read(s),'ace',pilot)
  assert.ok(assist.cursorX>direct.cursorX+.14)
  assert.equal(order(s).fire,false)
  s.p[1].x=-67
  const c=order(s)
  assert.ok(c.fire&&c.pod)
  shoot(s,c)
  assert.deepEqual(s.projectiles.map(p=>p.gun),['pod','pod'])
  a.podBurst=0
  a.podCd=34
  const pause=read(s)
  assert.ok(trackingPoint(pause,.17).right>aimPoint(pause,.17).right+.10)
  assert.equal(order(s).fire,false)
  a.overheat=24
  const mainFirst=read(s)
  assert.deepEqual(trackingPoint(mainFirst,.17),aimPoint(mainFirst,.17))
  a.podCd=0
  a.overheat=BRAIN
  const o=read(s)
  assert.deepEqual(trackingPoint(o,.17),aimPoint(o,.17))
  assert.equal(order(s).fire,false)
})
test('E8.4 · 双岚交汇时联动主炮，开火和联动沿用同一个真实扳机',()=>{
  for(const gun of ['classic','stream','heavy']){
    const s=scene(gun,430),a=s.p[0]
    a.podLinked=false
    const c=order(s)
    assert.ok(c.pod&&c.fire)
    shoot(s,c)
    assert.deepEqual(s.projectiles.map(p=>p.gun),['pod','pod',gun])
    assert.equal(a.ammo,guns[gun].clip-1)
    assert.equal(a.spareAmmo,guns.pod.clip-2)
  }
})
test('E8.4 · 雷鸣冷却或装填时双岚能独立补射，同一个指令周期内即将恢复的主炮仍占用扳机',()=>{
  for(const timer of ['cd','reload']){
    const s=scene('heavy',500,-86,255),a=s.p[0]
    a[timer]=BRAIN+1
    const c=order(s)
    assert.ok(c.fire&&c.pod)
    a[timer]=BRAIN
    assert.equal(order(s).fire,false)
    a[timer]=BRAIN+1
    shoot(s,c)
    assert.equal(a.ammo,guns.heavy.clip)
    assert.equal(a.podShots,2)
  }
})
test('E8.4 · 双岚要在本周期能起射才扣扳机，已打出的三对连射不依赖持续扣扳机',()=>{
  const s=scene('heavy'),a=s.p[0]
  a.reload=90
  a.podCd=BRAIN+1
  assert.equal(order(s).fire,false)
  a.podCd=BRAIN
  assert.ok(order(s).fire)
  a.podCd=0
  a.spareAmmo=0
  a.spareReload=BRAIN+1
  assert.equal(order(s).fire,false)
  a.spareReload=BRAIN
  assert.equal(order(s).fire,true)
  a.spareReload=0
  assert.equal(order(s).fire,false)
  a.spareAmmo=6
  shoot(s,order(s))
  assert.equal(a.podBurst,2)
  a.podCd=0
  const release=order(s)
  assert.equal(release.fire,false)
  shoot(s,release)
  assert.equal(a.podBurst,1)
  assert.equal(a.podShots,4)
})
test('E8.4 · 联动不会越过主炮热管理和射程，尾追时也要留足弹丸飞行距离',()=>{
  for(const gun of ['stream','laser']){
    const s=scene(gun,500,17),a=s.p[0]
    assert.ok(order(s).fire)
    a.heat=97
    assert.equal(order(s).fire,false)
    a.overheat=50
    assert.ok(order(s).pod)
    a.podCd=40
    assert.equal(order(s).fire,false)
  }
  const s=scene('stream',880)
  assert.equal(order(s).fire,false)
  s.p[0].overheat=40
  assert.ok(order(s).pod)
  s.p[1].vz=-175
  assert.equal(order(s).fire,false)
})
test('E8.4 · 雷鸣在远距低弹量时换弹，迎头快速逼近会错过交会时暂缓，星弦不换弹',()=>{
  const s=scene('heavy',2000)
  s.p[0].ammo=3
  assert.ok(order(s).reload)
  s.p[1].vz=240
  s.p[0].vz=-185
  assert.equal(order(s).reload,false)
  const beam=scene('laser',3000)
  beam.p[0].ammo=0
  assert.equal(order(beam).reload,false)
})
