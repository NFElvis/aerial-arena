import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {create,step,clone,sense,position,HZ} from '../src/core.ts'
import {guns,gunIds,archivedGunIds,INCLUDE_ARCHIVED_GUNS,missiles,missileIds,archivedMissileIds,INCLUDE_ARCHIVED_MISSILES,capacity,CHARGE_TICKS,HEAT_PAUSE,NOVA_SPLASH,TWIN_BONUS,configure,fromLink} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {socket,podMount} from '../src/stage.ts'
import {outlet,travel} from '../src/projectiles.ts'
import {gunPods} from '../src/airframe.ts'
import {interpolate} from '../src/interpolate.ts'
import {leadCue} from '../src/lead.ts'
import {engineBed,motorMix} from '../src/engineAudio.ts'
import {loft,wingSkin} from '../src/sculpt.ts'
import {wings} from '../src/planform.ts'
import {exhibition} from '../src/exhibition.ts'
import {crossing} from '../src/terrain.ts'

function game(missile='standard',gun='classic',range=740,jet='falcon'){
  const s=create(false,17,{blue:{jet,gun,missile}})
  // Directly mount archived gun when requested so archived mechanics stay regression-tested.
  if(s.p[0].gun!==gun){
    s.p[0].gun=gun
    s.p[0].ammo=guns[gun].clip
    s.p[0].rockets=capacity(gun)
  }
  Object.assign(s.p[0],{x:0,y:1620,z:2500,yaw:0})
  Object.assign(s.p[1],{x:0,y:1620,z:2500-range,yaw:0})
  return s
}
function run(s,count,left={},right={}){
  for(let i=0;i<count;i++)step(s,[left,right])
  return s
}
function active(id,d=1350){
  const s=game(id,'classic',d)
  run(s,missiles[id].lock)
  step(s,[{missile:true},{}])
  assert.ok(s.p[0].flight)
  return s
}

test('流光过热期间停火，冷却完成后恢复，主动停火能降温',()=>{
  const s=game('standard','stream'),a=s.p[0]
  run(s,24,{fire:true})
  const before=a.heat
  assert.ok(before>30)
  run(s,14)
  assert.ok(a.heat<before)
  for(let i=0;i<110&&!a.overheat;i++)step(s,[{fire:true},{}])
  assert.equal(a.heat,100)
  assert.equal(a.overheat,HEAT_PAUSE)
  const count=a.shots
  run(s,HEAT_PAUSE-1,{fire:true})
  assert.equal(a.shots,count)
  run(s,1,{fire:true})
  assert.equal(a.shots,count+1)
  assert.ok(a.heat<6)
})

test('大口径机炮备弹少、单发高伤、射程远但弹速慢，连发不扣减单发威力',()=>{
  const s=game('standard','heavy'),[a,b]=s.p
  assert.ok(guns.heavy.clip<guns.classic.clip&&guns.heavy.beat>guns.classic.beat)
  assert.ok(guns.heavy.range>guns.classic.range&&travel.heavy<travel.classic)
  run(s,guns.heavy.beat+1,{fire:true})
  assert.deepEqual(s.projectiles.map(p=>p.power),[guns.heavy.damage,guns.heavy.damage])
  run(s,60)
  assert.equal(b.life,100-2*guns.heavy.damage)
})

test('流光远距散射完全确定、激光极高弹速低单发伤害，零随机可复现',()=>{
  const runStream=()=>{
    const s=game('standard','stream',1000)
    run(s,20,{fire:true})
    return s.projectiles.map(p=>[p.dx,p.dy,p.dz])
  }
  const first=runStream()
  assert.deepEqual(first,runStream())
  assert.ok(new Set(first.map(d=>d[0].toFixed(6))).size>3,'流光应产生确定性散射')
  const ls=game('standard','laser',1000)
  assert.ok(travel.laser>travel.classic*3&&guns.laser.damage<guns.classic.damage)
  step(ls,[{fire:true},{}])
  run(ls,10)
  assert.equal(ls.p[0].hits,1)
  assert.equal(ls.p[1].life,100-guns.laser.damage)
})

test('棱镜连中三次回能，任一枚落空都会中断连击',()=>{
  const s=game('standard','burst')
  s.p[0].boost=10
  run(s,1,{fire:true});run(s,6)
  const miss=clone(s)
  miss.projectiles[1].y+=22
  run(s,54);run(miss,54)
  assert.equal(s.p[0].hits,3)
  assert.equal(miss.p[0].hits,2)
  assert.equal(s.p[0].chain,0)
  assert.equal(miss.p[0].chain,1)
  assert.ok(Math.abs((s.p[0].boost-miss.p[0].boost)-12)<1e-8)
})

