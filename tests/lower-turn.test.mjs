import test from 'node:test'
import assert from 'node:assert/strict'
import {clone,create,angle,step,HZ,toDeg} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {FlightControls} from '../src/controls.ts'
import {steeringCue} from '../src/steering.ts'
import {clockCue,flightRoute,flyTour} from '../src/tour.ts'
import {lowerTurn} from '../tools/lower-turn.mjs'

test('中幅直拉到五点或七点不在半程卸掉倾角，满油门也能收进四像素',()=>{
  for(const speed of [135,185,278,320])for(const side of [1,-1])for(const first of [1,9,24]){
    const r=lowerTurn({speed,side,first,lever:1,x:85})
    const why=JSON.stringify(r)
    assert.ok(r.exit70!==null&&r.exit70<=.2&&!r.guarded&&!r.through,why)
    assert.ok(r.settle4px!==null&&r.settle4px<1.8&&r.rebound<3,why)
    if(speed===278&&first===9)assert.ok(r.settle4px<1.3,why)
  }
  for(const [x,y] of [[20,35],[0,180],[160,5]]){
    const s=create(true,0,{physics:'realistic'}),c=new FlightControls(),a=s.p[0]
    c.pointer(a,x,y,720,1,0,false,true,1280)
    for(let t=0;t<95;t++){
      step(s,[c.steer(a,false,[0,0]),{}])
      assert.equal(a.cursorDiagonal,0)
    }
  }
})
test('高速斜拉试飞可从中途接管，反打、按键和低空保护会放弃之前的转向',()=>{
  const {frames,keys}=flyTour('diagonal',{})
  assert.deepEqual(keys,['five','seven','reverse'])
  assert.ok(frames.every(f=>!f.p[0].lowAssist&&!f.p[0].respawned))
  assert.ok(frames[87].p[0].bank< -2&&frames[387].p[0].bank>2)
  const s=clone(frames[66]),a=s.p[0],c=new FlightControls()
  c.cursor.resume(a);c.lever=a.lever
  assert.ok(a.cursorDiagonal>.9)
  for(let i=67;i<103;i++){
    step(s,[c.steer(a,false,[0,0]),{}])
    assert.ok(Math.abs(a.bank-frames[i].p[0].bank)<1e-9)
  }
  assert.equal(frames[682].p[0].cursorDiagonal,0)
  for(const option of ['level','floor']){
    const fork=clone(frames[66]),p=fork.p[0],keys=new FlightControls()
    keys.cursor.resume(p)
    if(option==='floor')p.y=14
    else keys.down('level',false)
    step(fork,[keys.steer(p,false,[0,0]),{}])
    assert.equal(p.cursorDiagonal,0)
  }
})

test('一笔斜下不回弹，五点和七点互为镜像，不多翻一圈',()=>{
  for(const speed of [135,185,320])for(const x of [70,105,135,160,185]){
    const right=lowerTurn({x,speed}),left=lowerTurn({x,speed,side:-1})
    assert.deepEqual(left,{...right,side:-1})
    const why=JSON.stringify(right)
    assert.ok(!right.guarded&&right.through===null&&right.peak<155,why)
    assert.ok(right.rebound<2&&right.lift<.2&&right.settle4px!==null&&right.settle4px<2.5,why)
    assert.ok(right.late<1&&right.endPx<.15,why)
  }
})

test('五点横扫至七点时右滚到底，镜像左滚，过倒飞前不折返',()=>{
  for(const side of [-1,1])for(const lag of [16,40,53,56,68,72])for(const swipe of ['clock','fixed']){
    const r=lowerTurn({side,lag,swipe}),why=JSON.stringify(r)
    assert.ok(!r.guarded&&r.through!==null&&r.through<70,why)
    assert.ok(r.roll20>10&&r.back<1&&r.peak<370&&r.travel<360,why)
    assert.ok(r.endPx<.25&&r.rebound<3&&r.late<1,why)
  }
})

test('短促、慢拖、间隔上报和带抖动的横移都保留转向，五机共用手势',()=>{
  for(const jet of ['falcon','wisp','raven','volt','orca'])for(const side of [-1,1]){
    for(const opts of [{first:1,second:1},{interval:2,second:19},{interval:4,first:20,second:30,ease:.65,wobble:2}]){
      const r=lowerTurn({jet,side,lag:40,...opts}),why=JSON.stringify(r)
      assert.ok(!r.guarded&&r.through!==null&&r.back<3&&r.travel<360,why)
      assert.ok(r.rebound<6&&r.endPx<.25,why)
    }
  }
  for(const side of [-1,1])for(const speed of [285,320]){
    const r=lowerTurn({side,speed,x:105,lag:51,second:30,ease:.65})
    assert.ok(r.through&&r.back<3,JSON.stringify(r))
  }
  const late=lowerTurn({x:160,speed:135,lag:72,second:32})
  assert.ok(late.through&&late.back<3,JSON.stringify(late))
})

test('微调、没过中线、向上改向、平飞反打和收稳后横拉都不启动下半圈',()=>{
  for(const side of [-1,1]){
    const base=lowerTurn({side,lag:40,dx:0})
    for(const dx of [-1,-4,-8]){
      const tap=lowerTurn({side,lag:40,dx,second:1})
      assert.ok(tap.peak<=base.peak+1&&!tap.through,JSON.stringify(tap))
    }
    for(const opt of [{dx:-60},{dx:-100},{y:0},{y:-125},{dy:-315},{lag:110}]){
      const r=lowerTurn({side,lag:40,dx:-320,...opt})
      assert.ok(!r.through&&r.peak<160&&r.endPx<.2,JSON.stringify(r))
    }
  }
})

