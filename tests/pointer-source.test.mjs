import test from 'node:test'
import assert from 'node:assert/strict'
import {angle,BRAIN,HZ,step} from '../src/core.ts'
import {relativeTrace} from '../tools/pointing-review.mjs'
import {SkyCursor} from '../src/steering.ts'
import {decodeAction} from '../src/programAction.ts'
import {start} from '../tools/envelope/measure.mjs'

const state=a=>[a.cursorVX,a.cursorVY,a.cursorRun,a.cursorIdle,a.cursorBrake,
  a.cursorPass,a.cursorSweep,a.cursorDrop,a.cursorArc,a.cursorDiagonal]
const relative=(a,right,up)=>decodeAction(JSON.stringify({pointer:{right,up},thrust:1}),{self:a},true)

test('相对指向每次保持 6 步，机身转动不会凭空积累鼠标速度或下压手势',()=>{
  for(const speed of [420,666,900])for(const sign of [-1,1]){
    const s=start('falcon',1600,speed),a=s.p[0],yaw=a.yaw,pitch=a.pitch
    let action
    for(let t=0;t<48;t++){
      if(t%BRAIN===0)action=relative(a,sign*.042,-.023)
      step(s,[action,{}])
      assert.deepEqual(state(a),Array(10).fill(0))
    }
    assert.ok(angle(yaw-a.yaw)*sign>.025&&a.pitch<pitch-.018)
    assert.ok(!a.lowAssist&&a.mouseAim)
    assert.throws(()=>decodeAction('{"skyTarget":true}',{self:a},true),/skyTarget/)
  }
})

test('鼠标连续移动仍有响应，相对指向接手即清除上一段移动，交回后静止白圈不漂移',()=>{
  const s=start('falcon',1500,666),a=s.p[0],c=new SkyCursor()
  c.resume(a)
  for(let i=0;i<24;i++){
    c.move(a,1.3,-.4,720,1,0,1280)
    step(s,[c.guide(a),{}])
  }
  assert.ok(a.cursorRun>.16&&a.cursorVX>.05&&a.cursorVY>.01)
  step(s,[relative(a,a.lookX,a.lookY),{}])
  assert.deepEqual(state(a),Array(10).fill(0))
  c.resume(a)
  const dest=[c.pitch,c.yaw]
  for(let i=0;i<HZ;i++){
    step(s,[c.guide(a),{}])
    assert.ok(Math.abs(a.cursorVX)+Math.abs(a.cursorVY)<1e-10)
    assert.equal(a.cursorBrake,0)
  }
  assert.deepEqual([c.pitch,c.yaw],dest)
  assert.ok(Math.hypot(a.lookX,a.lookY)<.003)
})

test('隼影跟踪横穿与变向目标，程序只按决策频率给一次提前量',()=>{
  for(const speed of [420,550,666,820]){
    const r=relativeTrace(speed)
    assert.ok(r.mean<.55&&r.inCone>.6&&r.peak<.8,JSON.stringify(r))
  }
})