test('五架机的双岚占外侧两站，双弹道与画面、插帧、余量一致',()=>{
  for(const jet of jetIds){
    const s=game('standard','pod',950,jet),[a]=s.p
    a.bank=.34;a.lock=missiles.standard.lock-1
    const pods=gunPods(jet)
    assert.equal(sense(s,0).loadout.capacity,6)
    assert.equal(a.rockets,capacity(a.gun))
    assert.equal(pods.children.length,2)
    assert.ok(pods.children[0].position.equals(podMount(jet,-1)))
    assert.ok(pods.children[1].position.equals(podMount(jet,-2)))
    const prev=clone(s)
    step(s,[{fire:true,missile:true},{}])
    assert.equal(a.rockets,5)
    assert.equal(a.shots,2)
    assert.deepEqual(s.projectiles.map(p=>p.lane),[-1,-2,2])
    assert.equal(new Set(s.projectiles.map(p=>p.id)).size,3)
    for(const f of [s,interpolate(prev,s,.29)]){
      for(const p of f.projectiles){
        const port=p.lane<0?outlet(f.p[0],p.lane):socket(f.p[0],p.lane)
        assert.ok(new Vector3().copy(p).distanceTo(port)<1e-6)
      }
    }
  }
})

test('双岚有两枚分离的提示点，中心空隙不会凭空补命中',()=>{
  const s=game('standard','pod'),[a,b]=s.p
  const view={width:1000,height:600,glance:false,project:p=>({x:500+p.x,y:300-p.y+a.y,back:false})}
  const cue=leadCue(a,b,view,0,false)
  assert.equal(cue.pair.length,2)
  assert.ok(cue.pair[0].x>cue.mark.x&&cue.pair[1].x<cue.mark.x)
  run(s,1,{fire:true});run(s,50)
  assert.equal(a.hits,0)
  assert.equal(b.life,100)
  for(const lane of [-1,-2]){
    const f=game('standard','pod')
    f.p[1].x=outlet(f.p[0],lane).x
    run(f,1,{fire:true});run(f,50)
    assert.equal(f.p[0].hits,1)
  }
})

test('吊舱影响滚转和速度，彗星归档逻辑直接挂装时仍随剩余挂载减轻阻力',()=>{
  const fly=(gun,m,count)=>{
    const s=game('standard',gun)
    s.p[0].missile=m
    s.p[0].rockets=count
    return run(s,35,{bankKey:1,lever:1}).p[0]
  }
  const normal=fly('classic','standard',8),pod=fly('pod','standard',6)
  assert.ok(Math.abs(pod.bank)<Math.abs(normal.bank))
  assert.ok(pod.speed<normal.speed)
  assert.ok(fly('classic','comet',8).speed<fly('classic','comet',3).speed)
  assert.equal(fly('classic','comet',0).speed,normal.speed)
})

test('旧存档和旧链接中的天衡确定映射为青隼，诱饵需配合机动才能打断追逐',()=>{
  assert.equal(configure({blue:{missile:'relay'}}).blue.missile,'standard')
  assert.equal(configure({blue:{missile:'swift'},red:{missile:'relay'}}).red.missile,'standard')
  const linked=fromLink(new URLSearchParams('jet=orca&gun=pod&missile=relay&red_jet=falcon&red_gun=classic&red_missile=swift'))
  assert.equal(linked.blue.missile,'standard')
  assert.equal(linked.red.missile,'swift')
  const straight=active('standard',1400)
  run(straight,30)
  run(straight,10,{},{flare:true})
  assert.equal(straight.p[1].flares,1)
  assert.equal(straight.projectiles[0].lured,false)
  run(straight,110)
  assert.equal(straight.p[0].rocketHits,1)

  const turning=active('standard',1400)
  run(turning,20,{},{right:1})
  run(turning,10,{},{right:1,flare:true})
  assert.equal(turning.p[1].flares,1)
  assert.equal(turning.projectiles[0].lured,true)
  run(turning,120,{},{right:1})
  assert.equal(turning.p[0].rocketHits,0)
})

