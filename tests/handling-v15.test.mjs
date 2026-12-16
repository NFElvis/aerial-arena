import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,clone,step,HZ,sense,skyDist,angle} from '../src/core.ts'
import {liftLoss,liftLimit,lowSpeed} from '../src/flight.ts'
import {FlightControls} from '../src/controls.ts'
import {jetIds} from '../src/fleet.ts'
import {practicePoint} from '../src/chapters.ts'
import {flyDrag} from '../tools/handling.mjs'

function run(s,n,input={}){
  for(let i=0;i<n;i++)step(s,[input,{}])
  return s.p[0]
}
function slow(jet='falcon'){
  const s=create(true,0,{map:'coast',blue:{jet}})
  Object.assign(s.p[0],{y:1400,speed:90,pitch:Math.PI/4,throttle:-1,lever:-1})
  return s
}

test('五机低速松杆，专家、键盘和程序使用相同的世界下沉方向与速度变化',()=>{
  for(const jet of jetIds){
    const modes=[{},{manual:true},{bodyAxes:true}]
    const tracks=modes.map(mode=>{
      const s=slow(jet)
      let min=Infinity,peak=0
      const input={...mode,thrust:-1,lowAssist:false}
      for(let i=0;i<8*HZ;i++){
        const a=run(s,1,input)
        min=Math.min(min,a.speed);peak=Math.max(peak,a.stall)
        assert.ok(a.stall>=0&&a.stall<=1)
        assert.ok(Math.abs(Math.hypot(a.vx,a.vy,a.vz)-a.speed)<1e-8)
      }
      const a=s.p[0]
      assert.ok(min<85&&peak>.5&&a.speed>min+20&&a.pitch<0&&a.y<1400,jet)
      assert.equal(sense(s,0).self.stall,a.stall)
      return a
    })
    for(const b of tracks.slice(1))for(const k of ['y','pitch','speed'])
      assert.ok(Math.abs(tracks[0][k]-b[k])<1e-6,jet+' '+k)
  }
})

test('收油持续拉杆无法凭空爬升，松杆加油可恢复升力，重放没有漂移',()=>{
  for(const jet of jetIds)for(const manual of [true,false]){
    const s=slow(jet)
    const a=run(s,8*HZ,{manual,up:1,lever:-1,lowAssist:false})
    assert.ok(a.y<1400&&a.vy<0&&a.stall>.4,jet)
    const branch=clone(s)
    const recover={manual,lever:1,lowAssist:false}
    run(s,2*HZ,recover);run(branch,2*HZ,recover)
    assert.ok(a.speed>liftLimit(a)&&a.stall===0,jet)
    assert.deepEqual(s,branch)
  }
})

test('低速预警考虑机型、持续拉杆和掉速趋势，倒飞也向地面下沉',()=>{
  for(const jet of jetIds){
    const s=slow(jet),a=s.p[0],limit=liftLimit(a)
    a.speed=limit+8
    assert.ok(!lowSpeed(a))
    a.speedRate=-20
    assert.ok(lowSpeed(a)&&!liftLoss(a))
    a.speedRate=0;a.load=1
    assert.ok(liftLimit(a)>a.speed&&liftLoss(a)>0)
    Object.assign(a,{bank:Math.PI,pitch:0,speed:75})
    run(s,30,{manual:true,lever:-1})
    assert.ok(a.vy<0&&a.pitch<0)
  }
})

test('专家纯滚转只承担滚转阻力，交回鼠标后不会带出一次偏航',()=>{
  for(const jet of jetIds){
    const spinning=create(true,0,{blue:{jet}}),turning=clone(spinning)
    const a=run(spinning,3*HZ,{manual:true,right:1}),b=run(turning,3*HZ,{right:1})
    assert.ok(a.load<.01&&a.speed>b.speed&&a.speed<185,jet)
    const yaw=a.yaw
    run(spinning,30)
    assert.ok(Math.abs(angle(a.yaw-yaw))<1e-6)
  }
})

