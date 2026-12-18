import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Scene, Vector3} from 'three'
import {position,orientation} from '../src/core.ts'
import {storeLength} from '../src/airframe.ts'
import {lastContact} from '../src/aftermath.ts'
import {Effects} from '../src/effects.ts'
import {contactPoint} from '../src/contactArt.ts'
import {detonation} from '../src/detonation.ts'
import {splitAt} from '../src/wreckage.ts'
import {exhibition} from '../src/exhibition.ts'
import {matchSetup} from '../src/catalog.ts'
import {endingPlan,endingShot,advanceEnding} from '../src/duelEnd.ts'

function scene(map,seed){
  const setup=matchSetup(new URLSearchParams({map,physics:'realistic'}))
  const frames=exhibition(seed,setup),last=frames.at(-1)
  const plan=endingPlan(last,0,null,frames)
  const hit=lastContact(last,plan.subject)
  return {frames,plan,hit,last,a:last.p[plan.subject]}
}

test('云岬 5 · 命中前一毫秒弹头抵达受损喷口，烟迹从喷口后端开始，原始记录保持不变',()=>{
  const {last,hit,plan,frames,a}=scene('coast',5)
  assert.equal(hit.part,'engine')
  assert.equal(hit.card,'standard')
  const prior=JSON.stringify(frames.slice(-2))
  const world=new Vector3(hit.x,hit.y,hit.z)
  const anchor=new Vector3(hit.lx,hit.ly,hit.lz).applyQuaternion(orientation(a)).add(position(a))
  assert.ok(world.distanceTo(anchor)>1.75)
  assert.ok(contactPoint(hit,a).distanceTo(anchor)<1e-8)
  assert.deepEqual(contactPoint({...hit,splash:true},a),world)
  const frame=endingShot(plan,frames,plan.pre-.001).image
  const missile=frame.projectiles.find(p=>p.id===hit.id)
  const sample=new Vector3(missile.x,missile.y,missile.z)
  assert.equal(frame.contacts.length,0)
  assert.ok(sample.distanceTo(anchor)<.05)
  const draw=new Effects(new Scene()),camera=new PerspectiveCamera(58,16/9,.35,48000)
  camera.position.copy(anchor).add(new Vector3(0,22,18))
  camera.lookAt(anchor);camera.updateMatrixWorld()
  draw.draw(frame,frames,camera,720,0)
  const model=draw.streaks[2*missile.owner+missile.lane%2]
  model.updateMatrixWorld()
  const tip=new Vector3(0,0,-1.62).applyMatrix4(model.matrixWorld)
  assert.ok(tip.distanceTo(anchor)<.34)
  const motor=new Vector3(0,0,1.54+.07/storeLength(hit.card)).applyMatrix4(model.matrixWorld)
  const plume=new Vector3().fromBufferAttribute(draw.vapour.geometry.attributes.position,1)
  assert.ok(plume.distanceTo(motor)<.002)
  assert.equal(JSON.stringify(frames.slice(-2)),prior)
})

test('赤砂 21 · 命中后 100 到 155 毫秒解体，时间不回退，低帧率也能看到接触',()=>{
  const {plan,frames,hit}=scene('canyon',21)
  assert.equal(plan.rupture,true)
  assert.equal(hit.kind,'chaser')
  let first,previous=-1
  for(let i=-120;i<=950;i++){
    const shot=endingShot(plan,frames,plan.pre+i/1000)
    assert.ok(shot.effect>=previous)
    if(shot.effect>=splitAt)first??=i
    if(i<0)assert.equal(shot.image.winner,null)
    previous=shot.effect
  }
  assert.ok(first>=100&&first<=155)
  assert.equal(advanceEnding(plan,plan.pre-.05,.45),plan.pre)
  assert.equal(advanceEnding(plan,plan.pre,.45),plan.burst)
  assert.equal(endingShot(plan,frames,plan.pre).effect,0)
})

test('飞行与回放的直击爆燃可复算，减弱闪光时没有强光，近炸和未接触不冒充直击',()=>{
  const {a,hit}=scene('coast',5)
  function sample(age,quiet=false,mark=hit){
    const dots=[],camera=new PerspectiveCamera(55,16/9,.35,48000)
    const origin=contactPoint(hit,a)
    camera.position.copy(origin).add(new Vector3(10,9,23));camera.lookAt(origin);camera.updateMatrixWorld()
    const track=kind=>(p,...args)=>dots.push([kind,...p.toArray(),...args])
    detonation(mark,a,age,{camera,px:560,height:648,light:track('light'),smoke:track('smoke')},quiet,true)
    return dots
  }
  const burst=sample(.08)
  assert.ok(burst.some(d=>d[0]==='smoke')&&burst.some(d=>d[0]==='light'))
  assert.ok(burst.every(d=>d.slice(1).every(Number.isFinite)))
  assert.ok(sample(.08,true).every(d=>d[0]==='smoke'))
  for(const t of [-.001,.61,Infinity,NaN])assert.deepEqual(sample(t),[])
  for(const change of [{splash:true},{kind:'bolt'},{part:undefined}])assert.deepEqual(sample(.08,false,{...hit,...change}),[])
  sample(.33)
  assert.deepEqual(sample(.08),burst)
})
