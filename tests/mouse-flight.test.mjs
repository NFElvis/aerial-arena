import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {FlightControls} from '../src/controls.ts'
import {SkyCursor,steeringCue,windowSweep} from '../src/steering.ts'
import {angle,clone,create,step,toDeg,HZ,position,ahead} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {chase,glanceFrom} from '../src/chase.ts'
import {start} from '../tools/envelope/measure.mjs'
import {leadCue} from '../src/lead.ts'
import {defaults,fromSaved,saveBindings,bindingFor} from '../src/bindings.ts'

const near=(x,y,e=1e-7)=>assert.ok(Math.abs(x-y)<e,x+' ≠ '+y)
function rig(jet='falcon',speed=666){
  const s=start(jet,1500,speed),a=s.p[0],c=new FlightControls()
  c.lever=1
  const move=(x,y=0,expert=false)=>c.pointer(a,x,y,900,1,0,expert,true,1600)
  const steer=(manual=false)=>c.steer(a,manual,[0,0])
  const cue=()=>steeringCue(a,1600,900,0,false,{x:0,y:0},c.cursor)
  return {s,a,c,move,steer,cue}
}

test('普通指向 · 小幅与旧版一致，长扫分包结果相同，五机两侧都能收在目标航向',()=>{
  for(const sign of [-1,1]){
    for(const zoom of [0,.6,1]){
      const a=create(true).p[0]
      Object.assign(a,{zoom,yaw:sign*3.09})
      for(const pixels of [36,245,545,762,1190,1820]){
        const one=new SkyCursor(),split=new SkyCursor(),reference=new SkyCursor()
        reference.wide=false
        for(const c of [one,reference])c.move(a,sign*pixels,0,900,1,0,1600)
        for(let j=0;j<35;j++)split.move(a,sign*pixels/35,0,900,1,0,1600)
        near(angle(one.yaw-split.yaw),0)
        const gap=angle(a.yaw-one.yaw)*sign*toDeg
        if(pixels<=762)near(angle(one.yaw-reference.yaw),0)
        if(pixels===1820&&!zoom)assert.ok(gap>147&&gap<148)
      }
    }
    for(const id of jetIds){
      const {s,a,c,move,steer,cue}=rig(id)
      a.yaw=sign*3.09
      // Keep the velocity vector aligned when crossing the ±π seam.
      a.vz=-Math.cos(a.yaw)*a.speed;a.vx=-Math.sin(a.yaw)*a.speed
      move(sign*5000)
      near(sign*angle(a.yaw-c.cursor.yaw)*toDeg,155)
      assert.ok(Math.abs(cue().x)<=762.001)
      const target=c.cursor.yaw
      for(let t=0;t<12*HZ;t++){
        step(s,[steer(),{}])
        assert.ok(!a.respawned&&!a.returnTurn&&!a.crashed)
      }
      near(angle(a.yaw-target)*toDeg,0,.15)
    }
  }
})

test('窗口内飞行 · 中央灵敏度不变，两侧有足够行程，不因事件分组产生额外转角',()=>{
  for(const [w,h]of [[1280,720],[1920,1080],[1024,768],[3440,1440]]){
    const a=create(true).p[0]
    for(const sign of [-1,1]){
      const start=w*.5,end=start+sign*w*.48
      near(windowSweep(start+sign*88,sign*88,w,h),sign*88)
      const direct=windowSweep(end,end-start,w,h)
      let segmented=0
      for(let j=1;j<=60;j++)segmented+=windowSweep(start+(end-start)*j/60,(end-start)/60,w,h)
      near(direct,segmented)
      near(windowSweep(start,start-end,w,h),-direct)
      const cursor=new SkyCursor()
      cursor.move(a,direct,0,h,1,0,w)
      near(-sign*cursor.yaw*toDeg,155,.001)
    }
  }
})

test('长扫后放大或缩小窗口 · 轻推另一轴不会突然丢失航向，回放接管也保留目标',()=>{
  const {a,s,c,move,steer}=rig()
  move(1590)
  const desired=c.cursor.yaw
  a.zoom=1
  move(0,1)
  near(c.cursor.yaw,desired)
  c.cursor.move(a,0,1,610,1,0,980)
  near(c.cursor.yaw,desired)
  c.cursor.move(a,-1,0,610,1,0,980)
  assert.ok(angle(c.cursor.yaw-desired)>0)
  step(s,[steer(),{}])
  const resumed=new SkyCursor()
  resumed.resume(a)
  near(angle(resumed.yaw-c.cursor.yaw),0)
  near(resumed.pitch,c.cursor.pitch)
})

