import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,PerspectiveCamera,Scene,Vector3} from 'three'
import {ahead,clone} from '../src/core.ts'
import {packed} from '../src/payload.ts'
import {jetIds} from '../src/fleet.ts'
import {muzzle,gunPort} from '../src/gunMount.ts'
import {sampleBurst,BurstPreview} from '../src/gunPreview.ts'
import {Effects} from '../src/effects.ts'
import {interpolate,replayBetween} from '../src/interpolate.ts'
import {beamOf} from '../src/beam.ts'
import {BeamSound,launchCues,shotGroup} from '../src/weaponMix.ts'
import {effectRate,effectSample} from '../src/impactAudio.ts'
import {beginGroup} from '../src/e6/armament.ts'
import {runs} from '../src/e6/weapons.ts'
import {e6Step as fly,e5Step as legacy} from '../tools/envelope/physical.mjs'

const trial=(free=true,jet='falcon',run=fly)=>{
  const blue=packed({jet,gun:'laser',missile:'horizon'},'PPMMSSLB')
  const s=run.create(free,100,{blue,physics:'realistic'})
  const [a,b]=s.p
  if(!free){
    Object.assign(a,{x:0,y:1500,z:0,yaw:0,speed:180});run.trim(a)
    Object.assign(b,muzzle(a).addScaledVector(ahead(a),300),{yaw:0,speed:180});run.trim(b)
  }
  return s
}
const lens=new PerspectiveCamera(55,16/9,.3,20000)
lens.position.set(0,1504,33)
function ends(batch){
  const matrix=new Matrix4()
  batch.getMatrixAt(0,matrix)
  return [0,1].map(z=>new Vector3(0,0,z).applyMatrix4(matrix))
}

test('E6 · 五机实时光束从可见发射口贯穿到记录终点，切镜与倒放无残迹',()=>{
  const fx=new Effects(new Scene())
  assert.ok(fx.combatMaterials().includes(fx.beams))
  for(const jet of jetIds){
    const s=trial(true,jet),history=[clone(s)]
    for(let i=0;i<4;i++){
      fly(s,[{fire:i<3,pod:false,rudder:.7,lever:1},{}])
      history.push(clone(s))
    }
    const frozen=structuredClone(history)
    for(const t of [1,2,3,4,1]){
      const current=history[t]
      for(const frame of [current,interpolate(history[t-1],current,.42)]){
        fx.draw(frame,history,lens,720,0)
        assert.equal(fx.traces.count+fx.muzzles.count,0)
        assert.equal(fx.beams.visible,t!==4)
        if(t===4)continue
        const a=frame.p[0],beam=beamOf(a),[start,end]=ends(fx.beams)
        assert.ok(start.distanceTo(muzzle(a))<.001)
        assert.ok(end.distanceTo(beam)<.001)
        assert.ok(end.distanceTo(start.clone().addScaledVector(ahead(a),1050))<.001)
      }
    }
    fx.draw(history[1],history,lens,720,.1)
    assert.equal(fx.beams.visible,false)
    assert.deepEqual(history,frozen)
  }
})

test('E6 · 开束、命中和停射按回放时钟切换，不提前穿机或每帧打出碎片',()=>{
  const s=trial(false),history=[clone(s)],fx=new Effects(new Scene())
  for(let i=0;i<9;i++){
    fly(s,[{fire:i<8,pod:false,lever:1},{lever:1}])
    history.push(clone(s))
  }
  assert.equal(beamOf(replayBetween(history[0],history[1],.999).p[0]),undefined)
  for(const tick of [1,3,7,8,2]){
    const frame=history[tick]
    assert.equal(frame.p[0].laserBeam.hit,true)
    assert.equal(frame.contacts.length,1)
    fx.draw(frame,history,lens,720,0)
    assert.equal(fx.beams.count,1)
    assert.equal(fx.traces.count+fx.muzzles.count+fx.embers.count+fx.chips.count,0)
    assert.ok(ends(fx.beams)[1].distanceTo(frame.contacts[0])<.001)
    const sample=replayBetween(frame,history[tick+1],.71)
    assert.equal(sample.contacts.length,0)
    assert.equal(beamOf(sample.p[0]).hit,true)
  }
  assert.equal(beamOf(history[9].p[0]),undefined)
})

