import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {create,step,clone,angle,HZ} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {fitReturningCue} from '../src/steering.ts'
import {sightReturning,centerFraction} from '../src/chase.ts'
import {corner,series} from '../tools/tracking.mjs'
import {repeat} from '../tools/full-power.mjs'
import {returnToMouse,reverseAfterDrop,viewReturn} from '../tools/handoff-review.mjs'

const free=()=>create(true,0,{physics:'realistic',blue:{jet:'falcon'}})

test('横拉后中等下压不在接近目标时弹开，紧接深拉也会及时收杆',()=>{
  for(const sign of [-1,1])for(const speed of [135,185,250,320]){
    for(const lag of [10,14,23,44,50,72]){
      const middle=corner(sign*250,210,speed,lag)
      assert.ok(middle.retreatPx<3&&middle.settle4px!==null,JSON.stringify(middle))
      for(const dy of [320,450]){
        const r=corner(sign*250,dy,speed,lag)
        assert.ok(r.late<7&&r.settle4px!==null&&r.settle4px<3.6,JSON.stringify(r))
      }
    }
    assert.ok(corner(sign*90,320,speed,14).peak<100)
  }
})

test('倒飞接反打转过接缝后不重复追上一圈，朝上和继续下拉都能重新对准',()=>{
  const cases=[
    [185,68,380,320,-540,270,70],[135,18,250,320,-220,-140,42],
    [250,18,380,320,-540,-270,13],[135,90,380,320,-540,270,70],
    [135,12,245,200,-300,210,42],[320,22,250,320,-400,0,42]
  ]
  for(const [v,gap,x,y,back,by,lag] of cases){
    const r=reverseAfterDrop(v,gap,x,y,back,by,lag)
    assert.deepEqual(reverseAfterDrop(v,gap,-x,y,-back,by,lag),r)
    assert.ok(!r.protection&&r.travel<355&&r.settle!==null,JSON.stringify(r))
  }
})

test('高速横向反打保留航迹惯性，机头反转五度和上下偏移同时受限',()=>{
  for(const direction of [-1,1]){
    const r=repeat(1152,160,72,direction)
    assert.ok(r.five.every(v=>v!==null&&v>.16&&v<=.62),JSON.stringify(r))
    assert.ok(series(160*direction,42,320).pitchDrift<1)
  }
})

test('方向键和滚转键按下松开都在一帧内也有响应，松键后的新指向优先',()=>{
  const a=free().p[0]
  for(const [key,axis,value] of [['pull','up',1],['dive','up',-1],['yawRight','rudder',1],
    ['yawLeft','rudder',-1],['bankLeft','bankKey',-1],['bankRight','bankKey',1]]){
    const c=new FlightControls()
    c.down(key,false);c.keys.delete(key)
    const action=c.steer(a,false,[0,0])
    assert.equal(action[axis],value)
    assert.equal(action.bodyAxes,axis!=='bankKey')
    assert.equal(c.steer(a,false,[0,0])[axis],0)
    c.down(key,false);c.clear()
    assert.equal(c.steer(a,false,[0,0])[axis],0)
  }
  const c=new FlightControls()
  c.down('pull',false);c.keys.clear()
  c.pointer(a,75,0,720,1,0,false)
  const cmd=c.steer(a,false,[0,0])
  assert.ok(cmd.cursorX>0&&cmd.cursorY===0&&!cmd.bodyAxes)
})

test('松开 W/S/Q/E 后第一次反向细调不再被上一段滚转拉走，受控姿态可继续复制',()=>{
  for(const sign of [-1,1])for(const v of [135,185,320]){
    for(const key of ['pull','dive','yawLeft','yawRight']){
      const r=returnToMouse(v,sign*260,key,54,-sign*25)
      assert.ok(r.turn!==null&&r.turn<=7&&r.wrong<2.2&&r.rebound<30&&!r.protection,JSON.stringify(r))
    }
  }
  const s=free(),a=s.p[0],c=new FlightControls()
  c.down('dive',false)
  for(let i=0;i<18;i++)step(s,[c.steer(a,false,[0,0]),{}])
  c.keys.clear()
  c.pointer(a,91,-11,720,1,0,false)
  for(let i=0;i<6;i++)step(s,[c.steer(a,false,[0,0]),{}])
  assert.ok(a.directAge>0&&a.directAge<.2)
  const copy=clone(s),d=new FlightControls()
  d.cursor.resume(copy.p[0])
  for(let i=0;i<HZ;i++){
    const u=c.steer(a,false,[0,0]),v=d.steer(copy.p[0],false,[0,0])
    assert.ok(Math.abs(angle(u.cursorX-v.cursorX))<1e-9)
    step(s,[u,{}]);step(copy,[v,{}])
    for(const key of ['x','y','z','yaw','bank','speed','directAge'])
      assert.ok(Math.abs(a[key]-copy.p[0][key])<1e-7,key)
  }
})

test('松开环视后指向提示按视野恢复，30、60、144 Hz 下回正轨迹一致',()=>{
  const cam=new PerspectiveCamera(56,16/9)
  assert.equal(sightReturning([.03,0],cam),false)
  for(const hz of [30,60,144]){
    assert.equal(viewReturn('pull',30,0,hz).frame,1)
    const medium=viewReturn('pull',180,60,hz),rear=viewReturn('dive',520,0,hz)
    assert.ok(medium.sight<=.11&&medium.sight<medium.center)
    assert.ok(rear.sight<=.29&&rear.sight>.15&&rear.sight<rear.center)
    let r=2.53
    for(let i=0;i<hz;i++)r*=centerFraction(r,.26/hz,true)
    assert.ok(Math.abs(r-2.53*centerFraction(2.53,.26,true))<1e-10)
  }
  for(const x of [-1,1])for(const y of [-1,1]){
    const nose={x:640+x*110,y:300+y*90},point={x:nose.x+x*600,y:nose.y+y*300}
    fitReturningCue(point,nose,1280,720)
    assert.ok(point.x>=21&&point.x<=1259&&point.y>=27&&point.y<=689)
    assert.ok(Math.abs(point.x-nose.x-2*x*y*(point.y-nose.y))<1e-8)
  }
})