test('默认机动环视 · 俯仰和偏航由按键驾驶，鼠标只改镜头，释放后不回追旧指向',()=>{
  for(const key of ['pull','dive','yawLeft','yawRight']){
    const {c,a,move,steer}=rig()
    move(150)
    c.down(key,false)
    assert.ok(c.looking(false)&&!c.cursor.active)
    move(240,30)
    const action=steer()
    assert.ok(c.viewAngles(a).relative)
    assert.ok(!c.aimingAfterKeys&&action.bodyAxes&&action.skyTarget===undefined)
    assert.equal(action.up,key==='pull'?1:key==='dive'?-1:0)
    assert.equal(action.rudder,key==='yawRight'?1:key==='yawLeft'?-1:0)
    c.keys.delete(key)
    assert.equal(steer().skyTarget,undefined)
    assert.equal(c.looking(false),false)
    for(let i=0;i<120;i++)c.center(1/60,false)
    assert.deepEqual(c.look,[0,0])
    move(20)
    assert.equal(steer().skyTarget,true)
    assert.ok(!c.looking(true))
  }
})

test('关闭机动环视 · 轻碰不抢镜头，松开最后一根轴才把白圈交回，翻滚中也不沿用旧天空坐标',()=>{
  for(const pitch of ['pull','dive'])for(const yaw of ['yawLeft','yawRight']){
    const {a,s,c,move,steer,cue}=rig()
    c.maneuverLook=false
    move(-550)
    c.down(pitch,false);c.down('bankLeft',false)
    move(3,-1)
    assert.equal(c.aimingAfterKeys,false)
    assert.equal(c.looking(false),false)
    assert.deepEqual(c.viewAngles(a),[0,0])
    move(96,-23)
    c.down(yaw,false)
    for(let n=0;n<24;n++){
      const action=steer()
      assert.ok(action.bodyAxes)
      assert.equal(action.skyTarget,undefined)
      assert.equal(action.bankKey,-1)
      assert.equal(action.up,pitch==='pull'?1:-1)
      assert.equal(action.rudder,yaw==='yawLeft'?-1:1)
      assert.ok(c.aimingAfterKeys)
      near(cue().x,99);near(cue().y,-24)
      step(s,[action,{}])
    }
    c.keys.delete(pitch);assert.equal(steer().skyTarget,undefined)
    c.keys.delete(yaw);c.keys.delete('bankLeft')
    const next=steer()
    assert.equal(next.skyTarget,true)
    near(cue().x,99);near(cue().y,-24)
    assert.equal(c.aimingAfterKeys,false)
    assert.deepEqual(c.viewAngles(a),[0,0])
  }
})

test('白圈使用当前绘制姿态，连续滚转时没有一帧的滞后，也不会反写实际操纵量',()=>{
  for(const mode of [0,6]){
    const {s,a,c,steer}=rig()
    c.maneuverLook=false
    c.down('pull',false);c.down('bankLeft',false)
    c.pointer(a,168,0,720,1,0,false,mode===0,1280,mode===6)
    for(let i=0;i<75;i++){
      step(s,[steer(),{}])
      const original={...c.cursor}
      const target=c.displayCursor(a)
      const point=steeringCue(a,1280,720,mode,false,{x:0,y:0},target)
      near(point.x,168);near(point.y,0)
      assert.deepEqual({...c.cursor},original)
    }
    c.keys.clear();steer()
    assert.equal(c.displayCursor(a),c.cursor)
  }
})

test('自由环视、机动中取消与松键后立刻移鼠标互不串扰',()=>{
  const {c,move,steer,cue}=rig()
  c.maneuverLook=false
  c.down('pull',false);move(100)
  c.down('look',false);move(-110)
  assert.ok(c.viewAngles(create(true).p[0]).relative)
  c.keys.delete('look')
  c.keys.delete('pull')
  move(7);steer()
  near(cue().x,107)
  c.down('yawLeft',false);move(154)
  c.down('centerAim',false)
  move(804);c.keys.delete('centerAim');c.keys.delete('yawLeft')
  assert.equal(steer().skyTarget,undefined)
  assert.ok(!c.aimingAfterKeys&&!c.cursor.active)
  move(10);near(cue().x,10)
  c.clear();assert.equal(c.cursor.active,false)
})

test('专家杆位 · 轻碰不漂移，持续操控、反向、键盘优先与独立回中',()=>{
  const {c,move,steer}=rig()
  move(2,-2,true)
  near(steer(true).right,0)
  move(47,-24,true)
  const r=steer(true)
  assert.ok(r.right>r.up&&r.up>0)
  for(let t=0;t<180;t++)assert.deepEqual(steer(true),r)
  c.down('bankLeft',true);c.down('dive',true)
  assert.equal(steer(true).right,-1);assert.equal(steer(true).up,-1)
  c.keys.delete('bankLeft');c.keys.delete('dive')
  c.down('look',true);move(-44,84,true);c.keys.delete('look')
  assert.deepEqual(steer(true),r)
  move(980,-740,true)
  near(Math.hypot(...c.direct),1)
  near(Math.hypot(...c.stick),1)
  c.down('centerAim',true);move(66,66,true)
  c.keys.delete('centerAim')
  const idle=steer(true)
  assert.equal(idle.manual,true);assert.equal(idle.level,false)
  near(idle.up,0);near(idle.right,0);near(idle.lever,1)
  move(-20,40,true);assert.ok(steer(true).right<0)
  c.clear()
  assert.deepEqual(c.stick,[0,0])
})

