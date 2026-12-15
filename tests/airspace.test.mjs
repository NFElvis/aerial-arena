import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,clone,step,EDGE,CEILING,HZ,toDeg,angle,bot,sense} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {FlightControls} from '../src/controls.ts'
import {flyTour} from '../src/tour.ts'
import {jetIds} from '../src/fleet.ts'
import {arenaIds,missiles} from '../src/catalog.ts'
import {flightNear} from '../src/view.ts'
import {districts} from '../src/regions.ts'
import {quayMask} from '../src/realismCity.ts'

const physics='realistic'
const owns=a=>!!(a.returnTurn||a.returnDive)
const outside=a=>a.y>CEILING||Math.hypot(a.x,a.z)>EDGE
function exit(jet,speed,y,slope,offset){
  const s=create(true,0,{physics,blue:{jet}}),a=s.p[0]
  Object.assign(a,{x:EDGE+1,y,z:0,yaw:-Math.PI/2+offset,speed,throttle:1})
  trimStart(a)
  a.pitch+=slope
  a.vy=speed*Math.sin(slope)
  a.vx*=Math.cos(slope)
  a.vz*=Math.cos(slope)
  return s
}
test('逐电同时冲出高度和半径时，航迹安全就交还鼠标和键盘，油门不回中',()=>{
  for(const [y,slope] of [[3600,.38],[3800,.7]]){
    const s=exit('volt',380,y,slope,0),a=s.p[0],c=new FlightControls()
    c.lever=1
    c.pointer(a,120,0,720,1,0,false)
    do step(s,[c.steer(a,false,[0,0]),{}]);while(owns(a)&&s.tick<12*HZ)
    assert.ok(s.tick>HZ&&s.tick<10*HZ&&outside(a))
    assert.ok(!c.cursor.active&&a.lever===1&&a.x*a.vx+a.z*a.vz<0)
    const fork=clone(s)
    c.pointer(a,16,0,720,1,0,false)
    step(s,[c.steer(a,false,[0,0]),{}])
    assert.ok(a.mouseAim&&a.lookX>0&&!owns(a))
    step(fork,[{manual:true,right:-1,lever:1},{}])
    assert.ok(fork.p[0].manual&&!owns(fork.p[0]))
  }
})
test('五机多角度越界都能恢复，竖直爬升和擦边不反复接管',()=>{
  for(const jet of jetIds)for(const speed of [185,320,383])
    for(const slope of [-.08,0,.38,.75,1.1,1.43])for(const offset of [0,.6,1.33,1.56,1.9,3.14]){
      const s=exit(jet,speed,CEILING+2,slope,offset),a=s.p[0]
      let released=0
      const desc=[jet,speed,slope,offset].join(' ')
      do{
        const prior=a.y
        step(s,[{lever:1},{}])
        assert.ok(Math.abs(a.y-prior)<10,desc)
        if(!owns(a))released||=s.tick
        else assert.ok(!released,desc)
      }while((owns(a)||outside(a))&&s.tick<38*HZ)
      assert.ok(released>0&&released<13*HZ&&!outside(a),desc)
    }
})
test('高速回场和垂直回环的章节随真实进度走，经典与拟真五机都能交接',()=>{
  for(const jet of jetIds)for(const model of [physics,undefined]){
    const config={physics:model,blue:{jet}}
    const edge=flyTour('edge',config),loop=flyTour('loop',config)
    for(const trip of [edge,loop]){
      assert.equal(trip.chapters.length,trip.keys.length)
      assert.ok(trip.chapters.every((tick,i,x)=>!i||tick>x[i-1]))
      assert.ok(trip.frames.every((s,i,x)=>!i||Math.abs(x[i-1].p[0].y-s.p[0].y)<10))
    }
    const auto=edge.frames[edge.chapters[1]].p[0],release=edge.frames[edge.chapters[2]].p[0]
    assert.ok(owns(auto)&&!owns(release)&&outside(release))
    assert.ok(!outside(edge.frames[edge.chapters[3]].p[0]))
    const bottom=loop.frames[loop.chapters[3]].p[0]
    assert.ok(bottom.vz<0&&Math.abs(bottom.vy)<8)
  }
})
test('逐电满油门连续拉两圈不撞海，不触发返航或瞬移，拉杆会消耗速度',()=>{
  for(const speed of [185,250,320,365,383]){
    const s=create(true,0,{physics,blue:{jet:'volt'}}),a=s.p[0]
    a.speed=speed;a.throttle=1;trimStart(a)
    let arc=0,low=a.y,slow=speed
    while(arc<4*Math.PI&&s.tick<45*HZ){
      const prev=Math.atan2(a.vy,-a.vz),y=a.y
      step(s,[{up:1,bodyAxes:true,lever:1},{}])
      arc+=angle(Math.atan2(a.vy,-a.vz)-prev)
      assert.ok(!owns(a)&&Math.abs(a.y-y)<9)
      low=Math.min(low,a.y);slow=Math.min(slow,a.speed)
    }
    assert.ok(arc>=4*Math.PI&&low>430)
    if(speed>=250)assert.ok(slow<speed-25)
  }
})
function aim(jet,speed,dx,model=physics){
  const s=create(true,0,{physics:model,blue:{jet}}),a=s.p[0],c=new FlightControls()
  a.speed=speed
  if(a.realistic)trimStart(a)
  c.pointer(a,dx,0,720,1,0,false,true,1280)
  let peak=0,yaw=0
  for(let tick=0;tick<2*HZ;tick++){
    step(s,[c.steer(a,false,[0,0]),{}])
    peak=Math.max(peak,Math.abs(a.bank)*toDeg)
    yaw=Math.max(yaw,a.rudder*Math.sign(dx))
  }
  return {peak,yaw,error:Math.abs(a.lookX)*toDeg}
}
test('横向轻推先用方向舵，两种模式五机均对称，拟真侧倾连续增加',()=>{
  for(const jet of jetIds)for(const v of [185,320])for(const model of [physics,'classic']){
    const left=aim(jet,v,-12,model),right=aim(jet,v,12,model)
    assert.ok(left.peak<2&&left.yaw>.08&&left.error<.12,JSON.stringify({jet,v,model,left}))
    assert.ok(Math.abs(right.peak-left.peak)<.001&&Math.abs(right.yaw-left.yaw)<.001)
  }
  for(const v of [185,320]){
    let prev=0
    for(let dx=4;dx<=160;dx+=4){
      const {peak}=aim('falcon',v,dx)
      assert.ok(peak>prev-.35&&peak-prev<6,JSON.stringify({v,dx,peak,prev}))
      prev=peak
    }
    assert.ok(prev>72&&prev<89)
  }
})
test('内置飞行员按实际转过的弧度打破僵局，贴边向内时也可以拉开',()=>{
  const s=create(false,1,{physics,blue:{jet:'volt'}})
  Object.assign(s.p[0],{x:6500,y:1100,z:0,yaw:Math.PI/2,turnArc:5,straightTime:0})
  trimStart(s.p[0])
  Object.assign(s.p[1],{x:6600,y:1100,z:700})
  const o=sense(s,0),split=bot(o,'ace')
  assert.equal(split.thrust,1)
  assert.equal(split.right,0)
  assert.ok(split.up>0&&split.boost)
  assert.deepEqual(split,bot(sense(clone(s),0),'ace'))
  o.self.turnArc=0
  assert.ok(Math.abs(bot(o,'ace').right)>.5)
})

