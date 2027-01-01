import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera} from 'three'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {advanceEnding,endingShot} from '../../src/duelEnd.ts'
import {director} from '../../src/finishStory.ts'
import {endPortrait} from '../../src/endPortrait.ts'
import {position} from '../../src/core.ts'
import {ground,obstacle} from '../../src/terrain.ts'
import {buildEnding141,sampleEnding141} from '../../src/raid/ending141.ts'
import {placeEnding141} from '../../src/raid/classicLens141.ts'

const e=await loadEngine(await buildEngine())
const kit={jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'}
async function replay(map,seed,n,rules){
  const s=e.createRaid({map,rules,seed,boss:'spar',limit:14400,team:Array(n).fill(kit),rivals:Array(n).fill(kit)})
  const rec=new e.Recorder(s.config)
  while(!s.winner){e.stepRaid(s);rec.append(s)}
  const p=new e.Projection(rec.finish(s))
  assert.ok(p.index())
  p.seek(Math.max(0,s.tick-217))
  const frames=[structuredClone(p.state)]
  while(p.next())frames.push(structuredClone(p.state))
  return {frames,last:frames.at(-1)}
}
const canyon=await replay('canyon',51007,2,'R14')

function verify({last,frames},pilot){
  const original=JSON.stringify(frames)
  const end=buildEnding141(last,frames,pilot)
  assert.ok(end)
  const {plan,actor,target,pair}=end
  const cuts=new Set()
  assert.equal(pair[plan.subject],target)
  assert.ok(pair.includes(actor))
  const checkpoints=[0,plan.pre-.001,plan.pre,plan.burst,plan.duration]
  if(plan.route)checkpoints.push(plan.route.release,plan.route.first,(plan.route.first+plan.wide)/2)
  if(isFinite(plan.hero))checkpoints.push(plan.hero)
  for(const ratio of [16/9,4/3,9/16]){
    const camera=new PerspectiveCamera(57,ratio,.35,48000)
    let prev=-1
    const times=[...checkpoints]
    for(let i=0;i<=plan.duration*60;i++)times.push(i/60)
    for(const t of times.sort((a,b)=>a-b)){
      const {camera:lens,renderTick,cut,effect,state}=sampleEnding141(end,t)
      const {id,film,shot,age}=lens.classic141
      cuts.add(cut)
      assert.equal(cut,director(plan,t,10).film.cut)
      assert.equal(renderTick,endingShot(plan,end.frames,t).renderTick)
      assert.equal(state.tick,Math.floor(renderTick))
      assert.ok(renderTick>=prev&&renderTick<=last.tick)
      prev=renderTick
      if(t<plan.pre){
        assert.equal(state.winner,null);assert.ok(state.p[target].life>0)
      }else assert.equal(state.winner,last.winner)
      const portrait=endPortrait(shot.image,film,age,true,false)
      camera.up.set(0,1,0)
      placeEnding141(camera,lens.classic141,portrait)
      camera.updateProjectionMatrix();camera.updateMatrixWorld()
      const {x,y,z}=camera.position
      assert.ok([x,y,z,...camera.quaternion.toArray(),camera.fov].every(Number.isFinite))
      assert.ok(y>=ground(x,z,last.config.map)&&!obstacle(x,y,z,last.config.map))
      if(age>=0&&age<=.15){
        const victim=position(state.p[target]).project(camera)
        assert.ok(Math.max(Math.abs(victim.x),Math.abs(victim.y),Math.abs(victim.z))<1)
      }
      assert.equal(lens.focus,pair[id])
      if(effect>0&&cut==='hero')assert.ok(state.p[lens.focus].life>0)
    }
  }
  assert.equal(JSON.stringify(frames),original)
  return {end,cuts}
}

test('R14 赤砂峡谷 · 完整导弹追击、近景、命中和胜方脱离，受击视角不强行切胜者',()=>{
  const {end,cuts}=verify(canyon,-1)
  assert.deepEqual([...cuts],['shoulder','ride','detail','hero'])
  assert.equal(end.plan.tick,2834)
  assert.ok(end.plan.ignition&&end.plan.route&&end.plan.paths[end.plan.subject].kind==='burn')
  assert.equal(sampleEnding141(end,end.plan.pre-.001).reveal,false)
  assert.deepEqual([...verify(canyon,end.target).cuts],['reverse','detail'])
  const {plan}=end
  let t=0
  const beats=new Set()
  while(t<plan.duration){t=advanceEnding(plan,t,.6);beats.add(t)}
  for(const mark of [plan.route.release,plan.route.first,plan.wide,plan.pre,plan.burst,plan.flare,plan.hero])assert.ok(beats.has(mark))
})

test('R13 熔火环礁 · 同规则重算的机炮终局沿用原近景，不虚构追弹',async()=>{
  const {end,cuts}=verify(await replay('caldera',51008,2,'R13'),-1)
  assert.equal(end.plan.tick,5693)
  assert.ok(end.plan.ignition);assert.equal(end.plan.route,undefined)
  assert.deepEqual([...cuts],['shoulder','detail','hero'])
})

test('发射者先阵亡，导弹仍可切近景，镜头不回到已出局的发射机',()=>{
  const {frames,last}=structuredClone(canyon)
  const kill=last.events.find(e=>e.type==='kill')
  for(const s of frames.slice(-50))s.p[kill.actor].life=0
  const end=buildEnding141(last,frames,-1)
  assert.ok(end.orphan&&end.plan.route)
  for(let t=0;t<=end.plan.duration;t+=.016){
    const sample=sampleEnding141(end,t)
    assert.notEqual(sample.cut,'hero')
    if(sample.camera.focus===kill.actor)assert.ok(sample.state.p[kill.actor].life>0)
  }
})

test('同坠按实际碰撞处理，地形撞毁不显示火力归因，时限和残缺轨迹回退',()=>{
  const {frames,last}=structuredClone(canyon)
  const {tick,p}=last
  last.events=[{type:'crash',actor:3,target:3,detail:'触地',tick}]
  last.contacts=[];p[3].crashed=true
  const terrain=buildEnding141(last,frames,-1)
  assert.equal(terrain.plan.ignition,false)
  assert.equal(terrain.plan.paths[terrain.plan.subject].kind,'ground')
  last.events[0].detail='相撞'
  last.events.push({type:'crash',actor:1,target:1,detail:'相撞',tick})
  p[3].crashed=false
  Object.assign(p[1],{x:p[3].x+5,y:p[3].y,z:p[3].z})
  p[1].life=p[2].life=0
  last.winner='draw'
  const both=buildEnding141(last,frames,-1)
  assert.ok(both.plan.pair&&!both.plan.ignition)
  assert.equal(both.pair[both.plan.subject],both.target)
  assert.equal(sampleEnding141(both,0).cut,'pair')
  assert.equal(sampleEnding141(both,both.plan.pre).camera.focus,both.target)
  assert.equal(buildEnding141(last,frames.filter(s=>s.tick!==tick-5),-1),undefined)
  assert.equal(buildEnding141({...last,network:undefined},frames,-1),undefined)
  assert.equal(buildEnding141({...last,events:[],tick:last.config.limit},frames,-1),undefined)
})

if(process.env.RAID_CAMERA_SWEEP==='1')for(const [map,seed,n] of [
  ['coast',51001,1],['coast',51003,3],['city',51008,3],['pillars',51003,3],['fjord',51003,2]
]){
  test('六图扫查 '+map+' '+seed+' · '+n+' 对 '+n,async()=>{
    const history=await replay(map,seed,n,'R14')
    const {end}=verify(history,-1)
    verify(history,end.target)
  })
}
