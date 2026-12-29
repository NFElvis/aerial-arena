import test from 'node:test'
import assert from 'node:assert/strict'
import {ahead,clone,create,HZ,step as cup} from '../src/core.ts'
import {packed} from '../src/payload.ts'
import {muzzle} from '../src/gunMount.ts'
import {guns,laser} from '../src/e6/weapons.ts'
import {crossing} from '../src/terrain.ts'
import {weaponLedger,weaponTable} from '../src/weaponReport.ts'
import {analyseFlight} from '../src/debrief.ts'
import {e6Step as fly,e5Step} from '../tools/envelope/physical.mjs'

// The same bundled entry used by practice and unscored duels. Distances
// below set the target's centre on the bore at spawn. Range is measured
// from the moving muzzle to the FIRST surface, not between two centres.
function trial(distance=300,{y=1500,z=0,speed=180,free=false,pack='PPMMSSLB'}={}){
  const blue=packed({jet:'falcon',gun:'laser',missile:'standard'},pack)
  const s=fly.create(free,100,{physics:'realistic',blue,red:{...blue}})
  const [a,b]=s.p
  Object.assign(a,{x:0,y,z,yaw:0,speed});fly.trim(a)
  Object.assign(b,muzzle(a).addScaledVector(ahead(a),distance),{yaw:0,speed});fly.trim(b)
  return s
}
const neutral={lever:1,lowAssist:false}
const flyOne=(s,fire=true,pod=false)=>fly(s,[{...neutral,fire,pod},neutral])
const values=row=>[row.shots,row.hits,row.points]
const close=(actual,expected,epsilon=1e-7)=>assert.ok(Math.abs(actual-expected)<epsilon,actual+' ≠ '+expected)

test('E6 星弦 · 首帧照中即记接触，零点伤害也计时，松手停光且保留小数',()=>{
  const s=trial(),[a,b]=s.p,ammo=a.ammo
  flyOne(s)
  const [hit]=s.contacts
  assert.equal(s.projectiles.length,0)
  assert.equal(s.contacts.length,1)
  assert.deepEqual([hit.owner,hit.kind,hit.gun,hit.part,hit.power],[0,'bolt','laser','engine',0])
  assert.deepEqual([a.shots,a.hits,b.life],[1,1,100])
  assert.deepEqual(a.laserBeam,{x:hit.x,y:hit.y,z:hit.z,hit:true})
  const tip=muzzle(a)
  assert.deepEqual([hit.fromX,hit.fromY,hit.fromZ],tip.toArray())
  close(a.laserDose,laser.dps/HZ)
  for(let i=0;i<12;i++){
    flyOne(s,false)
    assert.equal(a.laserBeam,undefined)
    assert.equal(a.flash+s.contacts.length+s.projectiles.length,0)
    assert.equal(b.life,100)
  }
  assert.equal(a.heat,0)
  flyOne(s)
  assert.equal(b.life,99)
  assert.equal(s.strikes[0].tick,s.tick)
  assert.equal(s.strikes[0].loss,1)
  assert.equal(a.ammo,ammo)
  assert.equal(a.spareAmmo,guns.pod.clip)
})

test('E6 星弦 · 横穿目标只在当前机身经过射线时命中，照射时长与实伤分开',()=>{
  const s=trial(),[a,b]=s.p,stats=weaponLedger(s)
  Object.assign(b,{yaw:Math.PI/2,speed:270,x:b.x+20});fly.trim(b)
  const contactTicks=[]
  for(let i=0;i<16;i++){
    const prev=clone(s)
    flyOne(s);stats.record(s,prev)
    if(a.laserBeam.hit)contactTicks.push(s.tick)
    assert.equal(s.contacts.length,Number(a.laserBeam.hit))
    assert.equal(s.projectiles.length,0)
  }
  assert.deepEqual(contactTicks,[3,4,5,6])
  assert.deepEqual(values(stats.sides[0].byWeapon.laser),[16,4,2])
  assert.deepEqual(values(stats.sides[0].total),[0,0,2])
  assert.match(weaponTable(stats.sides,false),/星弦<\/th><td>0\.27 秒<\/td><td>0\.07 秒<\/td>/)
})

