import test from 'node:test'
import assert from 'node:assert/strict'
import {clone,create,step,toDeg} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {FlightControls} from '../src/controls.ts'

function run(speed=185,expert=false,tail=0){
  const s=create(true,0,{physics:'realistic',blue:{jet:'falcon'}})
  const a=s.p[0],c=new FlightControls()
  a.speed=speed
  trimStart(a)
  a.tail=tail
  if(speed>=250)c.lever=a.lever=a.throttle=1
  function fly(frames,key){
    c.keys.clear()
    if(key)c.down(key,expert)
    for(let i=0;i<frames;i++)step(s,[c.steer(a,expert,[0,0]),{}])
    return {heading:-a.yaw*toDeg,course:Math.atan2(a.vx,-a.vz)*toDeg,x:a.x,
      slip:a.beta*toDeg,bank:a.bank*toDeg}
  }
  return {s,a,fly}
}

test('隼影短踩实际改变速度方向，机头仍领先航迹，松键后保留航向并消除侧滑',()=>{
  const {fly}=run()
  const tap=fly(12,'yawRight'),half=fly(18,'yawRight'),end=fly(90)
  assert.ok(tap.course>.25&&tap.heading>tap.course)
  assert.ok(half.course>1.5&&half.course<2&&half.heading>5&&half.heading<7)
  assert.ok(half.x>.9&&half.x<1.2&&Math.abs(half.bank)<.2)
  assert.ok(end.course>half.course&&end.course<3&&Math.abs(end.slip)<.1)
})

test('左右舵对称，尾翼受损影响航迹，高速反打松手不持续滚转',()=>{
  for(const speed of [135,185,250,320])for(const expert of [false,true]){
    const right=run(speed,expert),left=run(speed,expert),hurt=run(speed,expert,.8)
    const r=right.fly(30,'yawRight'),l=left.fly(30,'yawLeft')
    const d=hurt.fly(30,'yawRight')
    for(const k of ['heading','course','x','bank'])assert.ok(Math.abs(r[k]+l[k])<1e-6)
    assert.ok(d.course>0&&d.course<.8*r.course)
    assert.ok(r.course>1.1&&r.course<2.5&&r.heading>r.course)
    right.fly(30,'yawLeft')
    const release=right.fly(90)
    assert.ok(Math.abs(release.course)<.1&&Math.abs(release.bank)<.3&&Math.abs(release.slip)<.1)
  }
})

test('中途复制飞行状态后能重现松舵过程，纯鼠标转向不叠加脚舵',()=>{
  const {s,a,fly}=run()
  fly(18,'yawRight')
  const copy=clone(s),next=new FlightControls()
  assert.ok(copy.p[0].pedal>.9)
  fly(90)
  for(let i=0;i<90;i++)step(copy,[next.steer(copy.p[0],false,[0,0]),{}])
  assert.deepEqual(copy,s)
  next.pointer(a,160,0,720,1,0,false)
  for(let i=0;i<30;i++)step(s,[next.steer(a,false,[0,0]),{}])
  assert.equal(a.pedal,0)
  assert.ok(Math.abs(a.bank)>.1)
})
