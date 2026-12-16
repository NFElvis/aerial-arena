import test from 'node:test'
import assert from 'node:assert/strict'
import {create,HZ} from '../src/core.ts'
import {advanceEnding,endingPlan,endingShot} from '../src/duelEnd.ts'
import {FinaleMix,contactWave,exteriorLoop,finaleRate} from '../src/finaleAudio.ts'

function replayFixture(reason='触地'){
  const s=create(false,12,{physics:'realistic'})
  const [a,b]=s.p
  a.y=860;a.z=20;a.x=0;a.vx=0;a.vy=0;a.vz=-260;a.speed=260;a.throttle=.7
  b.y=810;b.x=130;b.z=35;b.vx=0;b.vy=0;b.vz=-260;b.speed=260;b.throttle=.2
  const frames=[structuredClone(s)]
  for(let i=1;i<HZ*4;i++){
    s.tick=i
    a.z+=a.vz/HZ;b.z+=b.vz/HZ
    frames.push(structuredClone(s))
  }
  s.winner=1;s.reason=reason
  if(reason!=='时间结束'){
    a.life=0;a.crashed=reason==='触地'
  }
  frames[s.tick]=s
  const plan=endingPlan(s,0,null,frames)
  const frame=(elapsed,extra={})=>{
    const shot=endingShot(plan,frames,elapsed)
    return {...shot,elapsed,eye:{x:-35,y:860,z:shot.image.p[0].z},right:{x:1,y:0,z:0},cut:'detail',plan,...extra}
  }
  return {frame,plan,frames,s}
}

test('终场按真实镜头距离衰减并收窄高频，声像跟随镜头右轴，保留双机独立音调',()=>{
  const {frame}=replayFixture()
  const t=.32,s=frame(t)
  const near=new FinaleMix().step(s)
  const far=new FinaleMix().step({...s,eye:{...s.eye,x:-240}})
  assert.ok(near.jets[0].gain>2*far.jets[0].gain)
  assert.ok(near.jets[0].cutoff>far.jets[0].cutoff+500)
  assert.ok(near.jets[0].pan>.8&&far.jets[0].pan>.8)
  const reverse=new FinaleMix().step({...s,right:{x:-1,y:0,z:0}})
  assert.equal(reverse.jets[0].pan,-near.jets[0].pan)
  assert.notEqual(near.jets[0].rate,near.jets[1].rate)
  assert.ok(near.air.gain>0)
})

test('正常相对运动产生可控的接近/远离变化，切镜不会被当成超高速移动',()=>{
  const {frame}=replayFixture(),t=.58,dt=.016
  const start=frame(t),next=frame(t+dt)
  function drift(x,cut=start.cut){
    const mix=new FinaleMix()
    mix.step(start)
    return mix.step({...next,cut,eye:{...next.eye,x}}).jets[0].rate
  }
  assert.ok(drift(-30)>drift(-35))
  assert.ok(drift(-40)<drift(-35))
  assert.equal(drift(-30,'wide'),drift(-1150,'wide'))
})

test('出局瞬间只有真实连续时钟触发一次，暂停、快进、倒带不补发，定时结算不加入声场',()=>{
  const {frame,plan,frames}=replayFixture(),mix=new FinaleMix()
  const before=structuredClone(frames)
  mix.step(frame(plan.burst-.01))
  const arriving=mix.step(frame(plan.burst))
  assert.equal(arriving.impact.kind,'ground')
  assert.ok(arriving.impact.delay>0&&arriving.impact.delay<.2)
  assert.ok(arriving.impact.pan>0)
  assert.ok(!mix.step(frame(plan.burst)).impact)
  assert.ok(!mix.step(frame(plan.burst+.02)).impact)
  assert.ok(!mix.step(frame(plan.burst-.02)).impact)
  assert.ok(mix.step(frame(plan.burst+.01)).impact)
  mix.reset()
  assert.ok(!mix.step(frame(plan.burst+.01)).impact)
  mix.step(frame(0))
  assert.ok(!mix.step(frame(plan.burst+.05)).impact)
  const timed=replayFixture('时间结束')
  assert.equal(mix.step(timed.frame(0)),undefined)
  assert.deepEqual(frames,before)
})

test('完整播放既有地面触地和滑坠均有衔接，到达结尾不残留反复循环',()=>{
  for(const reason of ['触地','生命归零']){
    const {frame,plan}=replayFixture(reason),mix=new FinaleMix()
    let t=0,count=0,late
    while(t<plan.duration){
      t=Math.min(plan.duration,advanceEnding(plan,t,1/HZ))
      late=mix.step(frame(t))
      if(late.impact)count++
      assert.ok([...late.jets,late.air].every(v=>Object.values(v).every(Number.isFinite)))
    }
    assert.equal(count,1)
    assert.equal(late.air.gain,0)
    assert.ok(late.jets.every(v=>v.gain===0))
  }
})

test('现场声床自生成、可重建，双声道并非同源复制，首尾连续且音量有余量',()=>{
  for(const [air,channel] of [[true,0],[true,1],[false,0]]){
    const x=exteriorLoop(air,channel)
    assert.equal(x.length,3*finaleRate)
    assert.deepEqual(x,exteriorLoop(air,channel))
    assert.ok(x.every(v=>Number.isFinite(v)&&Math.abs(v)<.9))
    assert.ok(Math.abs(x[0]-x.at(-1))<1e-6)
    const energy=Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length)
    assert.ok(energy>.06&&energy<.3,energy)
  }
  assert.notDeepEqual(exteriorLoop(true,0),exteriorLoop(true,1))
  const cues=['breakup','ground','burn','wing','spiral','glide'].map(kind=>{
    const x=contactWave(kind)
    assert.deepEqual(x,contactWave(kind))
    assert.equal(Math.abs(x[0]),0)
    assert.ok(Math.abs(x.at(-1))<.001)
    assert.ok(x.every(y=>Math.abs(y)<.87))
    return Math.sqrt(x.reduce((sum,v)=>sum+v*v,0)/x.length)
  })
  assert.equal(new Set(cues).size,6)
  assert.ok(cues[0]>cues[4]&&cues[1]>cues[4])
})
