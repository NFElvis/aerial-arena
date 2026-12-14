import test from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion,Vector3,Euler} from 'three'
import {angularAcceleration,bendVelocity,exportPose,rotateBody} from '../src/rigidBody.ts'
import {airframes,densityRatio,soundSpeed,surfaceMoment} from '../src/airdata.ts'
import {create,clone,step,orientation,HZ} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {rollDemand} from '../src/surfaces.ts'
import {interpolate} from '../src/interpolate.ts'

const rates=(x=0,y=0,z=0)=>({rollVelocity:x,pitchVelocity:y,yawVelocity:z})
const dt=1/120,zero=[0,0,0]
const near=(x,y,e=1e-10)=>assert.ok(Math.abs(x-y)<e,[x,y,e].join(' / '))
const energy=(w,I)=>(w.rollVelocity**2*I[0]+w.pitchVelocity**2*I[1]+w.yawVelocity**2*I[2])/2
const momentum=(q,w,I)=>new Vector3(w.pitchVelocity*I[1],-w.yawVelocity*I[2],-w.rollVelocity*I[0]).applyQuaternion(q)
const setup={physics:'realistic'}

test('五机的转动惯量和操纵力矩相互独立，相同力矩作用于两倍惯量只产生一半角加速度',()=>{
  assert.deepEqual(Object.keys(airframes).sort(),[...jetIds].sort())
  for(const spec of Object.values(airframes)){
    const I=spec.inertia
    assert.ok(spec.mass>0&&spec.area>0&&I.every(x=>x>0&&2*x<I[0]+I[1]+I[2]))
    const m=spec.moments.map(t=>surfaceMoment(0,.6,t,1.25,14500,0)[0])
    const a=angularAcceleration(zero,m,I),b=angularAcceleration(zero,m,I.map(n=>2*n))
    a.forEach((v,i)=>{assert.ok(v>0);near(v,2*b[i])})
  }
})
test('三轴耦合的方向正确，同轴转动或球形惯量没有虚假交叉项',()=>{
  const I=[12000,35000,43000]
  const a=angularAcceleration([1.3,.7,-.6],zero,I)
  near(a[0],.28);near(a[1],-.6908571428571428);near(a[2],-.48674418604651165)
  for(const w of [[1,0,0],[0,1,0],[0,0,1]])assert.deepEqual(angularAcceleration(w,zero,I),zero)
  assert.deepEqual(angularAcceleration([1,2,3],zero,[4,4,4]),zero)
})
test('五机无外力矩同时绕三轴转两分钟，世界角动量和旋转动能保持稳定',()=>{
  for(const {inertia:I} of Object.values(airframes)){
    const w=rates(1.3,.7,-.6),q=new Quaternion().setFromEuler(new Euler(.7,-.4,-1.8,'YXZ'))
    const e=energy(w,I),l=momentum(q,w,I)
    for(let i=1;i<=14400;i++){
      rotateBody(q,w,zero,I,dt)
      if(i%60===0){
        near(energy(w,I)/e,1,1e-8)
        assert.ok(l.distanceTo(momentum(q,w,I))/l.length()<1e-8)
        near(q.length(),1)
      }
    }
    assert.ok(Math.abs(w.yawVelocity+.6)>.001)
  }
})
test('绕机体单轴施加力矩在世界坐标中的方向正确，减半步长收敛',()=>{
  for(let i=0;i<3;i++){
    const errors=[]
    for(const hz of [60,120,240]){
      const q=new Quaternion(),I=airframes.falcon.inertia,w=rates()
      const m=I.map((x,j)=>i===j?x:0)
      for(let t=0;t<hz;t++)rotateBody(q,w,m,I,1/hz)
      const axis=[new Vector3(0,0,-1),new Vector3(1,0,0),new Vector3(0,-1,0)][i]
      near([w.rollVelocity,w.pitchVelocity,w.yawVelocity][i],1)
      errors.push(q.angleTo(new Quaternion().setFromAxisAngle(axis,.5)))
    }
    assert.ok(errors[0]>3*errors[1]&&errors[1]>3*errors[2]&&errors[2]<5e-7)
  }
})
test('垂直穿越后姿态可完整重建，半帧显示和回放保持相同路径',()=>{
  for(const sign of [-1,1]){
    for(const d of [-.00001,0,.00001]){
      const pose={pitch:0,yaw:.36,bank:0}
      const q=new Quaternion().setFromEuler(new Euler(sign*Math.PI/2+d,-1.4,.91,'YXZ'))
      exportPose(q,pose)
      const reconstructed=new Quaternion().setFromEuler(new Euler(pose.pitch,pose.yaw,pose.bank,'YXZ'))
      assert.ok(reconstructed.angleTo(q)<1e-6)
    }
    const s=create(true,0,setup),a=s.p[0]
    Object.assign(a,{pitch:sign*(Math.PI/2-.003),yaw:-.7,bank:.84,vy:sign*185,vz:-.55})
    const before=clone(s)
    step(s,[{bodyAxes:true,up:sign},{}])
    const mid=interpolate(before,s,.5).p[0]
    const expected=orientation(before.p[0]).slerp(orientation(a),.5)
    assert.ok(expected.angleTo(orientation(mid))<1e-6)
  }
})
test('只有升力和侧向力时，弯曲航迹不产生额外速度',()=>{
  const v=new Vector3(0,0,-185),side=new Vector3(1,0,0),lift=new Vector3()
  for(let i=0;i<3600;i++){
    lift.crossVectors(side,v).normalize()
    bendVelocity(v,lift,side,80,0,dt)
  }
  near(v.length(),185,1e-8)
  assert.ok(v.y>0)
})
test('气压和舵面行程限制实际力矩，急停滚转时副翼先反向制动',()=>{
  assert.equal(densityRatio(0),1)
  assert.ok(densityRatio(3000)<1&&soundSpeed(3000)<soundSpeed(0))
  near(densityRatio(11000-.001),densityRatio(11000+.001),2e-7)
  const limited=p=>surfaceMoment(0,5,45000,1,p,0)
  assert.equal(limited(0)[0],0)
  assert.ok(limited(2500)[0]<limited(8000)[0])
  assert.equal(limited(8000)[1],1)
  const s=create(true,0,setup),a=s.p[0]
  for(let i=0;i<30;i++)step(s,[{bankKey:1},{}])
  const saved=clone(s),fork=clone(saved)
  assert.ok(a.rollVelocity>1&&rollDemand(a)>0)
  step(s,[{bankKey:-1},{}])
  assert.ok(a.rollVelocity>0&&rollDemand(a)<0)
  const draw=interpolate(saved,s,.25).p[0]
  near(rollDemand(draw),.75*rollDemand(saved.p[0])+.25*rollDemand(a))
  step(fork,[{bankKey:-1},{}])
  for(let i=0;i<3*HZ;i++){
    const commands=[{up:i<32?.5:0,bankKey:i<12?-.8:0,rudder:.1,bodyAxes:true},{}]
    step(s,commands);step(fork,commands)
  }
  assert.deepEqual(s,fork)
})
test('拟真位置每个子步只前进一次，低速转向指令不能凭空改变航迹',()=>{
  const s=create(true,0,setup),a=s.p[0],start=a.z
  step(s,[{},{}])
  near(start-a.z,185/HZ,.002)
  assert.ok(a.vz<0)
  const frozen=rates(),q=new Quaternion()
  rotateBody(q,frozen,zero,airframes.falcon.inertia,dt)
  assert.deepEqual(frozen,rates())
  near(q.w,1)
})
