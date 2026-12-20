import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {HZ,create,sense,step,clone,position,ahead} from '../src/core.ts'
import {matchSetup,guns,HEAT_PAUSE,LASER_PAUSE} from '../src/catalog.ts'
import {primaryIds,pointsByCard,grazePoints} from '../src/payload.ts'
import {jetIds} from '../src/fleet.ts'
import {beginGroup,canBegin,readyIn} from '../src/armament.ts'
import {outlet,podZero,capturePose,advancePieces,spawnPiece} from '../src/projectiles.ts'
import {leadCue} from '../src/lead.ts'
import {shotGroup} from '../src/weaponMix.ts'

const game=(gun='classic',pack='--------',jet='falcon')=>
  create(false,11,matchSetup(new URLSearchParams({gun,pack,jet})))
function run(s,n,act={}){
  for(let i=0;i<n;i++)step(s,[act,{}])
  return s.p[0]
}

test('五机四主炮联动同帧三条弹道和一枚挂载，编号、弹仓和预装状态互不混用',()=>{
  for(const jet of jetIds)for(const gun of primaryIds){
    const s=game(gun,'PPMM',jet),a=s.p[0]
    assert.equal(sense(s,0).loadout.podLinked,true)
    run(s,1,{fire:true})
    beginGroup(s,0)
    assert.equal(new Set(s.projectiles.map(p=>p.id)).size,4)
    assert.equal(a.gun,gun)
    assert.equal(a.ammo,guns[gun].clip-1)
    assert.equal(a.spareAmmo,guns.pod.clip-2)
    assert.equal(a.shots,3)
    const center=position(a).addScaledVector(ahead(a),podZero)
    const pair=s.projectiles.filter(p=>p.gun==='pod')
    assert.deepEqual(pair.map(p=>p.lane),[-1,-2])
    for(const p of pair){
      const start=position(p)
      assert.ok(start.distanceTo(outlet(a,p.lane,'pod'))<1e-8)
      assert.ok(start.addScaledVector(new Vector3(p.dx,p.dy,p.dz),start.distanceTo(center)).distanceTo(center)<1e-8)
    }
    const copy=clone(s)
    run(s,50,{fire:true,pod:false})
    run(copy,50,{fire:true,pod:false})
    assert.equal(a.podShots,6)
    assert.deepEqual(s,copy)
  }
})

test('双岚单独装填不会锁住主炮，主炮过热也不会替双岚播放转膛音',()=>{
  const s=game('stream','PP'),a=s.p[0]
  a.spareAmmo=2
  run(s,1,{fire:true})
  assert.equal(a.spareReload,guns.pod.reload)
  run(s,5,{fire:true})
  assert.equal(a.podShots,2)
  assert.ok(a.shots>3)
  run(s,guns.pod.reload-5)
  assert.equal(a.spareAmmo,guns.pod.clip)
  a.overheat=55
  const before=clone(s)
  run(s,1,{fire:true})
  assert.deepEqual(shotGroup(s,0,before.tick,before.p[0].shots,false,undefined,before.p[0].podShots)
    .map(c=>c.kind),['pod','pod'])
})

test('流光的散布立足于主弹序号，与吊舱开关、座位和跳帧无关，猎隼持续直射',()=>{
  const s=game('stream','PP'),d=clone(s),shots=[]
  for(let t=0;t<HZ;t++){
    step(s,[{fire:true},{fire:true,pod:false}])
    step(d,[{fire:true,pod:false},{}])
    const vectors=(f,i)=>f.projectiles.filter(p=>p.born===f.tick&&p.owner===i&&p.gun==='stream')
      .map(p=>new Vector3(p.dx,p.dy,p.dz).angleTo(ahead(f.p[i])))
    const angles=vectors(s,0)
    assert.deepEqual(angles,vectors(d,0))
    const right=vectors(s,1)
    assert.equal(angles.length,right.length)
    if(angles.length){
      assert.ok(Math.abs(right[0]-angles[0])<1e-7)
      shots.push(angles[0])
    }
  }
  assert.ok(shots.length>=24&&Math.max(...shots)>.003)
  const classic=game()
  run(classic,30,{fire:true})
  const a=classic.p[0]
  assert.equal(a.shots,8)
  run(classic,1,{reload:true})
  assert.equal(a.reload,72)
  run(classic,72)
  assert.equal(a.ammo,guns.classic.clip)
})

