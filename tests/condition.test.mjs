import test from 'node:test'
import assert from 'node:assert/strict'
import {create,step,clone,HZ,toDeg,bot,sense,BRAIN} from '../src/core.ts'
import {applyWear,components,durability,remaining,statusLine,thrustFraction} from '../src/damage.ts'
import {flyTour} from '../src/tour.ts'
import {FlightControls} from '../src/controls.ts'
import {motorMix} from '../src/engineAudio.ts'
import {jetIds} from '../src/fleet.ts'

const config={physics:'realistic',blue:{jet:'falcon'}}
const at=(trip,time)=>trip.frames[Math.round(time*HZ)].p[0]
const trip=key=>flyTour(key,config)
const near=(x,y,epsilon=1e-7)=>assert.ok(Math.abs(x-y)<epsilon,x+' vs '+y)
const steer=(s,n,input)=>{for(let i=0;i<n;i++)step(s,[input,{}]);return s.p[0]}

test('隼影的机身与动力分别记账，两侧机翼和尾翼的实际接触只扣一次',()=>{
  for(const [x,y,z,part] of [[-5,.16,2,'port'],[5,.16,2,'starboard'],[2.6,2.4,5,'tail'],
    [0,0,-4,'hull'],[0,0,5,'engine']]){
    const s=create(false,0,config),a=s.p[1]
    Object.assign(a,{x:0,y:1600,z:0,yaw:0,vz:-185})
    step(s,[{fire:true},{}])
    Object.assign(s.projectiles[0],{x,y:a.y+y,z:a.z+z})
    const fork=clone(s)
    step(s,[{},{}]);step(fork,[{},{}])
    assert.deepEqual(s,fork)
    assert.equal(s.contacts.length,1)
    assert.equal(a.hitPart,part)
    assert.equal(a.life,98)
    for(const k of components)near(a[k],part===k?2/durability[k]:0)
  }
})
test('部件耐久可分次耗尽，继续受损不会修复或重复扣整机机况',()=>{
  const a=create(true,0,config).p[0]
  for(let i=0;i<22;i++)applyWear(a,{port:2})
  assert.equal(a.port,1);assert.equal(remaining(a,'port'),0)
  assert.equal(a.life,56)
  applyWear(a,{port:3,tail:4})
  assert.equal(a.port,1)
  assert.equal(a.life,49)
  assert.equal(remaining(a,'tail'),92)
  assert.equal(remaining(a,'engine'),100)
  assert.match(statusLine(a,'port'),/副翼失效/)
})
test('部件试飞只设置初始状态，健康与左右翼试飞对称，左翼失效后向右压翼变慢',()=>{
  const clean=trip('intact'),left=trip('leftWing'),right=trip('rightWing')
  for(const k of ['x','y','z','yaw','pitch','bank','vx','vy','vz','throttle'])near(at(clean,0)[k],at(left,0)[k])
  assert.ok(at(left,2).bank*toDeg>2)
  near(at(left,2).bank,-at(right,2).bank)
  assert.ok(at(left,5.5).rollVelocity<at(clean,5.5).rollVelocity*.72)
  assert.ok(at(right,5.5).rollVelocity>at(left,5.5).rollVelocity)
  assert.equal(at(left,12).life,56)
  const frames=clone(left.frames[0])
  steer(frames,2*HZ,{lever:1,boost:false,bankKey:0,level:false,bodyAxes:false,up:0})
  assert.deepEqual(frames,left.frames[2*HZ])
})
test('动力失效后仍能飞行和保持油门，但加力不可用，发动机声和加速同步变化',()=>{
  const clean=trip('intact'),bad=trip('powerLoss'),a=at(bad,4)
  assert.ok(at(clean,4).boosting&&!a.boosting)
  assert.equal(a.lever,1);assert.equal(a.surge,0);assert.equal(a.boost,100)
  near(thrustFraction(a.engine),.3)
  assert.ok(at(clean,5).speed-at(bad,5).speed>50)
  assert.ok(motorMix(a,false).roar<motorMix(at(clean,4),false).roar)
  const s=clone(clean.frames[3*HZ])
  applyWear(s.p[0],{engine:durability.engine})
  assert.equal(s.p[0].surge,0)
  assert.ok(!steer(s,30,{boost:true,lever:1}).boosting)
})
test('五机动力舱耐久和可用推力分开显示，最后一点耐久损失也不会让推力反升',()=>{
  for(const jet of jetIds){
    const base=create(true,0,{...config,blue:{jet}})
    let previous=Infinity
    for(let points=0;points<=durability.engine;points++){
      const s=clone(base),a=s.p[0]
      a.throttle=1
      applyWear(a,{engine:points})
      const thrust=thrustFraction(a.engine)
      assert.ok(thrust>=.3 && thrust<=1)
      if(points===52)assert.equal(statusLine(a,'engine'),'动力舱耐久 10% · 可用推力 39%')
      if(points===57)assert.equal(statusLine(a,'engine'),'动力舱耐久 2% · 可用推力 32%')
      if(points===58)assert.equal(statusLine(a,'engine'),'动力舱耐久 0% · 应急推力 30%')
      step(s,[{lever:1},{}])
      assert.ok(a.speed<previous)
      previous=a.speed
      step(s,[{lever:1,boost:true},{}])
      assert.equal(a.boosting,points<durability.engine)
    }
  }
})
test('尾翼受损削弱机身俯仰和偏航，结构受损增加阻力，保留动力与滚转',()=>{
  const good=trip('intact'),tail=trip('tailLoss'),body=trip('hullLoss')
  assert.ok(at(tail,9).pitch<at(good,9).pitch*.84)
  assert.ok(at(body,5).speed<at(good,5).speed-5)
  assert.ok(at(body,4).boosting&&at(tail,4).boosting)
  assert.ok(at(body,5.5).rollVelocity>1.5)
  const yaw=t=>Math.abs(steer(clone(t.frames[0]),22,{bodyAxes:true,rudder:1,lever:1}).yaw)
  assert.ok(yaw(tail)<yaw(good)*.87)
})
test('遭到分散损伤只剩 1% 时仍可接管，速度与机动能力下降，试飞重生后清空损伤',()=>{
  const s=create(true,0,config),good=clone(s)
  applyWear(s.p[0],{port:18,starboard:17,engine:32,hull:17,tail:15})
  const fork=clone(s)
  const c=new FlightControls()
  c.lever=1;c.down('pull',false)
  for(let i=0;i<HZ;i++){
    const act=c.steer(s.p[0],false,[0,0])
    for(const g of [s,fork,good])step(g,[act,{}])
  }
  assert.deepEqual(s,fork)
  assert.ok(s.p[0].life===1&&s.p[0].vy>0&&s.p[0].vy<good.p[0].vy*.85)
  for(const g of [s,good])steer(g,3*HZ,{level:true,lever:1,boost:true})
  assert.ok(s.p[0].speed<good.p[0].speed-10)
  s.p[0].y=-100
  const a=steer(s,1,{})
  assert.equal(a.life,100)
  assert.ok(components.every(c=>a[c]===0))
})

test('峰林开局 13 的受损隼影能通过原先撞峰的急弯，两个程序仍正常使用飞行输入',()=>{
  const s=create(false,13,{...config,map:'pillars'})
  let commands
  while(s.winner===null&&s.tick<60*HZ){
    if(s.tick%BRAIN===0)commands=[bot(sense(s,0),'ace'),bot(sense(s,1),'hunter')]
    step(s,commands)
  }
  assert.ok(s.p.every(a=>!a.crashed&&Number.isFinite(a.y+a.speed)))
})