test('E6 星弦 · 同一射线先碰机体就停在机体，跨海桥桥面挡光，桥下和桥上畅通',()=>{
  const baseline={z:crossing.z+240,y:crossing.deck}
  const blocked=trial(600,baseline)
  for(let i=0;i<8;i++){
    flyOne(blocked)
    const [a,b]=blocked.p,[wall]=blocked.contacts
    assert.equal(a.laserBeam.hit,false)
    assert.equal(wall.surface,'building')
    assert.equal(wall.part,undefined)
    close(wall.z,crossing.z+crossing.half+6,.06)
    assert.deepEqual([a.hits,b.life],[0,100])
  }
  for(const [d,y] of [[100,crossing.deck],[600,crossing.deck-42],[600,crossing.deck+43]]){
    const s=trial(d,{...baseline,y})
    flyOne(s)
    assert.equal(s.p[0].laserBeam.hit,true)
    assert.equal(s.contacts[0].surface,'body')
    if(d===100)assert.ok(s.p[0].laserBeam.z>crossing.z+crossing.half+6)
  }
})

test('E6 星弦 · 近中远一秒实伤递减，1050 米切在机体前缘，射程外持续照射无伤',()=>{
  const range=guns.laser.range
  assert.equal(range,1050)
  for(const [distance,points] of [[300,40],[750,25],[1000,14],[range+7,14],[range+8,0]]){
    const s=trial(distance),[a,b]=s.p
    let actual=0
    for(let t=0;t<HZ;t++){
      flyOne(s)
      const length=muzzle(a).distanceTo(a.laserBeam)
      assert.equal(a.laserBeam.hit,points>0)
      assert.ok(length<=range+1e-7)
      if(distance===range+7)assert.ok(length>range-1)
      if(!points)close(length,range)
      actual+=s.contacts[0]?.power??0
    }
    assert.deepEqual([a.hits,100-b.life,actual],[points?HZ:0,points,points])
  }
})

test('E6 星弦 · 对向互射双方在同一帧结算，先遍历的座位不独占击毁',()=>{
  const s=trial(220,{speed:220}),[a,b]=s.p
  Object.assign(b,{x:muzzle(a).x,y:a.y,yaw:Math.PI});fly.trim(b)
  a.life=b.life=1
  const trigger={...neutral,fire:true,pod:false}
  fly(s,[trigger,trigger])
  assert.equal(s.winner,null)
  assert.deepEqual(s.p.map(p=>[p.life,p.hits]),[[1,1],[1,1]])
  fly(s,[trigger,trigger])
  assert.equal(s.winner,2)
  assert.deepEqual(s.p.map(p=>[p.life,p.hits]),[[0,2],[0,2]])
  assert.deepEqual(s.contacts.map(c=>[c.owner,c.power]).sort(),[[0,1],[1,1]])
  for(const side of [0,1]){
    assert.equal(s.strikes[side].tick,s.tick)
    assert.equal(s.strikes[side].fatal,true)
  }
})

test('E6 星弦 · 持续按扳机两轮热停间隔一致，不用弹仓也不能靠装填绕过热停',()=>{
  const s=trial(300,{free:true}),a=s.p[0],ammo=a.ammo
  const advance=()=>fly(s,[{...neutral,fire:true,pod:false,reload:true},neutral])
  for(let i=1;i<=laser.ticks;i++){
    advance()
    assert.ok(a.laserBeam)
    assert.equal(a.overheat,i===laser.ticks?laser.pause:0)
  }
  const hot=s.tick
  for(let i=1;i<laser.pause;i++){
    advance()
    assert.equal(a.overheat,laser.pause-i)
    assert.equal(a.laserBeam,undefined)
    assert.equal(a.shots,laser.ticks)
  }
  for(let i=1;i<=laser.ticks;i++){
    advance()
    assert.ok(a.laserBeam)
    if(i===1){
      assert.equal(s.tick-hot,laser.pause)
      close(a.heat,100/laser.ticks)
    }
    assert.equal(a.overheat,i===laser.ticks?laser.pause:0)
  }
  assert.deepEqual([a.shots,a.ammo,a.reload,a.cd],[laser.ticks*2,ammo,0,0])
})