test('旧键位自定义不会被中键覆盖，自动回中模式沿用原响应',()=>{
  const {c,move,steer}=rig()
  const old={...defaults(),look:'Mouse1',fire:'KeyU'}
  delete old.centerAim
  const fresh=fromSaved(JSON.stringify({...old,layoutVersion:5}))
  assert.equal(fresh.look,'Mouse1')
  assert.equal(fresh.fire,'KeyU')
  assert.equal(bindingFor(fresh,fresh.centerAim,false),'centerAim')
  assert.deepEqual(fromSaved(saveBindings(fresh)),fresh)
  assert.equal(bindingFor(defaults(),'Mouse1',false),'centerAim')
  assert.equal(bindingFor(defaults(),'Mouse1',true),undefined)
  c.springStick=true;move(32,-16,true)
  near(steer(true).right,.576)
  for(let n=1;n<30;n++)steer(true)
  near(steer(true).right,.576*.89**30)
})

test('真实镜头投影 · 环视能看见目标和预瞄点时保留提前量，后视与非飞行镜头不补假标',()=>{
  const s=create(false,0,{map:'coast'}),[a,b]=s.p
  Object.assign(a,{x:0,y:1600,z:450,yaw:0})
  Object.assign(b,{x:0,y:1600,z:-60,yaw:0,vx:45,vy:0,vz:0})
  const before=clone(s)
  const view=(dx,seat=false)=>{
    const cam=new PerspectiveCamera(56,16/9,.35,48000)
    chase(cam,a,0,1,false,seat,seat)
    glanceFrom(cam,a,[dx,0],seat)
    cam.updateMatrixWorld();cam.updateProjectionMatrix()
    return {glance:true,pilotSight:true,width:1280,height:720,project(p){
      const v=p.project(cam)
      return {x:(1+v.x)*640,y:(1-v.y)*360,back:v.z>1||v.z<0}
    }}
  }
  for(const mode of [0,3,6]){
    const v=view(.16,mode===6)
    const c=leadCue(a,b,v,mode,false)
    assert.ok(c&&c.mark.x>c.target.x)
    assert.equal(leadCue(a,b,v,mode,true),undefined)
    assert.equal(leadCue(a,b,{...v,pilotSight:false},mode,false),undefined)
    assert.equal(leadCue(a,b,v,2,false),undefined)
    assert.equal(leadCue(a,b,view(Math.PI),mode,false),undefined)
    assert.equal(leadCue(a,{...b,z:910},view(Math.PI),mode,false),undefined)
    assert.equal(leadCue(a,{...b,z:-3000},v,mode,false),undefined)
    assert.equal(leadCue(a,{...b,life:0},v,mode,false),undefined)
    assert.ok(v.project(position(a).addScaledVector(ahead(a),2000)).x>640)
  }
  assert.deepEqual(s,before)
})

test('机动环视 · 一像素碰动或来回抖动不固定天空，累积净移动后才环视',()=>{
  for(const key of ['pull','dive','yawLeft','yawRight']){
    const {s,a,c,move,steer}=rig()
    c.down(key,false)
    for(let i=0;i<36;i++){
      move(i%2?-1:1,0)
      step(s,[steer(),{}]);c.center(1/HZ,false)
      assert.deepEqual(c.viewAngles(a),[0,0])
    }
    // 900 × .008 = 7.2 pixels. Overlapping pitch and rudder must not reset the sum.
    move(3);c.down(key==='pull'?'yawRight':'pull',false);move(4)
    assert.deepEqual(c.viewAngles(a),[0,0])
    move(1)
    assert.ok(c.viewAngles(a).relative)
    near(c.look[0],-.8*3.95/900)
    move(1)
    near(c.look[0],-1.8*3.95/900)
    c.clear()
    assert.deepEqual(c.viewAngles(a),[0,0])
  }
})

test('机动环视 · 斜拖和分包消耗一次起步距离，显式环视不设门槛',()=>{
  const one=rig(),chunks=rig()
  for(const r of [one,chunks])r.c.down('dive',false)
  one.move(12,-16)
  for(let n=0;n<4;n++)chunks.move(3,-4)
  near(one.c.look[0],chunks.c.look[0]);near(one.c.look[1],chunks.c.look[1])
  assert.ok(one.c.look[0]<0&&one.c.look[1]<0)
  for(const how of ['before','after','touch']){
    const {c,a,move}=rig()
    if(how==='before')c.down('look',false)
    if(how==='touch')c.touchLook=true
    c.down('pull',false)
    if(how==='after')c.down('look',false)
    move(1)
    assert.ok(c.viewAngles(a).relative,how)
    near(c.look[0],-3.95/900)
  }
  const {c,a,move}=rig()
  c.down('look',false);c.down('pull',false);c.keys.delete('look')
  move(1)
  assert.deepEqual(c.viewAngles(a),[0,0])
  c.clear();c.down('pull',true);move(20,0,true)
  assert.equal(c.looking(true),false)
  assert.ok(c.stick[0]>0)
})
