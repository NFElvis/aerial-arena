import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {fleet,jetIds,rollTicks} from '../src/fleet.ts'
import {readout,maxima} from '../src/ratings.ts'
import {configure,fromLink,arenaIds,gunIds,missileIds} from '../src/catalog.ts'
import {create,step,clone,setupOf,sense,HZ,skyDist,toDeg,angle,orientation,position} from '../src/core.ts'
import {compile} from '../src/brain.ts'
import {SkyCursor} from '../src/steering.ts'
import {coastTour} from '../src/tour.ts'
import {ground,obstacle} from '../src/terrain.ts'
import {anchors,socket} from '../src/stage.ts'
import {wingRow} from '../src/airframe.ts'
import {sectionAt,iconPaths} from '../src/planform.ts'

const mixed=configure({map:'city',blue:{jet:'wisp',gun:'burst'},red:{jet:'volt',missile:'horizon'}})
const trial=jet=>create(true,0,{blue:{jet}})
const play=(s,c,n=1)=>{for(let i=0;i<n;i++)step(s,[c,{}]);return s.p[0]}

test('旧配置和非法机型回退到隼影，直达链接可指定双方或默认同机',()=>{
  const link=q=>fromLink(new URLSearchParams(q))
  const legacy=configure({map:'fjord',blue:{gun:'stream'},red:{missile:'swift'}})
  assert.equal(legacy.blue.jet,'falcon')
  assert.equal(legacy.red.jet,'falcon')
  assert.equal(legacy.red.missile,'swift')
  assert.deepEqual(link('jet=__proto__&red_jet=constructor'),configure())
  assert.equal(link('jet=orca').red.jet,'orca')
  assert.equal(link('jet=raven&red_jet=bad').red.jet,'raven')
  assert.deepEqual(link('map=city&jet=wisp&gun=burst&red_jet=volt&red_missile=horizon'),mixed)
  assert.deepEqual(create(false,32),create(false,32,{blue:{jet:'falcon'},red:{jet:'falcon'}}))
})

test('五架战机均可使用全部地图与装备，1200 种单方配置往返不丢失',()=>{
  const combinations=new Set()
  for(const jet of jetIds)for(const map of arenaIds)for(const gun of gunIds)for(const missile of missileIds){
    const config={map,blue:{jet,gun,missile},red:mixed.red}
    const s=create(false,88,config)
    assert.deepEqual(setupOf(s),config)
    assert.equal(sense(s,0).loadout.jet,jet)
    assert.equal(sense(s,1).other.jet,jet)
    combinations.add(JSON.stringify(setupOf(s)))
  }
  assert.equal(combinations.size,jetIds.length*arenaIds.length*gunIds.length*missileIds.length)
})

test('机库数据对应实际飞行的极速、转向、专家滚转与加力时长',()=>{
  assert.deepEqual(readout('falcon').map(row=>row.value),[1159,64,163,4.5])
  for(const jet of jetIds){
    const [speed,yaw,roll,boost]=readout(jet).map(row=>row.value)
    const s=trial(jet)
    const a=play(s,{boost:true,thrust:1},3*HZ)
    assert.equal(Math.round(a.speed*3.6),speed)
    while(a.boost>0&&s.tick<8*HZ)play(s,{boost:true,thrust:1})
    assert.equal(a.boost,0)
    assert.ok(Math.abs(s.tick/HZ-boost)<.05+1/HZ)
    assert.equal(Math.round(-play(trial(jet),{right:1},HZ).yaw*toDeg),yaw)
    const spin=trial(jet),manual={manual:true,right:1}
    const before=play(spin,manual,3*HZ).bank
    assert.equal(Math.round(-angle(play(spin,manual).bank-before)*toDeg*HZ),roll)
    assert.equal(play(trial(jet),{roll:1}).rollTimer,rollTicks(jet)+25)
  }
  for(const [i,jet] of ['volt','wisp','raven','orca'].entries())assert.equal(readout(jet)[i].value,maxima[i])
  assert.ok(play(trial('orca'),{right:1},180).speed>play(trial('wisp'),{right:1},180).speed)
})