test('E6 星弦 · 从带小数伤害和在途吊舱弹的快照分支，逐帧复飞不改原件',()=>{
  const s=trial()
  flyOne(s,true,true)
  const checkpoint=clone(s),saved=structuredClone(s)
  assert.ok(checkpoint.p[0].laserDose>0&&checkpoint.projectiles.length===2)
  const replay=structuredClone(checkpoint)
  for(let i=0;i<40;i++){
    const fire=i%8!==1
    flyOne(s,fire,true);flyOne(replay,fire,true)
    assert.deepEqual(replay,s)
  }
  const released=clone(checkpoint)
  flyOne(released,false)
  assert.equal(released.p[0].laserBeam,undefined)
  assert.deepEqual(checkpoint,saved)
})

test('E6 星弦 · 半秒照射与三对双岚的真实战报，段前在途和同帧溢伤分别计账',()=>{
  function game(life){
    const s=trial()
    s.p[1].life=life
    const frames=[clone(s)]
    while(s.winner===null&&s.tick<HZ){
      flyOne(s,true,true)
      frames.push(clone(s))
    }
    assert.equal(s.winner,0)
    return frames
  }
  const frames=game(32),full=analyseFlight(frames).weapons[0]
  assert.equal(frames.at(-1).tick,30)
  assert.deepEqual(values(full.byWeapon.laser),[30,30,20])
  assert.deepEqual(values(full.byWeapon.pod),[6,6,12])
  assert.deepEqual(values(full.total),[6,6,32])
  const suffix=analyseFlight(frames,8,0).weapons[0]
  assert.deepEqual(values(suffix.byWeapon.laser),[22,22,15])
  assert.deepEqual(values(suffix.prior),[0,6,12])
  assert.deepEqual(values(suffix.total),[0,0,15])
  const fatal=game(11),shared=analyseFlight(fatal).weapons[0]
  assert.equal(fatal.at(-1).contacts.length,3)
  assert.equal(shared.joint,3)
  assert.deepEqual(values(shared.byWeapon.laser),[14,14,8])
  assert.deepEqual(values(shared.byWeapon.pod),[6,2,0])
  assert.deepEqual(values(shared.total),[6,2,11])
})

test('E6 星弦 · 末枚结算后的复盘分开统计开束和命中时长、双岚发数',()=>{
  const s=trial(300,{pack:'PPM'}),frames=[clone(s)]
  while(s.winner===null&&s.tick<4*HZ){
    fly(s,[{...neutral,fire:s.tick>=55,missile:true,pod:true},neutral])
    frames.push(clone(s))
  }
  assert.equal(s.winner,0)
  const endOfRack=frames.findIndex(f=>!f.p[0].rockets&&!f.p[0].flight)
  const c=analyseFlight(frames,0,0).closing
  assert.equal(c.tick,endOfRack)
  const tail=frames.slice(endOfRack+1)
  const illuminated=tail.filter(f=>f.p[0].laserBeam)
  const shots=tail.flatMap(f=>f.projectiles.filter(p=>p.owner===0&&p.born===f.tick&&p.gun==='pod'))
  const hits=tail.flatMap(f=>f.contacts.filter(h=>h.owner===0&&h.part&&h.gun==='pod'))
  assert.ok(illuminated.length>0&&hits.length>0&&shots.length>0)
  assert.equal(c.illumination,illuminated.length)
  assert.equal(c.beamHits,illuminated.filter(f=>f.p[0].laserBeam.hit).length)
  assert.deepEqual([c.shots,c.hits],[shots.length,hits.length])
})

test('E6 星弦 · 首届原版和 E5 仍使用各自的脉冲弹与发数',()=>{
  for(const run of [cup,e5Step]){
    const blue=packed({jet:'falcon',gun:'laser',missile:'standard'},'--------')
    const s=(run.create??create)(true,100,{physics:'realistic',blue}),ammo=s.p[0].ammo
    const ledger=weaponLedger(s),before=clone(s)
    run(s,[{fire:true},{}]);ledger.record(s,before)
    assert.equal(s.p[0].laserBeam,undefined)
    assert.equal(s.p[0].ammo,ammo-1)
    assert.equal(s.projectiles[0].gun,'laser')
    assert.deepEqual(values(ledger.sides[0].total),[1,0,0])
    assert.doesNotMatch(weaponTable(ledger.sides,false),/秒/)
  }
})
