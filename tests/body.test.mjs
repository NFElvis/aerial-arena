import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {ahead,clone,create,orientation,step} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {FlightControls} from '../src/controls.ts'
import {chase,glanceFrom} from '../src/chase.ts'
import {interpolate} from '../src/interpolate.ts'
import {bindingFor,defaults,legends} from '../src/bindings.ts'
import {Hud} from '../src/hud.ts'

test('垂直过顶后的正负 180° 代表同一个姿态，舍入误差不改变回正方向',()=>{
  function pass(bank,spin=0,action={up:1,thrust:1}){
    const s=create(true,17,{physics:'realistic',blue:{jet:'raven'}})
    const p=s.p[0]
    Object.assign(p,{bank,rollVelocity:spin,pitch:1.56763507379,yaw:.02094117647,
      x:104,y:1820,z:-128,speed:177,vx:1,vy:174,vz:32})
    step(s,[action,{}])
    return p
  }
  const almost=Math.PI-2e-14
  const l=pass(-almost,-1e-13),r=pass(almost,1e-13)
  assert.equal(l.rollInput,-1)
  assert.equal(r.rollInput,l.rollInput)
  assert.ok(ahead(l).distanceTo(ahead(r))<1e-9)
  assert.equal(pass(almost,.04).rollInput,1)
  assert.equal(pass(-almost,-.04).rollInput,-1)
  assert.equal(pass(almost,0,{manual:true,right:1}).rollInput,1)
  assert.equal(pass(-almost,0,{manual:true,right:-1}).rollInput,-1)
  assert.equal(pass(Math.PI-.01).rollInput,1)
  assert.equal(pass(-Math.PI+.01).rollInput,-1)
})

test('五机平飞、侧飞、倒飞时，W 压向机腹，S 始终拉向座舱顶，松开滚转键不改变拉起平面',()=>{
  for(const jet of jetIds)for(const bank of [0,Math.PI/2,-Math.PI/2,Math.PI,2.4])for(const code of ['KeyW','KeyS']){
    const s=create(true,0,{blue:{jet}}),a=s.p[0],ctl=new FlightControls()
    a.bank=bank;a.y=1600
    const up=new Vector3(0,1,0).applyQuaternion(orientation(a))
    const right=new Vector3(1,0,0).applyQuaternion(orientation(a))
    ctl.down(bindingFor(defaults(),code,false),false)
    for(let i=0;i<36;i++)step(s,[ctl.steer(a,false,[0,0]),{}])
    assert.ok(ahead(a).dot(up)*(code==='KeyS'?1:-1)>.41)
    assert.ok(Math.abs(ahead(a).dot(right))<1e-6)
    assert.equal(a.manual,false)
  }
})

test('实际按 D 滚到倒飞，松开 D 接 S，低空辅助不会抢杆，保持的油门也不会变化',()=>{
  const s=create(true),a=s.p[0],ctl=new FlightControls()
  const key=code=>bindingFor(defaults(),code,false)
  const tick=()=>step(s,[{...ctl.steer(a,false,[0,0]),lowAssist:true},{}])
  ctl.lever=1
  ctl.down(key('KeyD'),false)
  for(let n=0;n<120&&Math.abs(a.bank)<Math.PI-.045;n++)tick()
  assert.ok(Math.cos(a.bank)<-.99)
  ctl.keys.delete(key('KeyD'))
  a.y=38
  ctl.down(key('KeyS'),false)
  for(let n=0;n<19;n++)tick()
  assert.ok(a.pitch<-.19&&a.vy<0&&a.y<38)
  assert.equal(a.lever,1)
  assert.equal(a.lowAssist,false)
  assert.ok(Math.cos(a.bank)<-.99)
})

