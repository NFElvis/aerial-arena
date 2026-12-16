import {test} from 'node:test'
import assert from 'node:assert/strict'
import {comparison,examples} from '../src/compare.ts'
import {chase} from '../src/chase.ts'
import {PerspectiveCamera,Vector3} from 'three'
import {clone,create,step,skyDist,HZ,sense,MAX_DECOYS,MAX_ROCKETS,FLIGHT_TICKS,LOCK_TICKS,inZone,orientation,angle,position} from '../src/core.ts'
import {missiles} from '../src/catalog.ts'
import {racks,socket} from '../src/stage.ts'
import {SkyCursor} from '../src/steering.ts'
import {EASE_LIMIT} from '../src/flight.ts'
import {interpolate} from '../src/interpolate.ts'

function piecePoint(s){
  return new Vector3().copy(s.projectiles.find(p=>p.kind==='chaser'))
}
function dueling(){
  const s=create()
  Object.assign(s.p[0],{x:0,y:1350,z:1200,yaw:0})
  Object.assign(s.p[1],{x:0,y:1350,z:-1200,yaw:Math.PI})
  return s
}
function launched(side=0){
  const s=dueling()
  const both=[{},{}]
  both[side].missile=true
  for(let i=0;i<LOCK_TICKS;i++)step(s,both)
  assert.equal(s.p[side].flight,FLIGHT_TICKS)
  return s
}
test('全部 3000 个开局都有接近空间，加力相向飞行也无法开场锁定',()=>{
  for(let j=0;j<3000;j++){
    const s=create(false,j)
    const distance=skyDist(...s.p)
    assert.ok(distance>6550&&distance<7300)
    for(const a of s.p)assert.ok(a.lock===0&&a.rockets===MAX_ROCKETS)
    if(j%71)continue
    const all={boost:true,missile:true}
    for(let i=0;i<6*HZ;i++)step(s,[all,all])
    assert.ok(s.p.every(a=>a.lock===0&&a.rockets===MAX_ROCKETS))
  }
})
test('开启预瞄与关闭时的全部弹体和碰撞完全相同，双方选项独立',()=>{
  const s=dueling();Object.assign(s.p[1],{x:18,z:430})
  const on=clone(s)
  assert.ok(!inZone(...s.p))
  for(let j=0;j<36;j++){
    step(s,[{fire:j===0},{fire:j===0}])
    step(on,[{fire:j===0,gunAssist:true},{fire:j===0}])
    assert.deepEqual(s.projectiles,on.projectiles)
    assert.deepEqual(s.contacts,on.contacts)
    assert.equal(on.p[0].gunAssist,true)
  }
  assert.deepEqual(s.p.map(a=>a.hits),[0,0])
  assert.deepEqual(on.p.map(a=>a.hits),[0,0])
  assert.equal(sense(on,0).inRange,false)
  assert.equal(on.p[1].gunAssist,false)
  step(on,[{},{}])
  assert.equal(on.p[0].gunAssist,false)
})
test('八个挂点顺序与首帧一致，翻转后仍在机翼，离机初段不跟随双方动作',()=>{
  assert.equal(racks.length,MAX_ROCKETS)
  for(const side of [0,1])for(let i=0;i<racks.length;i++){
    const s=dueling(),a=s.p[side],b=s.p[1-side]
    Object.assign(a,{bank:.68,spin:.55,pitch:.038,rockets:MAX_ROCKETS-i,lock:LOCK_TICKS-1})
    const cmds=[{},{}];cmds[side]={missile:true,bankKey:-1}
    step(s,cmds)
    const p=piecePoint(s),r=racks[i]
    assert.ok(p.distanceTo(socket(a,i))<1e-8)
    const local=p.clone().sub(position(a)).applyQuaternion(orientation(a).invert())
    assert.ok(local.distanceTo(new Vector3(r.x,r.y,r.z))<1e-8)
    assert.equal(Math.sign(local.x),i%2?1:-1)
    assert.ok(local.y<0&&Math.abs(local.x)>3)
    const other=clone(s)
    for(let k=0;k<16;k++){
      step(s,[{},{}]);step(other,[{right:1},{up:1}])
      assert.ok(piecePoint(s).distanceTo(piecePoint(other))<1e-7)
    }
  }
})
test('同次来袭对比直飞、仅滚转、手动转向和鼠标大转弯，纯机动不扣诱饵',()=>{
  for(const side of [0,1]){
    const attack=launched(side)
    for(const [name,cmd,success] of [['直飞',{},false],['微调',{right:.05},false],['翻滚',{roll:1},false],['中等转向',{right:.6},false],['转弯',{right:1},true],['拉起',{up:1},true],['专家',{manual:true,up:1},true],['鼠标',null,true]]){
      const s=clone(attack),a=s.p[side],b=s.p[1-side],cursor=new SkyCursor()
      cursor.move(b,870,-125,850,1)
      let seen=false
      for(let i=0;i<FLIGHT_TICKS;i++){
        const cmds=[{},{}]
        if(i>=15)cmds[1-side]=cmd??cursor.guide(b)
        step(s,cmds)
        const o=sense(s,1-side)
        if(o.incomingRange!==null&&o.incomingRange<600&&o.incoming)seen=true
        if(a.diverted)assert.equal(o.incoming,false)
      }
      assert.equal(b.life,success?100:100-missiles.standard.damage,name)
      assert.equal(b.dodges,success?1:0,name)
      assert.equal(b.flares,MAX_DECOYS)
      assert.equal(a.rocketHits,success?0:1)
      if(success)assert.ok(seen)
    }
  }
})
test('同一个大转向不能保证免伤，晚开始的分支仍有接触',()=>{
  for(const side of [0,1]){
    const attack=launched(side)
    for(const delay of [15,30]){
      const s=clone(attack)
      for(let j=0;j<FLIGHT_TICKS;j++){
        const controls=[{},{}]
        if(j>=delay)controls[1-side]={right:1}
        step(s,controls)
      }
      const a=s.p[side],b=s.p[1-side]
      assert.equal(a.rocketHits,delay===15?0:1)
      assert.equal(b.life,delay===15?100:100-missiles.standard.damage)
      assert.equal(b.flares,MAX_DECOYS)
    }
  }
})

