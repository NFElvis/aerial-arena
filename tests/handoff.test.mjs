import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {create,step,clone,angle,HZ} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {fitReturningCue} from '../src/steering.ts'
import {sightReturning,centerFraction} from '../src/chase.ts'
import {corner,series} from '../tools/tracking.mjs'
import {repeat} from '../tools/full-power.mjs'
import {returnToMouse,reverseAfterDrop,viewReturn,mountReview,mountReturn} from '../tools/handoff-review.mjs'
import {mountRest} from '../src/ride.ts'
import {handlingHint} from '../src/flight.ts'
import {flyTour,flightRoute,handoffCue} from '../src/tour.ts'

const free=()=>create(true,0,{physics:'realistic',blue:{jet:'falcon'}})

test('键鼠试飞是连续满油门飞行，从倒飞、松键和新指向各自接管都能延续姿态',()=>{
  const {frames,keys,chapters}=flyTour(flightRoute('handoff'),{})
  assert.deepEqual(keys,['turn','cross','keys','quick'])
  assert.equal(chapters.length,4)
  assert.equal(frames.length,17*HZ+1)
  const plane=i=>frames[i].p[0]
  assert.ok(frames.every(({p:[a],free,tick},i)=>tick===i&&free&&a.realistic&&a.jet==='falcon'&&a.lever===1&&
    !a.respawned&&!a.lowAssist&&!a.returnTurn&&!a.returnDive&&a.y>1000&&a.life===100))
  assert.match(handoffCue(502),/W 下压/)
  assert.match(handoffCue(503),/松开 W/)
  assert.match(handoffCue(673),/S 拉起/)
  assert.ok(plane(281).bank>2.6&&plane(289).bank< -2.6)
  assert.ok(plane(820).speed>240&&plane(820).bank< -1.4&&plane(860).bank>.2)
  assert.ok(Math.abs(plane(1020).pitch)<.04)
  for(const start of [286,502,508,673,680,870]){
    const f=clone(frames[start]),a=f.p[0],c=new FlightControls()
    c.cursor.resume(a);c.resumePower(a)
    assert.equal(c.cursor.active,![502,673].includes(start))
    if(!c.cursor.active)c.pointer(a,65,0,720,1,0,false)
    for(let i=1;i<=31;i++){
      const before=a.bank
      step(f,[c.steer(a,false,[0,0]),{}])
      assert.ok(a.mouseAim&&a.lever===1&&Math.abs(angle(a.bank-before))<.069)
      if(start===502||start===673)continue
      const original=plane(start+i)
      for(const k of ['x','y','z','yaw','bank','pitch','cameraBank','camLift','camSlide','camForce'])
        assert.ok(Math.abs(a[k]-original[k])<1e-7,[start,i,k,a[k],original[k]].join(' '))
    }
  }
})

test('反打回到平翼时镜头不往原弯内回摆，机翼带载的倾角和镜像仍保留',()=>{
  const r=mountReview()
  assert.equal(r.n,126)
  assert.ok(r.level>=70&&r.seam>20&&r.n===r.level+r.seam)
  assert.ok(r.maxLevel<.5&&r.maxRetreat<.1&&r.maxStep<.78,JSON.stringify(r))
  for(const speed of [135,185,260,320]){
    assert.deepEqual(mountReturn(speed,-360,220,-.65),mountReturn(speed,360,220,.65))
    assert.ok(mountReturn(speed).peak>6)
  }
})

test('镜头受力与运动解耦，双向细调只在键盘推杆后的反向大幅修正借用脚舵',()=>{
  const s=free(),a=s.p[0],c=new FlightControls()
  c.pointer(a,-260,0,720,1,0,false)
  for(let i=0;i<24;i++)step(s,[c.steer(a,false,[0,0]),{}])
  assert.equal(a.pedal,0)
  c.down('dive',false)
  for(let i=0;i<46;i++)step(s,[c.steer(a,false,[0,0]),{}])
  c.keys.clear()
  c.pointer(a,143,0,720,1,0,false)
  const fresh=clone(s),b=fresh.p[0]
  Object.assign(b,mountRest)
  let max=0
  for(let i=0;i<153;i++){
    const action=c.steer(a,false,[0,0])
    step(s,[action,{}]);step(fresh,[action,{}])
    max=Math.max(max,a.pedal)
    assert.deepEqual({...a,...mountRest},{...b,...mountRest})
  }
  assert.ok(max>.05&&max<=1&&a.pedal===0)
})

test('低速带坡度下压后松键，完好和单翼受损均能收住，损伤仍有操控代价',()=>{
  for(const v of [116,135])for(const side of [-1,1]){
    const run=w=>returnToMouse(v,-side*260,'dive',54,side*90,0,0,2370,
      {wing:w*.5,port:side===1?w:0,starboard:side===-1?w:0})
    const normal=run(0),broken=run(1)
    for(const r of [normal,broken])assert.ok(r.turn<=3&&r.rebound<26&&r.settle!==null&&r.wrong<2&&!r.protection,JSON.stringify(r))
    assert.ok(broken.settle>normal.settle+.3)
  }
})

test('速度带只在相应操控受限时提示原因，滚转、低速和高速均让位于安全接管',()=>{
  const a=free().p[0]
  Object.assign(a,{port:.78,wing:.39})
  assert.equal(handlingHint(a),'')
  a.rollInput=.78
  assert.match(handlingHint(a),/左翼/)
  Object.assign(a,{port:0,wing:0,tail:.85,rollInput:0,rudder:.6})
  assert.match(handlingHint(a),/尾翼/)
  Object.assign(a,{tail:0,speed:290,load:.91,bank:1.23,sustained:.21})
  assert.match(handlingHint(a),/高速/)
  Object.assign(a,{speed:124,alpha:.21,speedRate:-7,lowEnergy:true})
  assert.match(handlingHint(a),/低速/)
  a.lowAssist=true
  assert.equal(handlingHint(a),'')
  a.lowAssist=false;a.returnTurn=-1
  assert.equal(handlingHint(a),'')
})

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

test('第二次斜下反打能脱离原来的坡度限制，低速中途加深也不会先弹开',()=>{
  const cases=[
    [202,58,513,155,-399,298,48,6],[188,22,313,161,-547,277,14,4],
    [188,70,467,162,-458,282,17,3],[174,24,90,384,-296,268,48,17],
    [166,27,221,163,-523,298,8,6],[170,9,185,150,-445,279,29,6],
    [151,24,316,177,-236,285,73,17],[143,64,166,196,-243,287,51,15],
    [129,16,127,259,-360,299,77,13],[120,44,95,272,-95,77,55,11]
  ]
  for(const [v,gap,x,y,back,by,lag,samples] of cases){
    const r=reverseAfterDrop(v,gap,x,y,back,by,lag,samples)
    assert.deepEqual(reverseAfterDrop(v,gap,-x,y,-back,by,lag,samples),r)
    assert.ok(!r.protection&&r.settle!==null&&r.settle<4.8&&r.rebound<8&&r.travel<345,JSON.stringify(r))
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