test('E6 · 机库直接使用本版试射，旧版星弦仍为离散脉冲',()=>{
  const scene=new Scene(),studio=new BurstPreview(scene)
  const burst=sampleBurst('volt','laser',fly)
  assert.equal(burst.filter(s=>beamOf(s.a)).length,16)
  assert.equal(burst.filter(s=>s.power).length,0)
  assert.ok(sampleBurst('volt','laser',legacy).some(s=>s.power&&!beamOf(s.a)))
  studio.play('volt','laser',fly)
  for(let i=0;i<18;i++){
    studio.advance(1/12)
    assert.equal(studio.beam.visible,i>=4)
    assert.equal(studio.flash.visible,false)
    if(i>=4)assert.ok(ends(studio.beam)[0].distanceTo(gunPort('volt'))<.001)
  }
  studio.stop()
  assert.ok(scene.children.every(m=>!m.visible))
})

test('E6 · 光束连续使用一个声源，联动吊舱独立发声，松手与静音及时收音',()=>{
  const s=trial(),sound=new BeamSound(),history=[clone(s)]
  const starts=[],stops=[],param=()=>({cancelScheduledValues(){},setTargetAtTime(){}})
  const ctx={currentTime:0,createGain:()=>({gain:param(),connect(){}}),
    createBufferSource:()=>({connect(node){return node},playbackRate:param(),start(t){starts.push(t)},stop(t){stops.push(t)}})}
  const play=fire=>{
    fly(s,[{fire,pod:true},{}]);history.push(clone(s));ctx.currentTime=s.tick/60
    sound.update(ctx,{},()=>({}),s,0,false)
  }
  for(let i=0;i<20;i++)play(true)
  assert.equal(starts.length,1)
  assert.deepEqual(shotGroup(s,0,0,0,false,history).map(c=>c.kind),Array(6).fill('pod'))
  play(false);assert.equal(stops.length,1)
  play(true);assert.equal(starts.length,2)
  sound.stop(ctx.currentTime)
  assert.equal(stops.length,2)
  assert.ok(stops[1]-ctx.currentTime<.05)
  const bed=effectSample('beam',0)
  assert.ok(bed.length>effectRate)
  assert.ok(Math.abs(bed[0]-bed.at(-1))<1e-6)
  assert.ok(bed.some(v=>Math.abs(v)>.08))
})

test('E6 · 长空先离架再点火，换组不改声画，滑行和回拨不留下未来尾焰',()=>{
  const s=trial(),fx=new Effects(new Scene()),history=[clone(s)]
  fly(s,[{},{}]);beginGroup(s,0);history.push(clone(s))
  const {ignition,burn}=runs.horizon
  for(let i=0;i<ignition+burn+1;i++){
    fly(s,[{select:'swift'},{}]);history.push(clone(s))
  }
  const launch=launchCues(history[1],0,0,false,history)
  assert.deepEqual(launch.map(c=>c.kind),['eject','release'])
  const t=1+ignition
  assert.equal(history[t].p[0].missile,'swift')
  assert.equal(history[t].projectiles[0].card,'horizon')
  assert.deepEqual(launchCues(history[t],0,t-2,false,history).map(c=>c.kind),['rush','bloom'])
  assert.deepEqual(launchCues(history[t],0,t,false,history),[])
  const tracking=lens.clone()
  for(const [tick,count] of [[10,0],[t-1,0],[t,1],[t+burn-1,1],[t+burn,0],[t+4,1],[t-1,0]]){
    const item=history[tick].projectiles[0]
    tracking.position.set(item.x+8,item.y+3,item.z+16)
    fx.draw(history[tick],history,tracking,720,0)
    assert.equal(fx.exhaust.count,count,'尾焰帧 '+tick)
    if(tick<t)assert.equal(fx.vapour.visible,false)
  }
  const sample=replayBetween(history[t-1],history[t],.8)
  fx.draw(sample,history,tracking,720,0)
  assert.equal(fx.exhaust.count,0)
  // More than two missiles from the same wing can share the camera.
  const crowd=clone(history[t])
  crowd.projectiles=Array.from({length:5},(_,i)=>({...crowd.projectiles[0],id:100+i,x:10*i}))
  fx.draw(crowd,history,tracking,720,0)
  assert.equal(fx.exhaust.count,5)
  assert.equal(fx.streaks.filter(m=>m.visible).length,5)
})