test('导弹初速继承载机前向速度并全程叠加自身加速，高速发射射程更远且完全确定',()=>{
  const travel=(speed,physics)=>{
    // Fly above the coast cloud layer (0.25.0 clouds block a lock inside thick cloud).
    const s=create(false,17,{physics,blue:{missile:'standard'}})
    Object.assign(s.p[0],{x:0,y:3000,z:2500,yaw:0,speed,vx:0,vy:0,vz:-speed,lock:missiles.standard.lock-1})
    Object.assign(s.p[1],{x:0,y:3000,z:-400,yaw:0,speed:300,vx:0,vy:0,vz:-300})
    step(s,[{missile:true},{}])
    s.p[1].z=-4000
    const startZ=s.projectiles[0].z
    const launchPace=s.projectiles[0].pace
    let lastZ=startZ
    while(s.projectiles.length){
      lastZ=s.projectiles[0].z
      step(s,[{},{}])
    }
    assert.equal(s.p[0].rocketHits,0)
    return {launchPace,distance:startZ-lastZ}
  }
  for(const physics of ['realistic',undefined]){
    const slow=travel(130,physics),mid=travel(185,physics),fast=travel(320,physics)
    assert.ok(slow.launchPace<mid.launchPace&&mid.launchPace<fast.launchPace)
    assert.ok(slow.distance+100<mid.distance&&mid.distance+250<fast.distance)
    assert.deepEqual(fast,travel(320,physics))
  }
})

test('长空在独立的距离区间内可选，最大距离仍小于开局距离，远距掉头加速拉开可逃脱',()=>{
  for(const [d,expect] of [[900,false],[1000,true],[3900,true],[4800,true],[4801,false]]){
    const s=game('horizon','classic',d)
    run(s,90)
    assert.equal(sense(s,0).locked,expect)
    assert.equal(sense(s,0).loadout.minRange,1000)
    assert.equal(sense(s,0).loadout.maxRange,4800)
  }
  assert.equal(sense(run(game('standard','classic',3900),90),0).locked,false)
  const start=create(false,1237,{blue:{missile:'horizon'}})
  run(start,60)
  assert.equal(start.p[0].lock,0)
  // Realistic BVR escape: target turns cold and extends with boost at 3.8 km
  const bvr=create(false,41,{physics:'realistic',blue:{missile:'horizon'}})
  Object.assign(bvr.p[0],{x:0,y:1800,z:2000,yaw:0,speed:200,vx:0,vy:0,vz:-200,lock:missiles.horizon.lock-1})
  Object.assign(bvr.p[1],{x:0,y:1800,z:-1800,yaw:Math.PI,speed:200,vx:0,vy:0,vz:200})
  step(bvr,[{missile:true},{}])
  for(let i=0;i<missiles.horizon.flight+5&&bvr.projectiles.length;i++){
    const yawErr=Math.atan2(Math.sin(-bvr.p[1].yaw),Math.cos(-bvr.p[1].yaw))
    step(bvr,[{},{right:Math.abs(yawErr)>.15?1:0,thrust:1,boost:Math.abs(yawErr)<.8}])
  }
  assert.equal(bvr.p[0].rocketHits,0)
})

test('雨燕的捕获区域更宽，短时跟随和普通挂载的结果可不同，仍会落空',()=>{
  for(const id of ['swift','standard']){
    const s=game(id,'classic',1000)
    s.p[1].x=489
    assert.equal(sense(run(s,60),0).locked,id==='swift')
    const turn=active(id,1350)
    run(turn,155,{},{right:1})
    assert.equal(turn.p[0].rocketHits,id==='swift'?1:0)
  }
  assert.equal(run(active('swift',1700),155,{},{right:1}).p[0].rocketHits,0)
})

test('四种启用机炮各具机制，归档机炮保留在开关后且旧链接确定映射为猎隼',()=>{
  assert.equal(INCLUDE_ARCHIVED_GUNS,false)
  assert.deepEqual(gunIds,['classic','stream','heavy','laser'])
  for(const id of gunIds)assert.equal(capacity(id),8)
  for(const id of archivedGunIds){
    assert.ok(guns[id].clip>0&&guns[id].damage>0)
    assert.equal(configure({blue:{gun:id}}).blue.gun,'classic')
    assert.equal(fromLink(new URLSearchParams('gun='+id+'&red_gun='+id)).red.gun,'classic')
  }
})

test('主力三弹均满足两发重创、三发击落，一发与两发不秒杀满血目标',()=>{
  for(const id of missileIds){
    const d=missiles[id].damage
    assert.ok(100-d>0,id+' 一发不得击落')
    assert.ok(100-2*d>0,id+' 两发不得击落')
    assert.ok(100-2*d<=40,id+' 两发须重创')
    if(id==='standard'||id==='horizon')assert.ok(100-2*d>=8&&100-2*d<=20,id+' 两发须剩血皮')
    assert.ok(100-3*d<=0,id+' 三发须击落')
  }
})

