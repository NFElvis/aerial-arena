// Mouse motion is injected into the game's flight controls, never the OS.
import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {jetIds} from '../../src/fleet.ts'
import {ahead,orientation} from '../../src/core.ts'
import {chase} from '../../src/chase.ts'
import {FlightControls} from '../../src/controls.ts'
import {SkyDirection,aimRadians,windowAxis,spherePoint} from '../../src/skyDirection.ts'
import {followSky,skyMark} from '../../src/skyView.ts'
import {scene,deg,rad} from '../../tools/raid/sky-lab.mjs'

const d=(a,b)=>a.angleTo(b)*deg
function setup(opts={}){
  const trial=scene({v:223,y:2200,boost:true,throttle:1,...opts})
  trial.cursor.continuous=true
  trial.pilot.pilot.maneuverLook=false
  return trial
}
const scale=aimRadians*deg

test('R12.2 · 等距指向不受画幅、窗口边缘和机头夹角影响',()=>{
  for(const [width,height] of [[1280,720],[1920,1080],[3440,1440],[700,1100]]){
    for(const axis of [width,height])for(const pos of [1,axis*.4,axis-18,axis-1]){
      assert.equal(windowAxis(pos,-7,axis,height,true),-7)
    }
    const {a,cursor,move,direction,pilot}=setup({width,height})
    for(const zoom of [0,.5,1])for(const sensitivity of [.4,1,2]){
      a.zoom=zoom;pilot.sensitivity=sensitivity
      for(const arc of [0,10,22,31,61,120,159,171,180,220,270,359])for(const az of [0,30,90,-90,130]){
        cursor.reset()
        const k=scale*sensitivity*(1-.58*zoom)
        move(arc/k,0)
        const p=direction()
        move(10*Math.cos(az*rad),10*Math.sin(az*rad))
        assert.ok(Math.abs(d(p,direction())-10*k)<1e-6)
      }
    }
  }
})

test('R12.2 · 横向、纵向和斜向可连续越过头顶与正后方，反拉能原路返回',()=>{
  for(const az of [0,35,90,120,180,270]){
    const {a,cursor,move,direction}=setup()
    const q=orientation(a,a.horizon),x=Math.cos(az*rad),y=Math.sin(az*rad)
    const expected=angle=>spherePoint(q,x*angle*rad,y*angle*rad)
    const cam=new PerspectiveCamera(56,16/9,.35,48000)
    let previous,mark,last=0
    for(const j of [1,-1])for(let t=0;t<390;t++){
      const now=last+j
      move(j*x/scale,-j*y/scale)
      assert.ok(d(direction(),expected(now))<.00001)
      chase(cam,a,t/60,1,true,false);followSky(cam,a,cursor,false)
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      const m=skyMark(cam,a,cursor,1920,1080)
      assert.ok(m&&Number.isFinite(m.x+m.y))
      if(previous){
        assert.ok(previous.angleTo(cam.quaternion)*deg<1.25)
        assert.ok(Math.hypot(m.x-mark.x,m.y-mark.y)<23)
      }
      previous=cam.quaternion.clone();mark=m;last=now
    }
    assert.ok(d(ahead(a),direction())<.00001)
  }
})

test('R12.2 · 机头跟随过程中连续移动，输入行程不多算也不丢失',()=>{
  for(const jet of jetIds)for(const step of [1,3,5]){
    const {a,move,direction,tick}=setup({jet})
    const start=orientation(a,a.horizon)
    for(const sign of [1,-1])for(let i=0;i<120;i+=step){
      move(0,-sign*step*28)
      const expected=(sign>0?i+step:120-i-step)*28*aimRadians
      for(let j=0;j<step;j++)tick()
      assert.ok(d(direction(),spherePoint(start,0,expected))<.00001)
    }
    assert.ok(a.life>0)
  }
})

test('R12.2 · 五机在正后方及其两侧都能平稳对准',()=>{
  for(const jet of jetIds)for(const angle of [178,180,188,210])for(const clock of [3,6,9,12]){
    const {a,move,direction,tick}=setup({jet})
    const th=clock*Math.PI/6
    move(Math.sin(th)*angle/scale,-Math.cos(th)*angle/scale)
    const target=direction()
    let held=0
    for(let i=0;i<60*16&&held<12;i++){
      tick()
      assert.ok(!a.stalled&&a.life>0)
      held=d(ahead(a),target)<3?held+1:0
    }
    assert.equal(held,12,JSON.stringify({jet,angle,clock}))
    assert.ok(d(direction(),target)<.00001)
  }
})

