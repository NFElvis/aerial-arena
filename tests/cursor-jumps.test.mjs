import assert from 'node:assert/strict'
import test from 'node:test'
import {angle,clone,create,HZ,step} from '../src/core.ts'
import {ground} from '../src/terrain.ts'
import {FlightControls} from '../src/controls.ts'
import {FlightMouse,LockedMotion} from '../src/mouseLock.ts'
import {pointerBank,SkyCursor,steeringCue} from '../src/steering.ts'
import {flyTour} from '../src/tour.ts'
import {rig} from '../tools/full-power.mjs'
import {ridgeTrial} from '../tools/cursor-check.mjs'

const sample=(t,x,y=0)=>({timeStamp:t,movementX:x,movementY:y})
const idle={dx:0,dy:0}
function steady(){
  const m=new LockedMotion()
  m.read(sample(1,1));m.read(sample(3,2))
  return m
}
test('锁鼠过滤单个异常位移，真实连续大拉、反打和停顿后起手不丢距离',()=>{
  const m=steady()
  assert.deepEqual(m.read(sample(5,480,-180)),idle)
  assert.deepEqual(m.read(sample(8,1,-2)),{dx:1,dy:-2})
  assert.equal(m.rejected,1)
  assert.deepEqual(m.read(sample(12,0,310)),idle)
  assert.deepEqual(m.read(sample(14,0,215)),{dx:0,dy:525})
  assert.deepEqual(m.read(sample(17,0,-380)),{dx:0,dy:-380})
  assert.deepEqual(m.read(sample(120,640)),{dx:640,dy:0})
  const fresh=steady()
  fresh.read(sample(4,900))
  fresh.reset()
  assert.deepEqual(fresh.read(sample(5,190)),{dx:190,dy:0})
})
test('合并输入只处理一份，保留一帧内的真实快速大幅上下移动',()=>{
  for(const sign of [-1,1]){
    const m=steady()
    const parts=Array.from({length:8},(_,j)=>sample(j+4,0,sign*70))
    m.collect({pointerType:'mouse',timeStamp:11,getCoalescedEvents:()=>parts})
    assert.deepEqual(m.read(sample(11,0,sign*560)),{dx:0,dy:sign*560})
  }
  const m=steady()
  m.collect({pointerType:'mouse',timeStamp:7,getCoalescedEvents:()=>[sample(5,1),sample(6,512),sample(7,2)]})
  assert.deepEqual(m.read(sample(7,515)),{dx:3,dy:0})
})
test('原始输入不支持时回退常规锁鼠，拒绝授权和离场不会重复申请',async()=>{
  for(const state of ['supported','unsupported','refused','left','disabled']){
    const doc=new EventTarget(),calls=[]
    doc.hasFocus=()=>true
    const canvas={ownerDocument:doc,focus(){},requestPointerLock(opts){
      calls.push(opts)
      if(!opts||state==='supported')return Promise.resolve()
      return Promise.reject(new DOMException('lock',state==='refused'?'NotAllowedError':'NotSupportedError'))
    }}
    const lock=new FlightMouse(canvas,()=>{},()=>{},undefined,()=>state!=='disabled')
    lock.enter(true)
    if(state==='left')lock.leave()
    await Promise.resolve()
    if(state==='unsupported')doc.dispatchEvent(new Event('pointerlockerror'))
    assert.deepEqual(calls,state==='disabled'?[undefined]:state==='unsupported'?
      [{unadjustedMovement:true},undefined]:[{unadjustedMovement:true}])
    assert.equal(lock.state,state==='refused'?'failed':state==='left'?'off':'pending')
    lock.leave()
  }
})
const cue=(a,c,mode=0)=>steeringCue(a,1280,720,mode,false,{x:0,y:0},c)
test('雪峰前快速上下反打，不把相机、触地或低空保护混成鼠标大跳',()=>{
  const r=ridgeTrial()
  assert.ok(r.assisted&&r.resets===0&&r.spikes===0&&r.peak<12,JSON.stringify(r))
  const fallback=ridgeTrial('fjord',-75,1000,80,5,50)
  assert.ok(fallback.resets>0&&fallback.resetPeak<1&&fallback.spikes===0,JSON.stringify(fallback))
})
test('触地帧保留最新白圈偏移，接管也保留，输入和视角都没有时不制造白圈',()=>{
  for(const mode of [0,3,6]){
    const s=create(true,0,{map:'fjord',physics:'realistic'}),a=s.p[0]
    Object.assign(a,{y:1,pitch:-.5,bank:-1.13,horizon:-.32,zoom:.54})
    const c=new SkyCursor(),before={...a}
    c.move(a,76,105,720,1,pointerBank(a,mode,false),1280,mode!==0)
    const requested=cue(a,c,mode)
    step(s,[c.guide(a),{}])
    assert.ok(a.respawned)
    const blank=new SkyCursor()
    blank.rebase(before,a,1280,720,mode,false)
    assert.equal(blank.active,false)
    c.rebase(before,a,1280,720,mode,false)
    const resumed=new SkyCursor()
    resumed.resume(a)
    for(const target of [c,resumed,undefined]){
      const p=cue(a,target,mode)
      assert.ok(Math.hypot(requested.x-p.x,requested.y-p.y)<1e-6)
    }
    step(s,[resumed.guide(a),{}])
    assert.equal(a.respawned,false)
  }
})
test('俯仰接近竖直，平滑拖动与地平线小角度跨界不使白圈跳边',()=>{
  const {a,c,advance}=rig(666)
  let last={x:0,y:0}
  for(let i=0;i<620;i++){
    advance(6,-3)
    const p=cue(a,c.cursor)
    assert.ok(Math.hypot(p.x-last.x,p.y-last.y)<28,'tick '+i)
    last=p
  }
  a.pitch=.1;a.horizon=.04999
  const mouse=new SkyCursor()
  mouse.move(a,485,0,720,1,pointerBank(a,0,false),1280)
  const old=cue(a,mouse)
  a.horizon=.05001
  assert.ok(Math.abs(cue(a,mouse).y-old.y)<.1)
  for(const sign of [-1,1]){
    Object.assign(a,{pitch:sign*(Math.PI/2-.0001),yaw:0,horizon:0})
    const d=new SkyCursor()
    d.move(a,195,-96,720,1,0,1280)
    const p=cue(a,d)
    a.yaw=Math.PI;a.horizon=sign*Math.PI
    const q=cue(a,d)
    assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<1)
  }
})
test('雪峰示范真实越岭，片尾接管不会立刻回场，快照可复用',()=>{
  const tour=flyTour('ridge',{}),first=tour.frames[0].p[0]
  assert.equal(first.map,'fjord')
  assert.ok(Math.abs(angle(first.yaw+Math.PI/3))<1e-9&&first.lever===1)
  for(const {p:[a]} of tour.frames){
    assert.ok(!a.respawned&&!a.returnTurn&&!a.returnDive)
    assert.ok(a.y-ground(a.x,a.z,a.map)>80)
  }
  const last=tour.frames.at(-1),s=clone(last),c=new FlightControls(),a=s.p[0]
  c.cursor.resume(a);c.lever=a.lever
  for(let i=0;i<9*HZ;i++){
    step(s,[c.steer(a,false,[0,0]),{}])
    assert.ok(!a.respawned&&!a.returnTurn&&!a.returnDive)
  }
  assert.equal(last.tick,21*HZ)
})