test('一键翻滚中途接管沿当前机背拉起，键盘释放后机头没有被世界坐标反推',()=>{
  const s=create(true),a=s.p[0]
  step(s,[{roll:1},{}])
  while(Math.abs(a.spin)<Math.PI*.95)step(s,[{},{}])
  const up=new Vector3(0,1,0).applyQuaternion(orientation(a))
  for(let i=0;i<20;i++)step(s,[{bodyAxes:true,up:1},{}])
  const before=ahead(a).dot(up)
  for(let i=0;i<12;i++)step(s,[{},{}])
  assert.ok(before>.21&&ahead(a).dot(up)>before)
  assert.equal(a.rollTimer,0)
})

test('持续拉起能越过垂直姿态完成一圈，追尾与座舱在插值帧均不跳转',()=>{
  for(const cockpit of [false,true]){
    const s=create(true),cam=new PerspectiveCamera(56,16/9,.35,48000)
    let inverted=false,finished=false,prior
    for(let i=0;i<475&&!finished;i++){
      const prev=clone(s)
      step(s,[{bodyAxes:true,up:1,lever:1,boost:true},{}])
      for(const f of [0,.25,.5,.75]){
        const a=interpolate(prev,s,f).p[0]
        chase(cam,a,0,1,false,cockpit,cockpit)
        if(prior)assert.ok(cam.quaternion.angleTo(prior)<.05,'跳转帧 '+i+' / '+f)
        prior=cam.quaternion.clone()
        if(ahead(a).z>.93)inverted=true
        if(inverted&&ahead(a).z<-.96)finished=true
      }
    }
    assert.ok(inverted&&finished)
  }
})

test('越过垂直姿态后环视，第一像素和松手都不会倒转镜头',()=>{
  const s=create(true),a=s.p[0],ctl=new FlightControls()
  const cam=new PerspectiveCamera(56,16/9,.35,48000)
  ctl.maneuverLook=true
  ctl.down('pull',false)
  const tick=()=>step(s,[ctl.steer(a,false,[0,0]),{}])
  for(let i=0;i<220&&Math.abs(a.horizon)<3;i++)tick()
  assert.ok(Math.abs(a.horizon)>3)
  const view=()=>{
    chase(cam,a,0,1,true,false)
    glanceFrom(cam,a,ctl.viewAngles(a),false)
    return cam.quaternion.clone()
  }
  const start=view()
  // One pixel of incidental travel cannot latch the view. The explicit
  // free-look key still permits single-pixel control even when inverted.
  ctl.pointer(a,1,0,800,1,0,false)
  assert.ok(!ctl.viewAngles(a).relative)
  ctl.down('look',false)
  ctl.pointer(a,1,0,800,1,0,false)
  const hold=view()
  assert.ok(hold.angleTo(start)<.01)
  for(let i=0;i<62;i++){tick();assert.ok(view().angleTo(hold)<.0001)}
  ctl.keys.clear()
  let prev=hold
  for(let i=0;i<94;i++){
    tick();ctl.center(1/60,false)
    const now=view()
    assert.ok(now.angleTo(prev)<.21)
    prev=now
  }
  assert.deepEqual(ctl.viewAngles(a),[0,0])
})

test('驾驶接管、环视、松键回中期间速度、高度和油门三项始终存在',()=>{
  const s=create(true)
  for(const [width,height] of [[1280,720],[540,360],[390,844]])for(const camera of [0,3,6])for(const glance of [false,true]){
    const texts=[]
    const ctx=new Proxy({fillText:t=>texts.push(t),createLinearGradient:()=>({addColorStop(){}})},
      {get:(o,k)=>o[k]??(()=>{})})
    const hud=new Hud({getContext:()=>ctx},legends(defaults()))
    const v={glance,width,height,project:()=>({x:width/2,y:height*.41,back:false})}
    hud.draw(s,v,0,camera,['你',''],false,false,false,[],0,false,'键盘接管 · 环视')
    assert.ok(texts.includes('油门 50%'))
    assert.ok(texts.some(t=>t.endsWith('666'))&&texts.some(t=>t.endsWith('820')))
  }
})
