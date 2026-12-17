import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Scene,PerspectiveCamera} from 'three'
import {create,step,clone,position,orientation,sense,toDeg} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {matchSetup} from '../src/catalog.ts'
import {spawnPiece} from '../src/projectiles.ts'
import {grazePoints} from '../src/payload.ts'
import {replayBetween} from '../src/interpolate.ts'
import {Effects} from '../src/effects.ts'
import {drawLoadVision} from '../src/loadVision.ts'
import {contactTake,recentContact,strikeCues} from '../src/strikeAudio.ts'

const zones={port:[-5,.16,2],starboard:[5,.16,2],tail:[2.6,2.4,5],hull:[0,0,-4],engine:[.8,0,5]}
function sample(){
  const s=create(false,0,matchSetup())
  Object.assign(s.p[1],{x:0,y:1600,z:0,yaw:0,vz:-185,speed:185})
  trimStart(s.p[1])
  return s
}
function touch(s,part,power=34){
  const a=s.p[1],v=position(a).add(new Vector3(...zones[part]).applyQuaternion(orientation(a)))
  spawnPiece(s,0,power>8?0:-1)
  Object.assign(s.projectiles.at(-1),{x:v.x,y:v.y,z:v.z,power})
}
function empty(s,n=1){
  for(let i=0;i<n;i++)step(s,[{},{}])
}
test('真实接触按机体系保存，命中时机身不瞬移，下一步才产生额外角速度的姿态变化',()=>{
  for(const part of Object.keys(zones)){
    const s=sample(),clean=clone(s)
    touch(s,part)
    const prior=clone(s)
    empty(s);empty(clean)
    const a=s.p[1]
    assert.equal(a.life,66);assert.equal(a.hitPart,part)
    assert.deepEqual(position(a),position(clean.p[1]))
    assert.deepEqual(orientation(a),orientation(clean.p[1]))
    assert.equal(s.contacts[0].part,part)
    const mark=s.strikes[0].sites[part]
    assert.ok(new Vector3(mark.x,mark.y,mark.z).distanceTo(new Vector3(...zones[part]))<1e-6)
    assert.equal(replayBetween(prior,s,.999).strikes,undefined)
    assert.equal(sense(s,0).self.sites,undefined)
    empty(s,12)
    if(part==='tail')assert.ok(Math.abs(a.yaw*toDeg)>.6)
    if(part==='engine')assert.ok(a.pitch<0&&Math.abs(a.yaw*toDeg)>.12)
    if(part==='hull')assert.ok(Math.abs(a.bank)<1e-5&&Math.abs(a.pitch*toDeg)<.3)
  }
})
test('左右翼沉降对称，可自行收住，同时受击抵消，轻弹与擦伤不连续抢杆',()=>{
  const run=parts=>{
    const s=sample()
    for(const part of parts)touch(s,part)
    empty(s,13);const bank=s.p[1].bank*toDeg
    empty(s,48)
    return [bank,s.p[1].bank*toDeg]
  }
  const [left,recovered]=run(['port']),[right]=run(['starboard'])
  assert.ok(left>3.5&&left<6&&Math.abs(left+right)<.01)
  assert.ok(recovered<left*.6)
  assert.ok(Math.abs(run(['port','starboard'])[0])<.02)
  const light=sample(),plain=clone(light)
  touch(light,'port',2)
  empty(light);empty(plain)
  assert.equal(light.p[1].rollVelocity,plain.p[1].rollVelocity)
  const graze=sample()
  graze.p[0].missile='nova'
  spawnPiece(graze,0,0)
  Object.assign(graze.projectiles.at(-1),{x:12,y:1600,z:0})
  empty(graze)
  assert.ok(graze.contacts[0].splash)
  assert.equal(graze.strikes[0].loss,grazePoints)
  assert.deepEqual(graze.strikes[0].sites,{})
  assert.equal(graze.p[1].pitchVelocity,plain.p[1].pitchVelocity)
})
test('主要烧蚀点不会被小弹移动，换机与接管的痕迹互相独立',()=>{
  const s=sample()
  touch(s,'port',8);empty(s)
  const branch=clone(s),mark=branch.strikes[0].sites.port
  assert.ok(Object.isFrozen(mark))
  touch(s,'port',2);empty(s)
  assert.equal(s.strikes[0].sites.port,mark)
  touch(s,'tail',8);empty(s)
  assert.ok(s.strikes[0].sites.tail)
  assert.ok(!branch.strikes[0].sites.tail)
  touch(branch,'starboard',8);empty(branch)
  assert.ok(!s.strikes[0].sites.starboard)
})
test('碎屑和火星按记录重建，左右扇面相反，烟迹不读未来或遮挡前的旧帧',()=>{
  const fx=new Effects(new Scene()),cam=new PerspectiveCamera(56,16/9,.2,18000)
  cam.position.set(0,1606,28)
  function draw(history,tick,since=0){
    fx.draw(history[tick],history,cam,720,0,0,since)
    const n=fx.embers.count
    return {n,streaks:[...fx.embers.instanceMatrix.array.slice(0,n*16)],
      chips:fx.chips.count,fog:[...fx.fog.xyz.slice(0,fx.fog.geom.drawRange.count*3)]}
  }
  for(const part of ['port','starboard','tail','engine','hull']){
    const s=sample(),history=[clone(s)]
    touch(s,part)
    for(let i=0;i<10;i++){empty(s);history.push(clone(s))}
    const copy=structuredClone(history)
    const seen=draw(history,5)
    assert.ok(seen.n>=3&&seen.chips>0&&seen.fog.length>0)
    assert.ok(seen.streaks.every(Number.isFinite))
    const x=seen.streaks[12]
    if(part==='port')assert.ok(x< -4)
    if(part==='starboard')assert.ok(x>4)
    assert.equal(draw(history,0).n,0)
    assert.deepEqual(draw(history,5,Infinity),{n:0,streaks:[],chips:0,fog:[]})
    assert.deepEqual(draw(history,5),seen)
    assert.deepEqual(history,copy)
  }
})
test('部位音色、左右声像、擦伤强度和丢帧后的有效事件分开判定',()=>{
  const render=(part,graze=false)=>strikeCues({part,side:1,power:graze?8:34,heavy:true,graze},2,true,0,true)
  assert.deepEqual(Object.keys(zones).map(part=>render(part)[0].kind),['shear','shear','fin','shell','motor'])
  assert.ok(render('port')[0].pan<-.65&&render('starboard')[0].pan>.65)
  assert.ok(render('hull').every(x=>x.pan===0))
  assert.ok(!render('hull',true).some(x=>x.kind==='shock'))
  assert.ok(render('engine').some(x=>x.kind==='shock'))
  assert.ok(new Set(Array.from({length:20},(_,k)=>contactTake(k*4*32))).size>=3)
  const s=sample(),history=[clone(s)]
  touch(s,'tail');empty(s);history.push(clone(s))
  touch(s,'port',2);empty(s);history.push(clone(s))
  assert.equal(recentContact(s,0,0,history).part,'tail')
  assert.equal(recentContact(s,0,1,history).part,'port')
  assert.equal(recentContact(s,1,0,history),undefined)
  assert.equal(recentContact(s,0,2,history),undefined)
  assert.equal(recentContact(s,0,4,history),undefined)
  assert.equal(recentContact({...s,tick:28},0,0,history),undefined)
})
test('持续高过载的黑视往内收，准星中心保持透明，松杆清空，负过载仍为原红视',()=>{
  const render=(dark,red=0)=>{
    let mode='',radii=[],stops=[]
    const grad={addColorStop:(t,color)=>stops.push([t,Number(color.split(',').at(-1).slice(0,-1))])}
    const ctx=new Proxy({createRadialGradient(...args){mode='dark';radii=args;return grad},
      createLinearGradient(){mode='red';return grad}},{get:(o,k)=>o[k]??(()=>{})})
    drawLoadVision(ctx,1280,720,{dark,red})
    return {mode,radii,stops}
  }
  const max=render(1),mild=render(.4)
  assert.equal(max.mode,'dark')
  assert.ok(max.radii[2]>=.29&&max.radii[2]<mild.radii[2])
  assert.equal(max.stops[0][1],0)
  assert.ok(max.stops.at(-1)[1]>.67&&max.stops.at(-1)[1]<.9)
  assert.equal(render(0).mode,'')
  assert.equal(render(0,1).stops[0][1],.49)
})
