import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera} from 'three'
import {bot,clone,create,sense,step,HZ} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {flyTour,powerCue} from '../src/tour.ts'
import {ground} from '../src/terrain.ts'
import {chase} from '../src/chase.ts'
import {course90,flick,pursuit,repeat,rig} from '../tools/full-power.mjs'

test('满油门平飞仍能加速，急转自然耗速，保留快慢机动差别和左右对称',()=>{
  const {a,advance}=rig(1000)
  for(let i=0;i<5*HZ;i++)advance(0)
  assert.ok(a.speed*3.6>1070&&a.lever===1&&a.throttle===1)
  for(const speed of [900,1000,1100,1152]){
    const turn=course90(speed)
    assert.deepEqual(course90(speed,1,-1),turn)
    assert.ok(turn.seconds>4&&turn.seconds<=5&&turn.g<11,JSON.stringify(turn))
    assert.ok(turn.exit>780&&turn.exit<speed-50&&turn.roll>162)
    const stop=flick(speed)
    assert.ok(stop.back<.6&&stop.settle!==null&&stop.settle<1.6)
  }
  assert.ok(course90(666).seconds<course90(1000).seconds)
})

test('高速画八字在 30、60 帧都跟手，小幅跟踪不左右摇翼',()=>{
  for(const speed of [666,900,1000,1152]){
    const fine=pursuit(speed,20,8,2)
    assert.ok(fine.mean<6&&fine.bank<.55)
    const at60=pursuit(speed),at30=pursuit(speed,80,30,4,2)
    assert.ok(at60.mean<15&&at60.max<40&&Math.abs(at30.mean-at60.mean)<.5)
    assert.ok(pursuit(speed,160,50,7).mean<18)
  }
})

test('满油门四次连续反打既看第一动，也看真正反转五度要多久',()=>{
  for(const speed of [900,1000,1100,1152])for(const dir of [-1,1]){
    const chain=repeat(speed,160,72,dir)
    assert.ok(chain.responses.every(t=>t!==null&&t<=.12))
    assert.ok(chain.five.every(t=>t!==null&&t>.15&&t<=.68),JSON.stringify(chain))
    assert.ok(chain.retreat<.15&&chain.drift<1&&chain.final<.1)
  }
})

test('连续慢拖突停不弹开，停止补偿后白圈不漂移',()=>{
  for(const speed of [666,1000,1152])for(const cadence of [1,2])for(const dx of [1,2,3]){
    const {a,c,advance}=rig(speed)
    for(let i=0;i<HZ;i++)advance(i%cadence?0:dx*cadence)
    const aim=c.cursor.yaw
    let min=Infinity,retreat=0
    for(let i=0;i<2*HZ;i++){
      const gap=advance(0)
      min=Math.min(min,gap);retreat=Math.max(retreat,gap-min)
    }
    assert.equal(c.cursor.yaw,aim)
    assert.ok(retreat<1&&Math.abs(a.lookX)<.001)
    assert.equal(a.cursorBrake,0)
  }
})

test('满油门回放从任一章节及片尾接管，静置十五秒无需地面保护或自动回场',()=>{
  const tour=flyTour('power',{})
  assert.deepEqual(tour.keys,['eight','reverse','pull','stop'])
  assert.equal(powerCue(345),'向左反打')
  assert.equal(Math.round(tour.frames[0].p[0].speed*3.6),1000)
  for(const f of tour.frames)assert.ok(f.p[0].lever===1&&!f.p[0].returnTurn&&!f.p[0].lowAssist)
  for(const i of [...tour.chapters,tour.frames.length-1]){
    const s=clone(tour.frames[i]),a=s.p[0],c=new FlightControls()
    const saved=clone(s)
    c.lever=a.lever;c.cursor.resume(a)
    for(let j=0;j<15*HZ;j++){
      step(s,[c.steer(a,false,[0,0]),{}])
      assert.ok(!a.lowAssist&&!a.returnTurn&&!a.returnDive&&a.lever===1)
      assert.ok(a.y-ground(a.x,a.z)>450&&a.speed*3.6>800)
    }
    assert.deepEqual(tour.frames[i],saved)
  }
})

test('高速追尾视野逐渐放宽，放大后稳定，减晃模式不变',()=>{
  const fov=(kmh,zoom=0,steady=false)=>{
    const {a}=rig(kmh),cam=new PerspectiveCamera(56,16/9)
    a.zoom=zoom;chase(cam,a,0,1,steady,false)
    return cam.fov
  }
  assert.ok(fov(1000)>fov(666)+7&&fov(1152)>fov(1000))
  assert.ok(fov(1152,1)-fov(666,1)<.5)
  assert.equal(fov(1100,0,true),56)
})

test('隼影僵局双方分工，解除僵局后停止反向，不因换边改变决定',()=>{
  const s=create(false,0,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
  s.tick=40*HZ
  const pilot=(style,turn=3.5)=>{
    const o=sense(s,0)
    Object.assign(o.self,{style,turnArc:turn,hitAge:19})
    Object.assign(o.other,{style:1-style,turnArc:turn,hitAge:20})
    Object.assign(o.target,{range:2050,right:1.1,up:0})
    return bot(o,'ace')
  }
  assert.equal(pilot(.25).right,0)
  assert.ok(pilot(.75).right<0)
  assert.ok(pilot(.75,0).right>0)
})