test('未接触的弹体在寿命耗尽时正常移除，重放与接管复制全部表现状态',()=>{
  const s=launched()
  let save
  while(!s.p[0].diverted&&s.p[0].flight){
    save=clone(s);step(s,[{},{right:1}])
  }
  const [a,b]=s.p
  assert.ok(a.diverted&&b.evadeKind===1)
  assert.equal(save.projectiles.length,1)
  assert.equal(save.projectiles[0].remaining,1)
  assert.deepEqual(s.projectiles,[])
  assert.deepEqual(s.contacts,[])
  step(save,[{},{right:1}]);assert.deepEqual(s,save)
  for(let i=0;i<100;i++){step(s,[{},{}]);step(save,[{},{}])}
  assert.deepEqual(s,save);assert.equal(b.life,100)
})
test('大幅指向和变焦时追尾镜头始终沿机身纵轴，回放插值保留侧倾',()=>{
  const s=create(true),a=s.p[0],dest=new SkyCursor()
  const cam=new PerspectiveCamera(56,16/9,.35,48000)
  dest.move(a,1300,-70,800,1)
  let maxBank=0
  for(let i=0;i<310;i++){
    const prev=clone(s),before=prev.p[0]
    step(s,[{...dest.guide(a),zoom:i>30&&i<80},{}])
    chase(cam,a,s.tick/HZ,1,false,false)
    const right=new Vector3(1,0,0).applyQuaternion(cam.quaternion)
    const forward=new Vector3(0,0,-1).applyQuaternion(orientation(a))
    assert.ok(Math.abs(right.dot(forward))<1e-8)
    assert.ok(Math.abs(a.cameraBank-before.cameraBank)<.03)
    const frame=interpolate(prev,s,.5).p[0]
    assert.ok(Math.abs(frame.cameraBank-(before.cameraBank+a.cameraBank)/2)<1e-8)
    maxBank=Math.max(maxBank,Math.abs(a.cameraBank))
  }
  assert.ok(maxBank>.23)
  assert.ok(Math.abs(a.cameraBank)<.002)
  assert.ok(Math.abs(angle(a.yaw-dest.yaw))<.002)
})

test('对照回放使用真实比赛开局，共享来袭，首帧和接管后的操作均可重算',()=>{
  const c=comparison()
  assert.ok(c.from>0&&c.launch>6*HZ)
  for(const key of examples){
    assert.equal(c.turn.length,c[key].length)
    for(let i=0;i<=c.launch;i++)assert.equal(c.turn[i],c[key][i])
  }
  const afterStd=100-missiles.standard.damage
  const brief=c.slight.at(-1).p[0]
  assert.ok(Math.abs(brief.yaw)>.07&&brief.life===afterStd&&brief.flares===MAX_DECOYS)
  for(const key of ['firstPulse','secondPulse']){
    const path=c[key],last=path.at(-1).p[0]
    assert.equal(path.some(s=>s.projectiles.some(p=>p.lured)),key==='secondPulse')
    assert.equal(last.flares,MAX_DECOYS-1)
    assert.equal(last.dodges,0)
    assert.equal(last.life,key==='firstPulse'?afterStd:100)
    assert.equal(last.evadeKind,key==='firstPulse'?0:2)
  }
  const start=c.straight[c.launch]
  assert.equal(start.p[1].rockets,MAX_ROCKETS-1)
  assert.equal(start.p[1].flight,FLIGHT_TICKS)
  assert.equal(start.p[0].flares,MAX_DECOYS)
  const n=interpolate(c.turn[c.launch-1],start,.45)
  assert.ok(piecePoint(n).distanceTo(socket(n.p[1],0))<1e-6)
  const a=c.turn.at(-1).p[0],b=c.straight.at(-1).p[0]
  assert.deepEqual([a.life,a.flares,a.dodges],[100,MAX_DECOYS,1])
  assert.deepEqual([b.life,b.flares,b.dodges],[afterStd,MAX_DECOYS,0])
  const restart=clone(start),repeat=clone(start)
  for(let i=0;i<FLIGHT_TICKS;i++){
    const input={right:-EASE_LIMIT}
    step(restart,[input,{}])
    step(repeat,[input,{}])
  }
  assert.deepEqual(restart,repeat)
  assert.equal(restart.p[0].dodges,1)
  assert.deepEqual(c,comparison())
})
test('加速时广角渐开，减晃时视野稳定，缩放与急转不把战机甩出画面',()=>{
  const s=create(true),a=s.p[0],camera=new PerspectiveCamera(55,16/9,.35,48000)
  const frame=(steady=false)=>{
    chase(camera,a,s.tick/HZ,1,steady,false)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const screen=position(a).project(camera)
    assert.ok(Math.abs(screen.x)<.22&&Math.abs(screen.y)<.52)
    return camera.fov
  }
  const before=frame(),base=frame(true)
  for(let i=0;i<102;i++){
    step(s,[{boost:true,right:.46},{}])
    frame()
  }
  assert.ok(frame()>before+9)
  assert.equal(frame(true),base)
  const zoom=clone(s)
  for(let j=0;j<45;j++){
    step(s,[{right:1,zoom:true},{}]);frame()
  }
  assert.ok(frame()<before*.64)
  assert.ok(zoom.p[0].zoom===0)
})
