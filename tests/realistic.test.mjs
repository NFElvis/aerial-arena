import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {BRAIN,HZ,bot,clone,create,orientation,position,sense,setupOf,step,toDeg} from '../src/core.ts'
import {trimStart,stallSpeed} from '../src/aero.ts'
import {configure,fromLink} from '../src/catalog.ts'
import {FlightControls} from '../src/controls.ts'
import {fleet,jetIds} from '../src/fleet.ts'
import {sectionAt,wings} from '../src/planform.ts'
import {chase,reviewBlend} from '../src/chase.ts'
import {compile} from '../src/brain.ts'
import {practicePoint} from '../src/chapters.ts'
import {exhibition} from '../src/exhibition.ts'
import {flyTour} from '../src/tour.ts'
import {interpolate} from '../src/interpolate.ts'
import {holdingTurn,reversal} from '../tools/flight-lab.mjs'

const physics='realistic'
const free=(jet='falcon')=>create(true,0,{physics,blue:{jet}})
function run(s,n,command){
  for(let i=0;i<n;i++)step(s,[command,{}])
  return s.p[0]
}

test('飞行规则属于整场，两边、重开与接管沿用同一选择，旧链接保留原规则',()=>{
  const config=fromLink(new URLSearchParams('physics=realistic&map=fjord&jet=wisp&red_jet=volt'))
  const s=create(false,23,config)
  assert.ok(s.p.every(a=>a.realistic))
  assert.deepEqual(setupOf(clone(s)),config)
  assert.deepEqual(create(false,23,setupOf(s)),s)
  for(const q of ['','physics=classic','physics=unknown'])assert.deepEqual(fromLink(new URLSearchParams(q)),configure())
})
test('五机初始速度与航迹一致，平飞不凭空下坠，高空的失速速度更高',()=>{
  for(const jet of jetIds){
    const s=free(jet),a=s.p[0],y=a.y
    assert.equal(a.vz,-185)
    assert.ok(stallSpeed({...a,y:2800})>stallSpeed(a))
    run(s,5*HZ,{})
    assert.ok(Math.abs(a.y-y)<2,jet)
    assert.ok(Math.abs(a.normalG-1)<.06,jet)
    assert.ok(Math.abs(a.speed-Math.hypot(a.vx,a.vy,a.vz))<1e-8)
  }
})
test('反向先改变姿态，机翼过水平前航迹不会抢转数度',()=>{
  const old=reversal()
  assert.ok(old.early>4)
  for(const jet of jetIds)for(const speed of [185,250,320])for(const power of [.5,1]){
    const v=reversal(physics,jet,speed,power),why=JSON.stringify(v)
    assert.ok(v.roll<.21&&v.nose<.29&&v.nose<v.path,why)
    assert.ok(v.early<.45&&v.level<1&&v.maxBank<108,why)
    assert.ok(v.error<.45&&v.peakG<11,why)
  }
})
test('小幅指向首步就有姿态反馈，微调无需大幅侧倾',()=>{
  const s=free(),a=s.p[0],input=new FlightControls(),q=orientation(a)
  input.pointer(a,12,0,720,1,0,false)
  let peak=0
  for(let i=0;i<90;i++){
    step(s,[input.steer(a,false,[0,0]),{}])
    if(i===0)assert.ok(q.angleTo(orientation(a))>.00001)
    peak=Math.max(peak,Math.abs(a.bank)*toDeg)
  }
  assert.ok(peak<12)
  assert.ok(Math.abs(a.lookX)*toDeg<.05)
})
test('辅助转弯、收杆和油门都有代价，短时间松杆不清除积累的负荷',()=>{
  const hard=holdingTurn(physics),ease=holdingTurn(physics,.5,true)
  assert.ok(hard.half>5&&hard.half<10&&hard.half<ease.half)
  assert.ok(ease.kmh8>hard.kmh8+10&&holdingTurn(physics,1).kmh8>ease.kmh8)
  const s=free(),a=run(s,60,{right:1,lever:1})
  const early=a.normalG
  run(s,4*HZ,{right:1,lever:1})
  assert.ok(a.sustained>.75&&a.normalG<early-.5)
  run(s,1,{manual:true})
  assert.ok(a.sustained>.7)
  run(s,6*HZ,{level:true})
  assert.ok(a.sustained<.05)
})
test('倒飞时 W 俯冲、S 拉起仍按当前机身坐标处理',()=>{
  for(const sign of [1,-1]){
    const s=free(),a=s.p[0]
    a.bank=Math.PI
    const controls=new FlightControls()
    controls.down(sign===1?'pull':'dive',false)
    for(let i=0;i<25;i++)step(s,[controls.steer(a,false,[0,0]),{}])
    assert.ok(a.pitch*sign<-.04&&a.vy*sign<0)
  }
})
test('直控可拉到失速，松杆恢复，改变姿态时保持速度方向连续',()=>{
  const s=free(),a=s.p[0]
  a.speed=110;a.y=1800;trimStart(a)
  run(s,HZ,{bodyAxes:true,up:1,lowAssist:false})
  assert.ok(a.stalled&&a.alpha>.27)
  const previous=[a.vx,a.vy,a.vz]
  run(s,1,{level:true,lever:1,lowAssist:false})
  assert.ok(Math.hypot(a.vx-previous[0],a.vy-previous[1],a.vz-previous[2])<3)
  run(s,6*HZ,{level:true,lever:1,lowAssist:false})
  assert.ok(!a.stalled&&a.stall===0&&a.speed>115)
})
test('自动翻滚通过实际滚转速度完成，途中接管没有清零旋转惯性',()=>{
  const s=free(),a=run(s,1,{roll:1})
  run(s,40,{})
  assert.ok(a.rollRemaining>0&&a.rollVelocity>2&&a.spin===0)
  const saved=clone(s),fork=clone(saved)
  const controls=new FlightControls()
  controls.lever=a.lever
  for(let i=0;i<150;i++){
    const command=controls.steer(a,false,[0,0])
    step(s,[command,{}]);step(fork,[command,{}])
  }
  assert.deepEqual(s,fork)
  assert.ok(saved.p[0].rollRemaining>0&&a.rollRemaining===0&&Math.abs(a.bank)<.02)
})
test('自由飞行触地重生保留规则和油门，清除上一段负荷',()=>{
  const s=free(),a=s.p[0]
  a.y=-20;a.sustained=.87
  run(s,1,{lever:.4})
  assert.ok(a.realistic&&a.y>300&&a.lever===.4&&a.sustained===0)
  assert.ok(Math.abs(a.speed-Math.hypot(a.vx,a.vy,a.vz))<1e-8)
})
test('两版同输入试飞均能接管，插帧不改变源状态，预设表演航线保持原版',()=>{
  const old=flyTour('handling',{}),next=flyTour('handling',{physics})
  assert.equal(old.frames.length,23*HZ+1)
  assert.equal(next.chapters[next.keys.indexOf('dive')],16*HZ)
  assert.equal(old.frames.length,next.frames.length)
  assert.ok(next.frames[106].p[0].realistic&&!old.frames[106].p[0].realistic)
  assert.ok(Math.abs(old.frames[106].p[0].bank-next.frames[106].p[0].bank)>.3)
  const snapshot=clone(next.frames[106])
  const result=interpolate(next.frames[105],next.frames[106],.5)
  assert.notEqual(result.p[0].normalG,snapshot.p[0].normalG)
  assert.deepEqual(snapshot,next.frames[106])
  assert.ok(!flyTour('tour',{physics}).frames[0].p[0].realistic)
})
test('1280 × 720 追尾对照试飞中，五架机两套规则的翼尖均在回放条上方',()=>{
  const cam=new PerspectiveCamera(56,16/9,.35,48000)
  for(const jet of jetIds)for(const mode of [undefined,physics]){
    const {tip}=fleet[jet]
    const [,front,rear,height]=sectionAt(jet,tip)
    let bottom=0
    for(const s of flyTour('handling',{physics:mode,blue:{jet}}).frames){
      const a=s.p[0]
      chase(cam,a,s.tick/HZ,1,false,false,false,1,0,720)
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      const pose=orientation(a),centre=position(a)
      for(const x of [-tip,tip])for(const z of [front,rear]){
        const p=new Vector3(x,height,z).applyQuaternion(pose).add(centre).project(cam)
        bottom=Math.max(bottom,360*(1-p.y))
      }
    }
    assert.ok(bottom<600,jet+' '+mode+' '+bottom)
  }
})
test('石峰回放两侧机翼留在底栏之上，接管只改变构图，镜头方向与实飞相同',()=>{
  const frames=exhibition(0,configure({physics:'realistic',map:'pillars'}))
  assert.ok(frames.length>1849)
  assert.equal(reviewBlend(true,false),1)
  assert.equal(reviewBlend(true,true),0)
  assert.equal(reviewBlend(false,false),0)
  for(const [width,h,top] of [[1280,720,604],[960,540,430]]){
    const camera=()=>new PerspectiveCamera(56,width/h,.34,42000)
    const cam=camera()
    let lowest=0
    for(const s of frames.slice(0,-1))for(const a of s.p){
      chase(cam,a,s.tick/HZ,1,false,false,false,1,0,h,reviewBlend(true,false))
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      const q=orientation(a),p=position(a)
      for(const [x,front,rear,y] of wings[a.jet])for(const side of [-1,1])for(const z of [front,rear]){
        const tip=new Vector3(x*side,y,z).applyQuaternion(q).add(p).project(cam)
        lowest=Math.max(lowest,h*(1-tip.y)/2)
      }
    }
    assert.ok(lowest<top-8,lowest+' / '+top)
    const a=frames[1849].p[0],reference=camera(),original=clone(frames[1849])
    chase(reference,a,1849/HZ,1,false,false)
    let previous=Infinity
    for(let i=0;i<=21;i++){
      const blend=reviewBlend(false,false,i/HZ)
      chase(cam,a,1849/HZ,1,false,false,false,1,0,h,blend)
      const gap=cam.position.distanceTo(reference.position)
      assert.ok(cam.quaternion.angleTo(reference.quaternion)<1e-6)
      assert.ok(gap<=previous+1e-7)
      if(i===0)assert.ok(gap>2)
      if(i===21)assert.equal(gap,0)
      previous=gap
    }
    assert.deepEqual(frames[1849],original)
  }
})
test('自编程序与键盘可给出相同的机身输入，按相同的飞行规则推进',async()=>{
  const script=await compile('function pilot(v){return {bodyAxes:true,bankKey:1,rudder:-1,up:1,thrust:0}}')
  const s=free(),f=clone(s),keys=new FlightControls()
  for(const k of ['pull','bankRight','yawLeft'])keys.down(k,false)
  try{
    let cmd
    for(let i=0;i<HZ;i++){
      if(i%BRAIN===0)cmd=script.tick(sense(f,0))
      step(s,[keys.steer(s.p[0],false,[0,0]),{}]);step(f,[cmd,{}])
    }
    assert.deepEqual(s,f)
  }finally{script.dispose()}
})
test('旧局最后四秒接管，重飞点不落入电脑时段，原始比赛保持不变',()=>{
  const frames=exhibition(1237,configure({map:'fjord'})),tick=146*HZ
  const s=clone(frames[tick]),p=frames.slice(0,tick+1),keys=new FlightControls()
  const original=structuredClone([frames[tick],frames.at(-1)])
  keys.lever=s.p[0].lever
  let red
  while(s.winner===null){
    if(s.tick%BRAIN===0)red=bot(sense(s,1),'ace')
    step(s,[keys.steer(s.p[0],false,[0,0]),red])
    p.push(clone(s))
  }
  assert.equal(practicePoint(p,0,0,tick),tick)
  assert.deepEqual([frames[tick],frames.at(-1)],original)
  const collision=frames.find(f=>f.collision?.tick===f.tick)
  assert.equal(collision.tick,5737)
  assert.deepEqual(collision.collision.loss,[48,30])
  assert.deepEqual(frames[tick].p.map(x=>x.life),[2,60])
  assert.deepEqual(frames.at(-1).p.map(x=>x.life),[2,60])
})