test('鼠标指向在五机的低中高三档初速下均稳定回到目标方向',()=>{
  for(const jet of jetIds)for(const speed of [100,185,285]){
    const s=trial(jet),a=s.p[0],d=new SkyCursor()
    a.speed=speed;d.active=true;d.yaw=-Math.PI/2;d.pitch=.25
    for(let i=0;i<360;i++){
      play(s,d.guide(a))
      if(i>=240)assert.ok(Math.hypot(a.yaw-d.yaw,a.pitch-d.pitch)*toDeg<.05,jet+' '+speed+' '+i)
    }
  }
})

test('5 × 6 条低空试飞完整抵达四个章节，连续 30 秒无触地或重生',()=>{
  for(const jet of jetIds)for(const map of arenaIds){
    const {frames,chapters}=coastTour({map,blue:{jet}})
    const tag=jet+' '+map
    assert.equal(frames.length,30*HZ+1)
    assert.equal(chapters.length,4)
    assert.ok(chapters.every((t,i)=>t>=0&&t<frames.length&&(!i||t>chapters[i-1])),tag)
    let prior=frames[0].p[0]
    for(const s of frames){
      const a=s.p[0]
      assert.equal(a.jet,jet)
      assert.ok(a.y-ground(a.x,a.z,map)>=5&&!obstacle(a.x,a.y,a.z,map)&&skyDist(a,prior)<7,tag+' '+s.tick)
      prior=a
    }
  }
})

test('翼形、追尾画面和回放的机翼装饰物使用同一组坐标',()=>{
  assert.equal(new Set(jetIds.map(id=>iconPaths(id).wing)).size,jetIds.length)
  for(const jet of jetIds){
    const a=Object.assign(trial(jet).p[0],{yaw:.79,pitch:-.26,bank:.55,spin:-1.2})
    const slots=anchors(jet),row=wingRow(jet),m=new Matrix4()
    assert.equal(slots.length,row.count)
    assert.ok(fleet[jet].tip>Math.max(...slots.map(p=>Math.abs(p.x))))
    for(const [i,r] of slots.entries()){
      const [,front,back,height]=sectionAt(jet,Math.abs(r.x))
      assert.ok(r.z>front&&r.z<back&&r.y<height,jet+' '+i)
      row.getMatrixAt(row.count-1-i,m)
      const world=new Vector3().setFromMatrixPosition(m).applyQuaternion(orientation(a)).add(position(a))
      assert.ok(world.distanceTo(socket(a,i))<.00001)
    }
    row.dispose()
  }
})

test('自编飞行员读到自身和对手的机型，改写观察副本不影响比赛',async()=>{
  const s=create(false,12,mixed),before=clone(s)
  const pilot=await compile(`function pilot(v){
    const dir=v.self.jet==='wisp'&&v.other.jet==='volt'?1:-1
    const same=v.loadout.jet===v.self.jet
    v.self.jet='raven';v.other.jet='orca';v.loadout.jet='falcon'
    return {right:dir,boost:same}
  }`)
  try{
    assert.deepEqual(pilot.tick(sense(s,0)),{right:1,boost:true})
    assert.deepEqual(pilot.tick(sense(s,1)),{right:-1,boost:true})
    assert.deepEqual(s,before)
  }finally{pilot.dispose()}
})

test('混合机型回放从同一帧接手后可复现，练习重生保留机型',()=>{
  const s=create(false,811,mixed)
  play(s,{right:.2,up:.3,boost:true},61)
  const fork=clone(s)
  const controls=[{roll:-1,thrust:.7},{manual:true,right:.85}]
  for(let i=0;i<94;i++){step(s,controls);step(fork,controls)}
  assert.deepEqual(fork,s)
  assert.deepEqual(setupOf(fork),mixed)
  assert.notEqual(fork.p[0],s.p[0])
  const free=create(true,811,mixed)
  free.p[0].y=-1
  assert.ok(play(free,{}).y>=420)
  assert.deepEqual(setupOf(free),mixed)
})
