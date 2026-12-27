import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {create,step,clone,angle,STEP,position} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {chase,glanceFrom} from '../src/chase.ts'
import {FlightControls} from '../src/controls.ts'
import {FlightMouse} from '../src/mouseLock.ts'
import {bindingFor,defaults} from '../src/bindings.ts'

function setup(jet='falcon',keys=defaults()){
  const ctl=new FlightControls(),s=create(true,0,{blue:{jet}}),a=s.p[0]
  return {
    ctl,s,a,
    press:key=>ctl.down(bindingFor(keys,key,false),false),up:key=>ctl.keys.delete(bindingFor(keys,key,false)),
    drag:(x,y)=>ctl.pointer(a,x,y,800,1,0,false),
    tick:(n=1)=>{
      for(let i=0;i<n;i++){
        step(s,[ctl.steer(a,false,[0,0]),{}])
        ctl.center(STEP,false);ctl.viewAngles(a)
      }
    }
  }
}
const near=(x,y,tolerance=1e-8)=>assert.ok(Math.abs(x-y)<tolerance,x+' ≠ '+y)

test('相同机身姿态下，指向圈偏移量无论多大都不会把追尾、机首或座舱镜头带走',()=>{
  for(const jet of jetIds){
    const {a,s,drag,tick,ctl}=setup(jet)
    drag(880,-130);tick(16)
    assert.ok(a.mouseAim&&Math.abs(a.lookX)>.5)
    assert.deepEqual(ctl.look,[0,0])
    const other=clone(s)
    for(let i=0;i<12;i++){
      const command=ctl.steer(a,false,[0,0])
      step(s,[command,{}])
      step(other,[{...command,cursorX:-2.7,cursorY:-1},{}])
      for(const [first,pit] of [[false,false],[true,false],[true,true]]){
        const cam=new PerspectiveCamera(60,16/9),second=cam.clone()
        chase(cam,a,0,1,false,first,pit)
        chase(second,other.p[0],0,1,false,first,pit)
        assert.deepEqual(cam.position,second.position)
        assert.deepEqual(cam.quaternion.toArray(),second.quaternion.toArray())
      }
    }
  }
})

test('按住 C 环视只移动视线，松开平滑复位，原有鼠标指向保持',()=>{
  const {a,ctl,press,up,drag,tick}=setup()
  drag(245,-48);tick(4)
  const goal={...ctl.cursor}
  press('KeyC');drag(125,-15)
  assert.ok(ctl.look[0]<0&&ctl.look[1]<0)
  const cam=new PerspectiveCamera(55,16/9)
  chase(cam,a,0,1,false,false)
  glanceFrom(cam,a,ctl.look,false)
  assert.ok(cam.getWorldDirection(new Vector3()).x>0)
  tick(26)
  assert.deepEqual({...ctl.cursor},goal)
  assert.equal(a.mouseAim,true)
  up('KeyC');tick(80)
  assert.deepEqual(ctl.look,[0,0])
  near(angle(a.yaw-goal.yaw),0,.001)
  near(a.pitch,goal.pitch,.001)
})

test('键盘俯仰或偏航覆盖旧指向，滚转可同时使用，松开后从当前机头重新指向',()=>{
  for(const key of ['KeyW','KeyS','KeyQ','KeyE']){
    const {a,ctl,press,up,drag,tick}=setup()
    ctl.maneuverLook=true
    drag(220,-50)
    press(key);press('KeyD')
    drag(160,80)
    const c=ctl.steer(a,false,[0,0])
    assert.equal(c.bankKey,1)
    assert.equal(c.up,key==='KeyW'?-1:key==='KeyS'?1:0)
    assert.equal(c.rudder,key==='KeyE'?1:key==='KeyQ'?-1:0)
    assert.equal(c.right,0)
    assert.equal(c.lever,0)
    assert.ok(!ctl.cursor.active&&ctl.looking(false))
    tick(16);up(key)
    assert.ok(!ctl.looking(false))
    tick(1)
    assert.equal(a.mouseAim,false)
    drag(24,0)
    assert.ok(ctl.cursor.active)
    near(ctl.cursor.pitch,a.pitch)
    assert.ok(angle(a.yaw-ctl.cursor.yaw)>0)
    up('KeyD');tick(72)
    assert.deepEqual(ctl.look,[0,0])
  }
})

test('按住俯仰环视时可持续注视同一片天空，C 与方向键按任意顺序抬起都不抢镜头',()=>{
  for(const key of ['KeyC','KeyS']){
    const {a,ctl,press,up,drag,tick}=setup()
    ctl.maneuverLook=true
    press('KeyS');press('KeyC')
    drag(-528,72)
    const cam=new PerspectiveCamera(59,16/9)
    const forward=()=>{
      chase(cam,a,0,1,true,false)
      glanceFrom(cam,a,ctl.viewAngles(a),false)
      return cam.getWorldDirection(new Vector3())
    }
    const start=forward()
    tick(52)
    assert.ok(a.pitch>.6)
    near(start.distanceTo(forward()),0)
    up(key);tick(2)
    assert.ok(ctl.looking(false)&&!ctl.cursor.active)
    near(start.distanceTo(forward()),0)
    up(key==='KeyC'?'KeyS':'KeyC');tick(90)
    assert.deepEqual(ctl.look,[0,0])
    assert.ok(!ctl.cursor.active)
  }
})