test('星弦按实际接触距离结算，近处能叠聚焦，外圈不能携带聚焦，极限以外无伤',()=>{
  for(const distance of [450,guns.laser.focusRange-5,guns.laser.focusRange+30,guns.laser.range+30]){
    const s=game('laser'),[a,b]=s.p
    Object.assign(a,{x:0,y:2000,z:500,pitch:0,yaw:0,focusHits:6})
    Object.assign(b,{x:-1.13,y:2000,z:a.z-distance,pitch:0,yaw:0})
    spawnPiece(s,0,-1)
    let power=0
    while(s.projectiles.length){
      s.tick++
      power+=advancePieces(s,s.p.map(capturePose))[1].gun
    }
    const near=distance<guns.laser.focusRange
    assert.equal(power,near?3:distance>guns.laser.range?0:1)
    assert.equal(a.focusHits,near?6:0)
  }
})
test('过热强制冷却不可被换弹或开关联动绕开，雷鸣提前点按不消耗弹药也不重置计时',()=>{
  for(const [id,pause] of [['laser',LASER_PAUSE],['stream',HEAT_PAUSE]]){
    const s=game(id,'PP'),a=s.p[0]
    while(!a.overheat&&s.tick<120)run(s,1,{fire:true,pod:false})
    assert.equal(a.overheat,pause)
    const count=a.shots
    run(s,pause-1,{fire:true,pod:true})
    assert.ok(a.podShots>0)
    assert.equal(a.shots-a.podShots,count)
    run(s,1,{fire:true,pod:false})
    assert.equal(a.shots-a.podShots,count+1)
  }
  const h=game('heavy')
  run(h,1,{fire:true})
  run(h,guns.heavy.beat-2)
  run(h,1,{fire:true})
  assert.equal(h.p[0].shots,1)
  assert.equal(h.p[0].cd,1)
  assert.equal(h.p[0].ammo,guns.heavy.clip-1)
  run(h,1,{fire:true})
  assert.equal(h.p[0].shots,2)
  assert.equal(h.projectiles.at(-1).power,guns.heavy.damage)
})
test('长时间追丢后雨燕仍留下一段响应时间，未命中才可补射，碎云的近炸不足以取代正中',()=>{
  const s=game('classic','SSS'),a=s.p[0]
  beginGroup(s,0)
  const duration=a.flight
  while(a.flight&&s.tick<duration)run(s,1)
  assert.equal(a.flight,0)
  assert.equal(a.followUp,true)
  assert.equal(readyIn(a),36)
  run(s,35)
  assert.equal(canBegin(a),false)
  run(s,1)
  assert.ok(canBegin(a))
  assert.ok(grazePoints<pointsByCard.nova&&pointsByCard.nova<pointsByCard.standard)
})
test('预瞄同时显示主炮与双岚，主炮射程以外只留翼炮瞄点，关闭后没有残留',()=>{
  const s=game('stream','PP'),[a,b]=s.p
  Object.assign(a,{x:0,y:2200,z:0,yaw:0,pitch:0})
  Object.assign(b,{x:0,y:2200,z:-520,vx:0,vy:0,vz:0})
  const view={glance:false,width:1280,height:720,project:p=>({x:640+p.x,y:360+p.y-a.y,back:false})}
  const cue=()=>leadCue(a,b,view,0,false)
  assert.equal(cue().pair.length,2)
  assert.equal(cue().podOnly,false)
  b.z=-880
  assert.equal(cue().podOnly,true)
  a.podLinked=false
  assert.equal(cue(),undefined)
})