test('R12.2 · W/S/Q/E 接管舵面时可重新指向，松键追向新方向',()=>{
  const c=new SkyDirection()
  c.continuous=true
  assert.equal(new FlightControls(c).maneuverLook,false)
  for(const jet of jetIds)for(const [code,axis,value] of [['KeyW','up',-1],['KeyS','up',1],['KeyQ','rudder',-1],['KeyE','rudder',1]]){
    const {a,pilot,move,direction,tick}=setup({jet})
    move(810,0);tick()
    pilot.input(code,true);move(310,-100)
    const goal=direction()
    for(let i=0;i<36;i++){
      const cmd=tick()
      assert.ok(cmd.bodyAxes&&cmd[axis]===value&&pilot.pilot.aimingAfterKeys)
      assert.ok(d(goal,direction())<.00001)
    }
    pilot.input(code,false)
    for(let i=0;i<440&&d(goal,ahead(a))>1;i++)tick()
    assert.ok(!pilot.pilot.aimingAfterKeys)
    assert.ok(d(goal,direction())<.00001&&d(goal,ahead(a))<=1)
  }
})

test('R12.2 · 单独按键俯仰平滑接管，松手不会反追旧目标',()=>{
  for(const length of [1,20,90]){
    const {a,cursor,pilot,move,tick}=setup()
    move(0,-2350);tick()
    const frame=cursor.viewFrame(a)
    pilot.input('KeyS',true)
    for(let i=0;i<length;i++){
      if(!i)move(1,0)
      tick()
      if(!i)assert.ok(frame.angleTo(cursor.viewFrame(a))*deg<9)
    }
    pilot.input('KeyS',false)
    for(let i=0;i<65;i++){
      const cmd=tick()
      assert.ok(!cmd.up&&!cmd.bankKey&&!cmd.rudder)
    }
    assert.equal(cursor.active,false)
  }
})

test('R12.2 · C 与键盘观察的灵敏度独立于指向，观察期间目标不变',()=>{
  for(const sensitivity of [.5,1.8])for(const gain of [.6,1.4]){
    const {pilot,move,tick,direction,cursor}=setup({height:720})
    pilot.sensitivity=sensitivity;pilot.pilot.lookSensitivity=gain
    move(900,0);tick()
    const aim=direction()
    pilot.input('KeyC',true);move(100,-30);tick()
    assert.ok(Math.abs(pilot.pilot.look[0]*deg+11*gain)<1e-6)
    assert.ok(Math.abs(pilot.pilot.look[1]*deg+3.3*gain)<1e-6)
    assert.ok(d(direction(),aim)<.00001)
    pilot.input('KeyC',false);pilot.pilot.resetLook()
    pilot.pilot.maneuverLook=true;pilot.input('KeyS',true);move(100,-30)
    assert.ok(pilot.pilot.looking(false)&&!pilot.pilot.aimingAfterKeys&&cursor.active)
    assert.ok(d(direction(),aim)<.00001)
  }
})

test('R12.2 · 指向越过正后方的过程中暂停，恢复后仍保持原转向平面',()=>{
  const {a,cursor,move,direction}=setup()
  for(const arc of [160,180,210,360]){
    cursor.reset();move(0,-arc/scale);move(480,0)
    const saved=cursor.savePoint(),first=cursor.viewFrame(a),old=direction()
    cursor.resume(a)
    Object.assign(cursor,saved,{active:true})
    assert.ok(first.angleTo(cursor.viewFrame(a))<1e-6&&d(old,direction())<.00001)
    move(14,0)
    assert.ok(Math.abs(d(old,direction())-scale*14)<1e-6)
    assert.ok(new Vector3(0,0,-1).applyQuaternion(cursor.viewFrame(a)).dot(direction())>.95)
  }
})

test('R12.2 · 大角度滚转后撞山重生，座舱指向环保留原屏幕位置',()=>{
  for(const bank of [-179,-135,-30,45,110,179])for(const arc of [15,90,166,206]){
    const {a,cursor,move}=setup({bank,heading:37,pitch:8})
    const cam=new PerspectiveCamera(56,16/9,.35,48000)
    const dot=plane=>{
      chase(cam,plane,0,1,false,true,true)
      followSky(cam,plane,cursor,true)
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      return skyMark(cam,plane,cursor,1920,1080)
    }
    move(arc/scale,-17,'cockpit')
    const before=dot(a)
    const after={...a,bank:0,horizon:0,yaw:-1.2,pitch:0}
    cursor.rebase(a,after,1920,1080,6,false)
    const point=dot(after)
    assert.ok(Math.hypot(before.x-point.x,before.y-point.y)<.02)
  }
})