test('拟真局的追逐有离架、追冲和收尾，轻推、持续大动作和干扰仍由实体接触判定',()=>{
  const s=create(false,41,{physics}),[a,b]=s.p
  Object.assign(a,{x:0,y:1620,z:600,yaw:0,lock:missiles.standard.lock-1})
  Object.assign(b,{x:0,y:1620,z:-1650,yaw:Math.PI})
  trimStart(a);trimStart(b)
  step(s,[{missile:true},{}])
  const start=clone(s),initial=start.projectiles[0]
  for(let i=0;i<16;i++)step(s,[{},{right:.2}])
  const obj=s.projectiles[0]
  assert.equal(initial.dx,obj.dx);assert.equal(initial.dy,obj.dy);assert.equal(initial.dz,obj.dz)
  assert.ok(obj.z<initial.z)
  const release=clone(s),evade=clone(start),straightFlare=clone(s),pulse=clone(s)
  for(const game of [release,evade,straightFlare,pulse]){
    const saved=clone(game)
    let touches=0
    for(let i=0;i<160&&game.projectiles.length;i++){
      const inputs=[{},{
        right:game===evade?1:game===pulse?.85:0,
        flare:(game===straightFlare||game===pulse)&&i===16
      }]
      step(game,inputs);step(saved,inputs)
      touches+=game.contacts.filter(e=>['body','wing','tail'].includes(e.surface)).length
    }
    assert.deepEqual(game,saved)
    assert.equal(touches,game.p[0].rocketHits)
    assert.equal(game.p[1].life,100-touches*missiles.standard.damage)
  }
  assert.equal(release.p[0].rocketHits,1)
  assert.equal(evade.p[0].rocketHits,0)
  assert.equal(straightFlare.p[1].flares,1)
  assert.equal(straightFlare.p[0].rocketHits,1)
  assert.equal(pulse.p[1].flares,1)
  assert.equal(pulse.p[0].rocketHits,0)
})
test('高空俯冲覆盖六图，码头遮罩随各区边界生成，近距离与座舱镜头不截掉前景',()=>{
  for(const b of districts)assert.ok(quayMask.includes('vec2('+b.x.toFixed(1)+','+b.z.toFixed(1)+')'))
  for(const map of arenaIds){
    const tour=flyTour('survey',{physics,map})
    assert.equal(tour.frames[0].p[0].map,map)
    assert.ok(tour.frames[0].p[0].y>3400&&tour.frames[0].p[0].pitch<-.9)
    assert.ok(tour.frames.every((s,i,arr)=>s.p[0].y>1500&&(!i||Math.abs(s.p[0].y-arr[i-1].p[0].y)<9)))
  }
  assert.equal(flightNear(3500,true,30),.35)
  assert.equal(flightNear(3500,false,8),.35)
  assert.equal(flightNear(80,false,30),.35)
  assert.equal(flightNear(3500,false,30),4)
})