test('归档弹种配置完整保留在开关后，关闭时默认列表仅暴露 3 种主力弹',()=>{
  assert.equal(INCLUDE_ARCHIVED_MISSILES,false)
  assert.deepEqual(missileIds,['standard','swift','horizon'])
  for(const id of archivedMissileIds){
    assert.ok(missiles[id].damage>0)
    assert.equal(configure({blue:{missile:id}}).blue.missile,'standard')
  }
  // Archived mechanics remain intact when directly assigned on state (ready for one-line restore)
  const s=game('standard','classic',1350),[a,b]=s.p
  a.missile='nova';a.lock=missiles.nova.lock-1
  step(s,[{missile:true},{}])
  Object.assign(s.projectiles[0],{x:b.x+12,y:b.y,z:b.z+1,pace:18,remaining:1})
  step(s,[{},{}])
  assert.equal(100-b.life,NOVA_SPLASH)
  assert.equal(!!s.contacts[0]?.splash,true)

  const twin=game('standard','classic',740)
  twin.p[0].missile='twin';twin.p[0].lock=missiles.twin.lock-1
  step(twin,[{missile:true},{}])
  const half=clone(twin)
  half.projectiles[0].remaining=1
  run(twin,90);run(half,90)
  assert.equal(twin.p[0].rocketHits,2)
  assert.equal(half.p[0].rocketHits,1)
  assert.equal(half.p[0].recycle-twin.p[0].recycle,TWIN_BONUS)

  const pulse=game('standard','classic',740),pb=pulse.p[1]
  pulse.p[0].missile='pulse';pulse.p[0].lock=missiles.pulse.lock-1
  step(pulse,[{missile:true},{}])
  for(let i=0;i<120&&!pb.drain;i++)step(pulse,[{},{}])
  assert.equal(pb.drain,72)
  run(pulse,72,{},{boost:true})
  assert.equal(pb.drain,0)
  assert.equal(pb.boosting,false)
  run(pulse,1,{},{boost:true})
  assert.ok(pb.boosting)
})

test('曲面不超出相邻断面，五架战机左右主翼镜像且厚度向翼尖收薄',()=>{
  const rows=loft([[0,.2,.5],[2,1,.8],[5,.8,.1]])
  assert.ok(rows.length>7)
  assert.ok(rows.every((p,i)=>p[1]<=1&&p[1]>=.2&&(!i||p[0]>rows[i-1][0])))
  for(const jet of jetIds){
    const pair=[-1,1].map(side=>{
      const sheets=[]
      wingSkin(jet,side,{surface(){},flap(){},add:g=>sheets.push(g.attributes.position)})
      return sheets
    })
    const [top,base]=pair[1]
    const tip=wings[jet].at(-1)[0]
    let thick=0,thin=0
    for(let i=0;i<top.count;i++){
      assert.equal(top.getX(i),-pair[0][0].getX(i))
      const dy=top.getY(i)-base.getY(i)
      assert.ok(dy>0)
      if(Math.abs(top.getX(i)-tip)<.001)thin=Math.max(thin,dy)
      thick=Math.max(thick,dy)
    }
    assert.ok(thick>thin*3&&thin>.01)
  }
})

test('发动机双声道不完全相同，无削波，座舱外部声压低，高速风噪抬升',()=>{
  const l=engineBed(32000,0),r=engineBed(32000,1)
  assert.equal(l.length,32000*4.75)
  assert.ok(l.some((x,i)=>Math.abs(x-r[i])>.15))
  for(const data of [l,r]){
    assert.ok(data.every(x=>Math.abs(x)<1))
    assert.ok(Math.abs(data[0]-data.at(-1))<.3)
  }
  const a=game().p[0]
  const inside=motorMix(a,true),outside=motorMix(a,false)
  for(const name of ['lowpass','wind','roar','turbine','turbineCutoff'])assert.ok(inside[name]<outside[name])
  const fast=motorMix({...a,speed:340,surge:1,throttle:1},false)
  for(const name of ['rate','wind','rush','roar','spool'])assert.ok(fast[name]>outside[name])
})

test('固定分享的旧链接映射片段不随重新播放改变',()=>{
  for(const [spec,tick,expectGun] of [['jet=orca&gun=pod&missile=relay',590,'classic'],['jet=falcon&gun=stream&missile=nova',1081,'stream']]){
    const cfg=fromLink(new URLSearchParams(spec+'&red_jet=falcon&red_gun=classic&red_missile=swift'))
    const frames=exhibition(1237,cfg)
    const frame=frames[Math.min(tick,frames.length-1)]
    const a=frame.p[0]
    assert.ok(position(a).length()>0)
    assert.equal(a.gun,expectGun)
    assert.equal(a.missile,'standard')
    assert.deepEqual(frame,exhibition(1237,cfg)[Math.min(tick,frames.length-1)])
  }
})
