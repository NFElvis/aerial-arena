import test from 'node:test'
import assert from 'node:assert/strict'
import {angle,clone,HZ,toDeg} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {jetIds} from '../src/fleet.ts'
import {decodeAction} from '../src/programAction.ts'
import {e7Step as before,e8Step as fly} from '../tools/envelope/physical.mjs'
import {start} from '../tools/envelope/e2-bench.mjs'

function setup(jet='falcon',kmh=916,sim=fly){
  const s=start(jet,kmh,1500,undefined,sim),c=new FlightControls()
  c.lever=1
  return {s,c,a:s.p[0]}
}
function move(c,a,dx,expert=false){
  c.pointer(a,dx,0,720,1,0,expert,true,1280)
}
function drag(px,ticks=1,jet='falcon',kmh=916,sim=fly){
  const {s,c,a}=setup(jet,kmh,sim),startYaw=a.yaw,sign=Math.sign(px)
  let bank=0,yaw=0,overshoot=0,rebound=0,travel=0,peak=0,lag=0
  for(let i=0;i<3*HZ;i++){
    if(i<ticks)move(c,a,px/ticks)
    sim(s,[{...c.steer(a,false,[0,0])},{}])
    bank=Math.max(bank,Math.abs(a.bank)*toDeg)
    travel=Math.max(travel,Math.abs(a.surfaceYaw))
    yaw=sign*angle(startYaw-a.yaw)*toDeg
    lag=Math.max(lag,yaw-sign*angle(startYaw-Math.atan2(-a.vx,-a.vz))*toDeg)
    if(i>=ticks-1){
      peak=Math.max(peak,yaw)
      rebound=Math.max(rebound,peak-yaw)
      overshoot=Math.max(overshoot,sign*angle(c.cursor.yaw-a.yaw)*toDeg)
    }
  }
  const target=sign*angle(startYaw-c.cursor.yaw)*toDeg
  return {bank,yaw,target,overshoot,rebound,travel,lag}
}

test('E8 · 五机慢拖与单次微移均用方向舵，航迹晚于机头跟上，停鼠不回摆',()=>{
  for(const jet of jetIds)for(const kmh of [400,916])for(const sign of [-1,1]){
    for(const ticks of [1,30]){
      const r=drag(sign*30,ticks,jet,kmh)
      const id=JSON.stringify({jet,kmh,sign,ticks,...r})
      assert.ok(r.travel>0&&r.travel<=1&&r.lag>1,id)
      assert.ok(r.bank<.2&&r.yaw>3&&Math.abs(r.target-r.yaw)<.03,id)
      assert.ok(r.overshoot<.06&&r.rebound<.08,id)
    }
  }
})

test('E8 · 连续细移不再触发高速追踪的大坡度，单像素仍然有效',()=>{
  for(const px of [1,10,20,30]){
    const r=drag(px,px)
    assert.ok(r.bank<.05&&r.yaw>px*.1,JSON.stringify(r))
  }
  const legacy=drag(20,20,'falcon',916,before)
  assert.ok(legacy.bank>25&&Math.abs(legacy.yaw-drag(20,20).yaw)<.02)
})

test('E8 · 中间幅度逐步增加坡度，拖到大角度仍然压坡转弯',()=>{
  const banks=[30,40,50,60,75,90,100].map(px=>drag(px,1,'falcon',550).bank)
  for(let i=1;i<banks.length;i++)assert.ok(banks[i]>banks[i-1],JSON.stringify(banks))
  assert.ok(banks[2]<4&&banks[3]>7&&banks[3]<15&&banks.at(-1)>55)
  for(const px of [-100,100]){
    const r=drag(px),legacy=drag(px,1,'falcon',916,before)
    assert.ok(Math.abs(r.bank-legacy.bank)<1&&r.yaw>10)
  }
  assert.ok(drag(120,120,'falcon',666).bank>25)
})

test('E8 · 中途接管可从快照恢复指向，反向小修正不会续滚',()=>{
  const {s,c,a}=setup()
  for(let i=0;i<20;i++){
    move(c,a,1)
    fly(s,[c.steer(a,false,[0,0]),{}])
  }
  const copy=clone(s),resume=new FlightControls(),b=copy.p[0]
  resume.cursor.resume(b)
  resume.resumePower(b)
  for(let i=0;i<2*HZ;i++){
    if(i===8){move(c,a,-30);move(resume,b,-30)}
    fly(s,[c.steer(a,false,[0,0]),{}])
    fly(copy,[resume.steer(b,false,[0,0]),{}])
    assert.ok(Math.abs(a.yaw-b.yaw)<1e-9&&Math.abs(a.bank-b.bank)<1e-9)
    assert.ok(Math.abs(b.bank)*toDeg<.15)
  }
  assert.ok(b.yaw*toDeg>1&&Math.abs(b.lookX)*toDeg<.02)
})

test('E8 · 键盘、专家、手柄、程序和旧版不使用鼠标微调',()=>{
  for(const key of ['yawRight','yawLeft','bankLeft','bankRight','pull','dive']){
    const {a,c}=setup()
    move(c,a,10)
    c.down(key,false)
    const command=c.steer(a,false,[0,0])
    assert.equal(command.mouseAssist,undefined)
    if(key.startsWith('yaw'))assert.equal(command.rudder,key==='yawLeft'?-1:1)
    else if(key.startsWith('bank'))assert.equal(command.bankKey,key==='bankLeft'?-1:1)
    else assert.equal(command.up,key==='pull'?1:-1)
  }
  const {a,c}=setup()
  move(c,a,20,true)
  const stick=c.steer(a,true,[0,0])
  assert.ok(stick.manual&&stick.right>0&&!stick.mouseAssist)
  move(c,a,20)
  assert.equal(c.steer(a,false,[0,0],{yaw:1,right:0,up:0}).mouseAssist,undefined)
  const raw=JSON.stringify({pointer:{right:.03,up:0},mouseAssist:true})
  assert.equal(decodeAction(raw,{self:a},false).mouseAssist,undefined)
  assert.throws(()=>decodeAction(raw,{self:a},true),/mouseAssist/)
  const legacy=setup('falcon',916,before)
  move(legacy.c,legacy.a,20)
  assert.equal(legacy.c.steer(legacy.a,false,[0,0]).mouseAssist,undefined)
})
