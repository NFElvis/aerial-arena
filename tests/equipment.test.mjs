import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {create,step,clone,sense,position,HZ} from '../src/core.ts'
import {guns,missiles,capacity,CHARGE_TICKS,LINK_TICKS,HEAT_PAUSE,NOVA_SPLASH,TWIN_BONUS,fromLink} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {socket,podMount} from '../src/stage.ts'
import {outlet} from '../src/projectiles.ts'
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

test('蓄能在发射时记录，后续充能不会修改路上的弹体',()=>{
  const s=game('standard','heavy',600),[a,b]=s.p
  run(s,guns.heavy.beat+1,{fire:true})
  assert.deepEqual(s.projectiles.map(p=>p.power),[guns.heavy.damage,guns.heavy.base])
  assert.equal(a.charge,0)
  run(s,CHARGE_TICKS)
  assert.equal(b.life,100-guns.heavy.damage-guns.heavy.base)
  assert.equal(a.charge,CHARGE_TICKS)
  run(s,1,{fire:true})
  run(s,48)
  assert.equal(b.life,100-2*guns.heavy.damage-guns.heavy.base)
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
    const s=game('twin','pod',950,jet),[a]=s.p
    a.bank=.34;a.lock=missiles.twin.lock-1
    const pods=gunPods(jet)
    assert.equal(sense(s,0).loadout.capacity,6)
    assert.equal(a.rockets,capacity(a.gun))
    assert.equal(pods.children.length,2)
    assert.ok(pods.children[0].position.equals(podMount(jet,-1)))
    assert.ok(pods.children[1].position.equals(podMount(jet,-2)))
    const prev=clone(s)
    step(s,[{fire:true,missile:true},{}])
    assert.equal(a.rockets,4)
    assert.equal(a.shots,2)
    assert.deepEqual(s.projectiles.map(p=>p.lane),[-1,-2,2,3])
    assert.equal(new Set(s.projectiles.map(p=>p.id)).size,4)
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

test('吊舱影响滚转和速度，彗星随剩余挂载减轻阻力',()=>{
  const fly=(gun,m,count)=>{
    const s=game(m,gun)
    s.p[0].rockets=count
    return run(s,35,{bankKey:1,lever:1}).p[0]
  }
  const normal=fly('classic','standard',8),pod=fly('pod','standard',6)
  assert.ok(Math.abs(pod.bank)<Math.abs(normal.bank))
  assert.ok(pod.speed<normal.speed)
  assert.ok(fly('classic','comet',8).speed<fly('classic','comet',3).speed)
  assert.equal(fly('classic','comet',0).speed,normal.speed)
})

test('天衡的宽限可以恢复，失联后本枚不再追逐，回放接管继承状态',()=>{
  const s=active('relay',3200),[a,b]=s.p
  assert.ok(sense(s,0).linked)
  assert.equal(LINK_TICKS,HZ/2)
  b.x=2100;run(s,LINK_TICKS-1)
  assert.equal(a.channel,1)
  b.x=0;run(s,1)
  assert.equal(a.channel,LINK_TICKS)
  b.x=2300;run(s,LINK_TICKS)
  assert.equal(a.channel,0)
  assert.equal(sense(s,0).linked,false)
  assert.ok(a.flight>0)
  b.x=0
  const part=clone(s)
  const direction=f=>f.projectiles.map(p=>[p.dx,p.dy,p.dz])
  const before=direction(s)
  run(s,15);run(part,15)
  assert.deepEqual(s,part)
  assert.deepEqual(before,direction(s))
  assert.equal(a.channel,0)
})

test('天衡不响应诱饵，普通挂载仍响应，双方机器人读到同一剩余时间',()=>{
  for(const id of ['relay','standard']){
    const s=active(id,2050)
    run(s,35)
    const unchanged=clone(s)
    run(s,7,{},{flare:true});run(unchanged,7)
    assert.equal(s.p[1].flares,1)
    assert.equal(sense(s,0).self.channel,sense(s,1).other.channel)
    if(id==='relay')assert.deepEqual(s.projectiles,unchanged.projectiles)
    else assert.ok(s.projectiles[0].lured)
  }
})

test('长空在独立的距离区间内可选，最大距离仍小于开局距离',()=>{
  for(const [d,expect] of [[1150,false],[1500,true],[3900,true],[4800,true],[4801,false]]){
    const s=game('horizon','classic',d)
    run(s,90)
    assert.equal(sense(s,0).locked,expect)
    assert.equal(sense(s,0).loadout.minRange,1500)
    assert.equal(sense(s,0).loadout.maxRange,4800)
  }
  assert.equal(sense(run(game('standard','classic',3900),90),0).locked,false)
  const start=create(false,1237,{blue:{missile:'horizon'}})
  run(start,60)
  assert.equal(start.p[0].lock,0)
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

test('震星区分接触、擦身和落空，擦身只算一次，场景遮挡有效',()=>{
  for(const [offset,damage] of [[0,44],[12,NOVA_SPLASH],[25,0]]){
    const s=active('nova'),[a,b]=s.p
    Object.assign(s.projectiles[0],{x:b.x+offset,y:b.y,z:b.z+1,pace:18,remaining:1})
    step(s,[{},{}])
    assert.equal(100-b.life,damage)
    assert.equal(!!s.contacts[0]?.splash,offset===12)
    run(s,20)
    assert.equal(a.rocketHits,damage?1:0)
    assert.equal(100-b.life,damage)
  }
  const s=active('nova'),b=s.p[1]
  Object.assign(b,{x:0,y:crossing.deck+8,z:crossing.z})
  Object.assign(s.projectiles[0],{x:0,y:crossing.deck-6,z:crossing.z+2,pace:10,remaining:1})
  step(s,[{},{}])
  assert.equal(b.life,100)
  assert.equal(s.p[0].rocketHits,0)
})

test('双星双中才缩短冷却，脉冲的加力封锁限时解除',()=>{
  const s=active('twin',740),half=clone(s)
  half.projectiles[0].remaining=1
  run(s,90);run(half,90)
  assert.equal(s.p[0].rocketHits,2)
  assert.equal(half.p[0].rocketHits,1)
  assert.equal(half.p[0].recycle-s.p[0].recycle,TWIN_BONUS)
  const pulse=active('pulse',740),b=pulse.p[1]
  for(let i=0;i<120&&!b.drain;i++)step(pulse,[{},{}])
  assert.equal(b.drain,72)
  run(pulse,72,{},{boost:true})
  assert.equal(b.drain,0)
  assert.equal(b.boosting,false)
  run(pulse,1,{},{boost:true})
  assert.ok(b.boosting)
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

test('固定分享的续引、近炸、过热片段不随重新播放改变',()=>{
  for(const [spec,seed,tick] of [['jet=orca&gun=pod&missile=relay',1237,590],['jet=falcon&gun=stream&missile=nova',4,1263]]){
    const cfg=fromLink(new URLSearchParams(spec+'&red_jet=falcon&red_gun=classic&red_missile=swift'))
    const frame=exhibition(seed,cfg)[tick]
    const a=frame.p[0]
    assert.ok(position(a).length()>0)
    if(tick===590){
      assert.equal(a.channel,LINK_TICKS)
      assert.equal(a.rockets,5)
    }else{
      assert.ok(a.overheat>0)
      assert.ok(a.splashAge<.1)
    }
    assert.deepEqual(frame,exhibition(seed,cfg)[tick])
  }
})