test('专家鼠标按窗口高度缩放，放大可细调，辅助跟随结束不遗留输入',()=>{
  function steer(h,zoom=0){
    const a=create(true).p[0],ctl=new FlightControls()
    a.zoom=zoom
    ctl.pointer(a,h/45,-h/60,h,1,0,true)
    const {right,up}=ctl.steer(a,true,[0,0])
    ctl.steer(a,true,[0,0],{right:.3})
    const idle=ctl.steer(a,true,[0,0])
    assert.equal(idle.right,0)
    assert.equal(idle.up,0)
    return [right,up]
  }
  for(const h of [720,1080,1440,2160])
    assert.ok(steer(h).every((v,i)=>Math.abs(v-steer(900)[i])<1e-10))
  assert.ok(steer(900,1)[0]<steer(900)[0])
})

test('鼠标微调保持灵敏，高速大幅反向比巡航更慢，仍能稳定追上目标',()=>{
  for(const [speed,limits] of [[185,[17,25,88]],[320,[22,32,102]]]){
    for(const [index,amount] of [12,80,670].entries()){
      const v=flyDrag(speed,amount,amount===670)
      if(speed===320&&amount===670)assert.ok(v.settled>=95)
      assert.ok(v.settled<=limits[index]&&v.overshoot<.035&&v.final<.025)
    }
  }
})

function pass(dy=0,dx=0,speed=185){
  const s=create(false,0,{map:'coast'})
  Object.assign(s.p[0],{x:0,y:1700,z:185,yaw:0,speed})
  Object.assign(s.p[1],{x:dx,y:1700+dy,z:-185,yaw:Math.PI,speed})
  return s
}
test('高速正撞在接触时双方出局，换边结果一致且只结算一次',()=>{
  for(const speed of [185,320]){
    const s=pass(0,0,speed),other=clone(s)
    other.p.reverse()
    let min=Infinity,drops=0
    for(let i=0;i<2*HZ;i++){
      const before=s.p[0].speed
      run(s,1);run(other,1)
      if(before-s.p[0].speed>4)drops++
      min=Math.min(min,skyDist(...s.p))
      for(const j of [0,1]){
        const a=s.p[j],b=other.p[1-j]
        assert.ok(skyDist(a,b)<1e-6&&Math.abs(a.speed-b.speed)<1e-6)
        assert.equal(a.life,b.life)
      }
    }
    assert.ok(Math.abs(min-22.48)<1e-6&&s.p[0].z>s.p[1].z)
    assert.equal(s.reason,'空中相撞')
    assert.equal(s.winner,2)
    assert.deepEqual(s.p.map(a=>a.life),[0,0])
    assert.equal(drops,1)
  }
})

test('同高度翼尖可擦碰，分层交会、足够横距及自由飞行不触发',()=>{
  const wings=pass(0,11)
  run(wings,65)
  assert.ok(wings.p[0].touchAge<.5&&skyDist(...wings.p)>12)
  for(const s of [pass(5),pass(0,14),{...pass(),free:true}]){
    run(s,2*HZ)
    assert.ok(s.p[0].touchAge>20)
    assert.equal(s.p[0].speed,185)
  }
})

test('重飞选自己受损最大的一刻前五秒，忽略对手的损伤，短局不重复开局按钮',()=>{
  const frames=Array.from({length:15*HZ+1},(_,tick)=>({tick,p:[
    {life:tick<8*HZ?100:tick<12*HZ?80:60},{life:tick<10*HZ?100:10}
  ]}))
  assert.equal(practicePoint(frames,0,0),7*HZ)
  assert.equal(practicePoint(frames,0,1),5*HZ)
  assert.equal(practicePoint(frames.slice(0,6*HZ),0,0),undefined)
  assert.equal(practicePoint(frames,8*HZ,0),undefined)
})
