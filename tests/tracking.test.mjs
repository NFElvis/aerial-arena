import {test} from 'node:test'
import assert from 'node:assert/strict'
import {angle,clone,create,HZ,step,toDeg} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {flyTour,trackingCue} from '../src/tour.ts'
import {reversal} from '../tools/flight-lab.mjs'
import {corner,series,sweep,traceEight} from '../tools/tracking.mjs'

const free=()=>create(true,0,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
test('隼影松手后十字与白圈持续靠拢，直接横拉不再弹开几十像素',()=>{
  for(const speed of [135,185,320])for(const steps of [1,9,24])for(const x of [160,250,400,540]){
    const a=sweep(x,0,speed,steps),b=sweep(-x,0,speed,steps)
    for(const r of [a,b]){
      assert.ok(r.reboundPx<1&&r.settle4px!==null&&r.wrong<.05,JSON.stringify(r))
      assert.ok(r.cross<(speed===135?2.5:1),JSON.stringify(r))
    }
    assert.equal(a.settle4px,b.settle4px)
  }
  assert.ok((sweep(250).settle4px??Infinity)<1.5)
  assert.ok((sweep(40).settle4px??Infinity)<.55)
})

test('隼影同时斜下拉，第一段运动同时跟随两轴，运动中不反向抬头或向另一侧甩',()=>{
  for(const speed of [135,185,320])for(const sign of [-1,1])for(const [x,y] of [[250,100],[320,210],[210,210]]){
    const r=sweep(sign*x,y,speed)
    const why=JSON.stringify(r)
    assert.ok(r.right*sign>1&&r.down>1&&r.wrong<.12,why)
    assert.ok(r.cross<2&&r.reboundPx<3&&r.settle4px!==null,why)
  }
})

test('左右连续四次反打都有响应，机头先动，航迹保留惯性，松手后能收住',()=>{
  for(const speed of [135,185,320]){
    for(const dx of [-240,-160,160,240]){
      const r=series(dx,42,speed)
      assert.ok(r.responses.every(t=>t!==null&&t<=.2),JSON.stringify(r))
      assert.ok(r.retreat<.3&&r.pitchDrift<1.3&&r.endPx<.25,JSON.stringify(r))
    }
    const r=reversal('realistic','falcon',speed)
    assert.ok(r.nose<=.18&&r.path-r.nose>.3&&r.early<.35,JSON.stringify(r))
  }
})

test('连续画八字不依赖停手后回正，小幅跟踪避免大幅压翼',()=>{
  const fine=traceEight(20,8,2)
  assert.ok(fine.meanPx<10&&fine.bank<.6,JSON.stringify(fine))
  for(const r of [traceEight(),traceEight(160,50,7)]){
    assert.ok(r.meanPx<28&&r.peakPx<50&&r.bank<110,JSON.stringify(r))
  }
})

test('先压翼再朝下转可倒飞，直线下压、轻推与迟来的第二次指向不会触发额外滚转',()=>{
  for(const speed of [135,185,320]){
    const r=corner(250,320,speed)
    assert.deepEqual(corner(-250,320,speed),{...r,dx:-250})
    assert.ok(r.entry>70&&r.peak>155&&r.travel<285&&r.retreatPx<1,JSON.stringify(r))
    assert.ok(r.settle4px!==null&&r.settle4px<2.5,JSON.stringify(r))
    if(speed<300)assert.ok(r.inverted>.75&&r.down1>30&&r.late<4,JSON.stringify(r))
    assert.ok(corner(0,320,speed).peak<.1)
    assert.ok(corner(250,25,speed).peak<108)
  }
  assert.ok(corner(250,320,185,90).peak<30)
  const r=reversal('realistic','falcon',185)
  assert.ok(r.nose<=.1&&r.path>.4&&r.path<.57,JSON.stringify(r))
})

test('连续转向演示越过倒飞仍沿同侧滚转，回放接管能续接白圈，改平与键盘能立即打断',()=>{
  const clip=flyTour('bank',{})
  assert.deepEqual(clip.keys,['right','recover','left','cross'])
  assert.equal(clip.frames.length,12*HZ+1)
  assert.equal(trackingCue(74,true),'向下拉')
  assert.ok(clip.frames.every(f=>f.p[0].y>850&&!f.p[0].lowAssist))
  const at=i=>clip.frames[i].p[0]
  assert.ok(at(125).bank*toDeg< -170&&at(125).cursorArc===1)
  assert.ok(at(480).bank>2&&at(510).bank< -2&&at(510).cursorArc===-1)
  for(let i=480;i<505;i++){
    const d=angle(at(i+1).bank-at(i).bank)*toDeg
    assert.ok(d>0&&d<3.5,'左滚中断 '+i+' '+d)
    assert.ok(Math.abs(at(i+1).cameraBank-at(i).cameraBank)<.03)
  }
  const frame=clip.frames[485],before=clone(frame)
  const fork=clone(frame),a=fork.p[0],c=new FlightControls()
  c.cursor.resume(a)
  for(let i=486;i<=565;i++){
    step(fork,[c.steer(a,false,[0,0]),{}])
    for(const k of ['pitch','yaw','bank','lookX','lookY','speed','cursorArc'])
      assert.ok(Math.abs(a[k]-at(i)[k])<1e-8,k+' '+i)
  }
  for(const key of ['level','pull','bankRight']){
    const takeover=clone(frame),pilot=takeover.p[0],input=new FlightControls()
    input.cursor.resume(pilot);input.down(key,false)
    step(takeover,[input.steer(pilot,false,[0,0]),{}])
    assert.equal(pilot.cursorArc,0)
    assert.ok(Math.abs(angle(pilot.bank-frame.p[0].bank))<.07)
  }
  const low=clone(frame),pilot=low.p[0]
  pilot.y=35
  c.cursor.resume(pilot)
  step(low,[c.steer(pilot,false,[0,0]),{}])
  assert.ok(pilot.lowAssist&&!pilot.cursorArc)
  assert.deepEqual(frame,before)
})

test('T 缓转在指向辅助下保留相同目标，限制大幅动作的实际负荷，轻推不变',()=>{
  function run(dx,ease){
    const s=free(),a=s.p[0],c=new FlightControls()
    c.pointer(a,dx,0,720,1,0,false,true,1280)
    if(ease)c.down('ease',false)
    let peak=0
    for(let i=0;i<90;i++){
      step(s,[c.steer(a,false,[0,0]),{}])
      peak=Math.max(peak,a.normalG)
    }
    return {peak,speed:a.speed,goal:c.cursor.yaw}
  }
  const eased=run(540,true),hard=run(540,false)
  assert.equal(eased.goal,hard.goal)
  assert.ok(eased.peak<hard.peak-1&&eased.speed>hard.speed)
  assert.deepEqual(run(12,true),run(12,false))
})

test('鼠标试飞使用真实输入，章节、松手、接管快照和原始航迹一致',()=>{
  const clip=flyTour('tracking',{})
  assert.equal(clip.frames.length,17*HZ+1)
  assert.deepEqual(clip.keys,['sweep','diagonal','reverse','fine'])
  assert.equal(trackingCue(31),'向右拉')
  assert.equal(trackingCue(40),'鼠标静止')
  assert.equal(trackingCue(211),'右下斜拉')
  assert.equal(trackingCue(553),'向左拉')
  const frame=clip.frames[240],a=frame.p[0],fork=clone(frame),other=clone(frame)
  const saved=clone(frame)
  assert.ok(a.lookX>0&&a.lookY<0&&a.bank<-.5)
  assert.ok(clip.frames.every(f=>f.p[0].y>600&&f.p[0].realistic&&f.p[0].jet==='falcon'))
  assert.ok(Math.abs(angle(clip.frames[119].p[0].lookX))*toDeg<.1)
  for(let i=0;i<30;i++){
    step(fork,[{lever:0},{}])
    step(other,[{lever:0},{}])
  }
  assert.deepEqual(fork,other)
  assert.deepEqual(frame,saved)
  assert.notEqual(fork.p[0].pitch,clip.frames[270].p[0].pitch)
})

test('隼影先横拉再下压，隔一帧操作的峰值侧倾连续，轻推保持正飞',()=>{
  for(const speed of [135,185,320])for(const [x,y] of [[117,78],[245,156],[250,320]]){
    let previous
    for(let lag=10;lag<=105;lag++){
      const r=corner(x,y,speed,lag)
      const why=JSON.stringify({speed,x,y,lag,previous,peak:r.peak})
      if(y<200)assert.ok(r.peak<90,why)
      if(previous!==undefined)assert.ok(Math.abs(r.peak-previous)<(y<200?5:15),why)
      previous=r.peak
    }
  }
})

test('第二笔下压后横向已经对准，松鼠标数秒不会补滚半圈',()=>{
  for(const v of [135,185,250,320])for(const lag of [48,60,66,72,76,82]){
    const r=corner(250,320,v,lag)
    assert.deepEqual(corner(-250,320,v,lag),{...r,dx:-250})
    assert.ok(r.late<4&&r.retreatPx<2&&r.settle4px!==null,JSON.stringify(r))
  }
})

test('隼影单次斜拉和连续画八字沿用 0.22.2 的跟随节奏和侧倾幅度',()=>{
  // Reference values from 30495f8. Allow one tick of settling time.
  for(const sign of [-1,1]){
    for(const [x,y,speed,seconds] of [[250,100,185,1.183],[320,210,320,2.183]]){
      const r=sweep(sign*x,y,speed)
      assert.ok(r.settle4px!==null&&Math.abs(r.settle4px-seconds)<1.1/HZ,JSON.stringify(r))
    }
  }
  const eight=traceEight(160,50,7)
  assert.ok(Math.abs(eight.bank-109.378)<.5&&Math.abs(eight.meanPx-16.838)<.2,JSON.stringify(eight))
})
