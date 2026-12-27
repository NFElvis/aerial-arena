import {test} from 'node:test'
import assert from 'node:assert/strict'
import {jetIds} from '../src/fleet.ts'
import {measure,ratingLimits,readout} from '../src/ratings.ts'
import {clone,create,HZ,step,toDeg} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {dipTrial,rollTrial} from '../tools/flight-lab.mjs'

test('先横移再下压，鼠标停止后五机都能稳定进入俯冲，左右对称',()=>{
  for(const jet of jetIds)for(const sign of [-1,1])
    for(const x of [250,540])for(const y of [150,450])for(const lag of [42,90]){
      const d=dipTrial(jet,sign*x,lag,y)
      const sample=JSON.stringify(d)
      // In 0.16.0 the reference case travelled 696° in five seconds,
      // including 268° after the third second, with no further input.
      if(jet==='falcon'){
        // A deliberate continuation can now pass 90°. Require a single
        // controlled arc, no repeated rolls or further motion after capture.
        assert.ok(d.travel<285&&d.late<6,sample)
        // A 150 px push should stay upright. A deep 450 px continuation
        // must still carry the same wing through inverted flight.
        if(x===250&&lag===42)assert.ok(y===150?d.peak<90:d.peak>150,sample)
        if(x===250&&lag===90)assert.ok(d.peak<30,sample)
      }else assert.ok(d.travel<220&&d.late<40&&d.peak<115,sample)
      assert.ok(d.pitch< -10&&Math.abs(d.pitchError)<1&&Math.abs(d.yawError)<.5,sample)
    }
})
test('大幅下压不能让控制器在倒扣和回正之间反复切换',()=>{
  const d=dipTrial()
  assert.ok(d.travel<85&&d.late<6&&Math.abs(d.pitchError)<.5)
})
test('纯滚转在左右按键、一键与静止指向圈下都能保持轴线，允许有小幅掉高',()=>{
  for(const jet of jetIds)for(const sign of [-1,1])for(const hold of [true,false])
    for(const cursor of [true,false])for(const speed of [120,185,320]){
      const r=rollTrial(jet,sign,hold,cursor,speed)
      const sample=JSON.stringify(r)
      assert.ok(r.almost>2&&r.almost<3.75&&r.peak<185,sample)
      assert.ok(Math.abs(r.total-360)<.5&&r.lateral<1.1&&r.height<2.5,sample)
      assert.ok(r.yaw<.3&&r.nod<.3&&r.swing<5,sample)
    }
})
test('按键拉起可以中断自动翻滚，倒飞时依然按机身方向，接管保留配平',()=>{
  const s=create(true,0,{physics:'realistic'}),c=new FlightControls()
  const a=s.p[0]
  for(let i=0;i<2*HZ;i++){
    step(s,[{roll:i===0?1:0},{}])
    if(Math.abs(a.bank)*toDeg>=164)break
  }
  assert.ok(a.rollRemaining>0&&a.axialRoll>.98)
  const fork=clone(s)
  c.down('pull',false)
  for(let i=0;i<18;i++){
    const control=c.steer(a,false,[0,0])
    step(s,[control,{}]);step(fork,[control,{}])
  }
  assert.equal(a.rollRemaining,0)
  assert.ok(a.axialRoll<.01&&a.vy<0&&a.pitch<0)
  assert.deepEqual(s,fork)
})
test('保留初版机库的历史滚转和首秒转向测量，切换不污染旧版读数',()=>{
  for(const jet of jetIds){
    const real=measure(jet,true)
    // The hangar measures full manual travel. A one-key automatic roll
    // deliberately uses the steadier rate also used by the autopilot.
    const r=rollTrial(jet,1,true)
    assert.equal(real[2].value,Math.round(r.peak))
    assert.ok(real[1].value<readout(jet)[1].value)
    assert.ok(readout(jet,true)[2].value<=ratingLimits(true)[2])
  }
  assert.equal(measure('raven',true)[2].value,180)
  assert.equal(readout('raven')[2].value,248)
})