test('默认高度满油门，窗口、宽屏与放大瞄准均按实际白圈位置横扫',()=>{
  for(const [width,height] of [[960,540],[1280,720],[1920,1080],[3440,1440]]){
    for(const speed of [185,280])for(const zoom of [0,1]){
      const s=create(true,0,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
      const a=s.p[0],c=new FlightControls()
      c.lever=a.throttle=a.lever=1
      a.zoom=zoom;a.speed=speed;trimStart(a)
      const read=()=>steeringCue(a,width,height,0,false,{x:0,y:0},c.cursor)
      let horizontal=0,peak=0,roll=0
      for(let t=0;t<195;t++){
        if(t===40){
          const {x,y}=read()
          assert.ok(x>0&&y>0&&Math.abs(Math.atan2(x,y)*toDeg-30)<4)
          horizontal=-(x+y/Math.sqrt(3))
        }
        const dx=160*height/720
        if(t<9)c.pointer(a,dx/9,dx*Math.sqrt(3)/9,height,1,0,false,true,width)
        else if(t>=40&&t<49)c.pointer(a,horizontal/9,0,height,1,0,false,true,width)
        const before=a.bank
        step(s,[{...c.steer(a,false,[0,0]),zoom:!!zoom},{}])
        assert.ok(!a.lowAssist&&!a.respawned&&a.lever===1)
        roll+=angle(before-a.bank)*toDeg
        if(t===39)peak=roll
        if(t>=40&&peak<180){
          peak=Math.max(peak,roll)
          assert.ok(peak-roll<5)
        }
      }
      const end=read()
      assert.ok(peak>=180&&Math.hypot(end.x,end.y)<1)
    }
  }
})

const {frames,keys,chapters}=flyTour(flightRoute('clock'),{})
const plane=i=>frames[i].p[0]
function takeover(t){
  const s=clone(frames[t]),a=s.p[0],c=new FlightControls()
  c.cursor.resume(a);c.resumePower(a)
  return {s,a,c,tick:()=>step(s,[c.steer(a,false,[0,0]),{}])}
}

test('连续试飞在白圈处于五点和七点时横移，倒飞过渡时保持滚向和镜头连续',()=>{
  assert.deepEqual(keys,['five','clockwise','counter'])
  assert.deepEqual(chapters,[0,360,720])
  assert.equal(frames.length,18*HZ+1)
  assert.ok(frames.every((s,i)=>s.tick===i&&s.free&&s.p[0].realistic&&!s.p[0].lowAssist&&
    !s.p[0].respawned&&!s.p[0].returnTurn&&!s.p[0].returnDive&&s.p[0].y>1650))
  for(const [start,side] of [[430,1],[790,-1]]){
    for(const [t,dir] of [[start,side],[start+9,-side]]){
      const {x,y}=steeringCue(plane(t),1280,720,0,false,{x:0,y:0})
      assert.ok(y>165&&Math.abs(Math.atan2(x*dir,y)*toDeg-30)<2,t+' '+x+'/'+y)
    }
    assert.ok(-side*plane(start).bank>1.48&&side*plane(start+40).bank>2.5)
    for(let t=start;t<start+43;t++){
      const a=plane(t),b=plane(t+1)
      const roll=side*angle(a.bank-b.bank)*toDeg
      assert.ok(roll>0&&roll<3.5&&Math.abs(a.cameraBank-b.cameraBank)<.03,t+' '+roll)
      assert.ok(clockCue(t,a.rollVelocity).endsWith(side>0?'顺时针':'逆时针'))
    }
  }
})

test('下半圈中途接手能延续手势，松开鼠标后同一帧可复现相同轨迹',()=>{
  for(const start of [439,455,462,799,815,822]){
    const before=clone(frames[start]),{a,tick}=takeover(start)
    assert.ok(a.cursorPass)
    for(let t=start+1;t<=start+88;t++){
      tick()
      for(const k of ['x','y','z','pitch','yaw','bank','cursorPass','cursorSweep','lookX','lookY','cameraBank'])
        assert.ok(Math.abs(a[k]-plane(t)[k])<1e-7,k+' '+t)
    }
    assert.deepEqual(frames[start],before)
  }
})

test('改向、键盘、保护和相对指令可以打断横扫，切换时姿态不跳变',()=>{
  for(const [start,side] of [[439,1],[799,-1]]){
    for(const key of ['dive','pull','yawLeft','yawRight','bankLeft','bankRight','level','floor','relative','back','up']){
      const {a,s,c,tick}=takeover(start)
      assert.equal(a.cursorPass,side)
      if(key==='floor')a.y=30
      else if(key==='back')c.pointer(a,190*side,0,720,1,0,false,true,1280)
      else if(key==='up')c.pointer(a,0,-235,720,1,0,false,true,1280)
      else if(key!=='relative')c.down(key,false)
      if(key==='relative')step(s,[{...c.steer(a,false,[0,0]),skyTarget:false},{}])
      else tick()
      assert.equal(a.cursorPass,0,key)
      assert.equal(a.cursorSweep,0,key)
      if(key==='floor')assert.ok(a.lowAssist)
      assert.ok(Math.abs(angle(plane(start).bank-a.bank))<.07,key)
    }
  }
})