test('单独滚转保留指向，专家模式的拉起键也不会意外环视',()=>{
  for(const key of ['KeyA','KeyD']){
    const {a,ctl,press,drag}=setup()
    press(key);drag(134,-68)
    assert.ok(!ctl.looking(false)&&ctl.cursor.active)
    const c=ctl.steer(a,false,[0,0])
    assert.ok(c.right>0&&c.up>0)
    assert.equal(c.bankKey,key==='KeyA'?-1:1)
    assert.equal(c.roll,undefined)
    assert.deepEqual(ctl.look,[0,0])
  }
  const {ctl,a}=setup()
  ctl.down(bindingFor(defaults(),'KeyS',false),true)
  ctl.pointer(a,30,0,900,1,0,true)
  const c=ctl.steer(a,true,[0,0])
  assert.ok(c.manual&&c.up>0&&c.right>0&&!ctl.looking(true))
})

test('俯仰时不移动鼠标仍跟随机身，环视横向可跨越正后方，不受屏幕宽度限制',()=>{
  const {a,ctl,press,drag,tick}=setup()
  ctl.maneuverLook=true
  press('KeyS');tick(18)
  assert.deepEqual(ctl.look,[0,0])
  drag(620,-23)
  const first=ctl.viewAngles(a)[0]
  drag(40,0)
  assert.ok(first<0&&ctl.look[0]>0)
  near(angle(ctl.look[0]-first),-40*3.95/800)
})

const keyboardPower={...defaults(),powerUp:'KeyW',powerDown:'KeyS',pull:'ArrowUp',dive:'ArrowDown'}
test('五种机型改绑 W/S 油门后，加力、释放按键和重新升空不会回到 50%',()=>{
  for(const jet of jetIds){
    const {a,ctl,press,up,tick}=setup(jet,keyboardPower)
    assert.equal(a.lever,0)
    press('KeyW');tick(50);up('KeyW')
    assert.equal(a.lever,1)
    tick(300);near(a.throttle,1,.00001)
    press('ShiftLeft');tick(45);up('ShiftLeft')
    assert.equal(a.lever,1)
    press('KeyS');tick(23);up('KeyS');tick(60)
    near(a.lever,.54)
    ctl.clear();tick(1);near(a.lever,.54)
    a.y=-1;tick(1);near(a.lever,.54)
    assert.ok(position(a).y>=420)
    ctl.wheel(100);tick();near(a.lever,.44)
    press('KeyS');tick(120);up('KeyS');tick(90)
    assert.equal(a.lever,-1)
    ctl.wheel(-100);tick(30);near(a.lever,-.9)
  }
})

test('短按、冲突键和回放接管不丢失油门设定，AI 的 thrust 仍使用原机制',()=>{
  const {a,s,ctl,press,up,tick}=setup('falcon',keyboardPower)
  press('KeyW');up('KeyW');tick(10);near(a.lever,.02)
  press('KeyW');press('KeyS');tick(20);near(a.lever,.02)
  up('KeyS');tick(20);up('KeyW')
  const branch=clone(s)
  assert.ok(a.throttle<a.lever)
  const driver=new FlightControls()
  driver.lever=branch.p[0].lever
  step(branch,[driver.steer(branch.p[0],false,[0,0]),{}]);near(branch.p[0].lever,.42)
  tick();assert.deepEqual(s,branch)
  const ai=create(true)
  step(ai,[{thrust:1},{}]);near(ai.p[0].throttle,.066)
  step(ai,[{},{}]);near(ai.p[0].throttle,.066*(1-.066))
})

function lockRig(request){
  const doc=new EventTarget(),states=[]
  doc.hasFocus=()=>true
  const canvas={ownerDocument:doc,focus(){},requestPointerLock:request}
  const event=locked=>{
    doc.pointerLockElement=locked?canvas:null
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  doc.exitPointerLock=()=>event(false)
  const lock=new FlightMouse(canvas,s=>states.push(s),()=>states.push('pause'))
  return {lock,event,doc,states}
}

test('鼠标锁定以浏览器确认为准，丢失自动暂停，主动退出与迟到回调不误触发',()=>{
  let n=0
  const {lock,event,states}=lockRig(()=>{n++})
  lock.enter(false)
  assert.equal(n,0)
  lock.request();lock.request()
  assert.equal(n,1)
  assert.equal(lock.state,'pending')
  event(true);assert.equal(lock.state,'locked')
  event(false);assert.equal(states.at(-1),'pause')
  lock.enter(true);event(true);lock.leave()
  assert.equal(lock.locked,false)
  lock.enter(true);lock.leave();event(true)
  assert.equal(lock.locked,false)
  assert.equal(states.filter(v=>v==='pause').length,1)
})

test('锁鼠支持拒绝、老式错误事件、不支持和窗口失焦等情形，允许用户重试',async()=>{
  const unsupported=lockRig(undefined)
  unsupported.lock.enter(true)
  assert.equal(unsupported.lock.state,'unsupported')
  const old=lockRig(()=>{})
  old.lock.enter(true)
  old.doc.dispatchEvent(new Event('pointerlockerror'))
  assert.equal(old.lock.state,'failed')
  assert.equal(old.lock.captureOnClick,false)
  old.lock.request();old.event(true)
  assert.equal(old.lock.state,'locked')
  old.lock.leave()
  const suspended=lockRig(()=>Promise.reject(new DOMException('Invalid root','WrongDocumentError')))
  suspended.lock.enter(true)
  await Promise.resolve()
  assert.equal(suspended.lock.captureOnClick,true)
  await Promise.resolve()
  assert.equal(suspended.lock.state,'failed')
  assert.match(suspended.lock.hint,/点回游戏窗口/)
  suspended.lock.leave()
})
