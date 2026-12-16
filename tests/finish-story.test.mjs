import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Quaternion,Scene,Vector3 as V} from 'three'
import {create,orientation,position,clone,step,BRAIN} from '../src/core.ts'
import {readFile} from 'node:fs/promises'
import {configure} from '../src/catalog.ts'
import {exhibition,crossingClip} from '../src/exhibition.ts'
import {advanceEnding,endingPlan,endingShot} from '../src/duelEnd.ts'
import {aftermath,fate,screenMatch,screenPlane,tornPosition,wingRelease} from '../src/aftermath.ts'
import {storyCamera,director} from '../src/finishStory.ts'
import {endingChoices} from '../src/replayTools.ts'
import {Effects} from '../src/effects.ts'
import {Wreckage} from '../src/wreckage.ts'
import {fleet} from '../src/fleet.ts'

// Preserve the six recorded camera scenarios independently of future steering.
// Replay the final 39 decisions with the actual simulation and collision code.
const endings=JSON.parse(await readFile(new URL('./fixtures/endings-v310.json',import.meta.url)))
function recorded(clip){
  const s=clone(clip.state),frames=[]
  frames[s.tick]=clone(s)
  for(const action of clip.inputs)for(let i=0;i<BRAIN&&s.winner===null;i++){
    step(s,action)
    frames[s.tick]=clone(s)
  }
  assert.equal(s.tick,clip.end)
  assert.notEqual(s.winner,null)
  return frames
}
function film(map,seed,blue='falcon',pilots){
  const setup=configure({map,physics:'realistic',blue:{jet:blue},red:{jet:'falcon'}})
  const clip=endings[map+'-'+seed]
  if(clip)assert.equal(clip.state.p[0].jet,blue)
  const frames=clip?recorded(clip):exhibition(seed,setup,pilots),last=frames.at(-1)
  const plan=endingPlan(last,0,null,frames)
  return {frames,last,plan,path:plan.paths?.[plan.subject]}
}

test('相同的末帧机况按实际损伤选结局，贴身追击在接触后再切近景',()=>{
  // Recorded inputs, same three outcomes from two points of health.
  const spiral=film('fjord',3),burn=film('coast',0),glide=film('coast',1)
  for(const {frames,plan} of [spiral,burn,glide]){
    assert.equal(frames.at(-2).p[plan.subject].life,2)
    assert.equal(plan.violent,false)
    assert.equal(plan.route,undefined)
  }
  assert.equal(spiral.path.kind,'spiral')
  assert.equal(burn.path.kind,'burn')
  assert.equal(glide.path.kind,'glide')
  const {plan}=spiral
  assert.equal(director(plan,plan.pre,10).film.cut,'shoulder')
  assert.equal(director(plan,plan.pre+.29,10).film.cut,'detail')
  assert.equal(director(plan,plan.hero,10).id,plan.winner)
  assert.equal(director(plan,plan.hero,10).film.cut,'hero')
  assert.equal(director(plan,plan.hero,11).film.cut,'detail')
})

test('残血擦翼沿原方向滑坠，严重正撞才解体，双方出局时没有胜方镜头',()=>{
  const s=create()
  s.winner=1;s.reason='空中相撞'
  Object.assign(s.p[0],{life:0,port:1,tail:.94,engine:.99,vx:145,vy:0,vz:0})
  s.collision={tick:0,parts:['port','starboard'],loss:[1,27],x:0,y:0,z:0}
  assert.equal(fate(s,0),'glide')
  assert.equal(fate(s,1),'pass')
  const path=aftermath(s)[0]
  assert.equal(screenPlane(path,0),s.p[0])
  const drift=screenPlane(path,.11)
  assert.ok(drift.x-s.p[0].x>14&&drift.y<s.p[0].y)
  s.collision.loss[0]=20
  assert.equal(fate(s,0),'wing')
  delete s.collision
  assert.equal(fate(s,0),'glide')
  const frames=crossingClip(false),end=frames.at(-1),plan=endingPlan(end,0,null,frames)
  assert.equal(end.winner,2)
  assert.deepEqual(plan.paths.map(p=>p.kind),['breakup','breakup'])
  assert.equal(plan.hero,Infinity)
  assert.equal(director(plan,0,10).film.cut,'pair')
  assert.deepEqual(endingChoices(false,false),[10,11,8,9])
})

test('单侧折断时只有受损侧离开机身，回拨到分离前后都不改动原局',()=>{
  const {path,last,plan}=film('fjord',2,'wisp',['hunter','hunter']),before=structuredClone(last)
  assert.equal(path.kind,'wing')
  assert.equal(path.side,1)
  const wreck=new Wreckage({model:path.origin.jet,skinPanels:[]})
  const sample=t=>{
    const a=screenPlane(path,t)
    wreck.peel(a,path,t)
    const q=orientation(a)
    for(const i of [0,1,3])assert.ok(1-Math.abs(wreck.parts[i].quaternion.dot(q))<1e-8)
    const p=new V(),spin=new Quaternion()
    tornPosition(p,spin,path,t)
    assert.ok(wreck.parts[2].position.distanceTo(p)<1e-7)
    const anchor=new V(4.1,0,1.6).multiplyScalar(fleet[a.jet].distance).applyQuaternion(q).add(position(a))
    return {gap:anchor.distanceTo(p),p,spin,a}
  }
  assert.ok(sample(wingRelease).gap<1e-7)
  const late=sample(.86)
  assert.ok(late.gap>15)
  sample(.2)
  assert.deepEqual(sample(.86),late)
  assert.deepEqual(screenMatch(last,plan.paths,0),before)
  assert.deepEqual(last,before)
})

test('随行只读取连续记录，落点前保留活动物体，跳帧仍按顺序交代出发、接近与结果',()=>{
  const {frames,last,plan}=film('city',0)
  const r=plan.route
  assert.ok(r&&r.start<r.born&&r.born<r.entry)
  assert.equal(director(plan,0,10).film.cut,'shoulder')
  assert.equal(director(plan,r.first,10).film.cut,'ride')
  assert.equal(director(plan,plan.wide,10).film.cut,'detail')
  assert.ok(endingChoices(true,!!r).includes(13))
  assert.equal(endingShot(plan,frames,r.release).renderTick,r.born)
  let t=0
  for(const point of [r.release,r.first,plan.wide,plan.pre-.083,plan.pre,plan.burst,plan.hero]){
    t=advanceEnding(plan,t,10)
    assert.equal(t,point)
  }
  const before=endingShot(plan,frames,plan.pre-.01)
  assert.equal(before.image.winner,null)
  assert.ok(before.image.projectiles.some(p=>p.id===r.id))
  assert.equal(endingShot(plan,frames,plan.pre).image,last)
  assert.equal(endingShot(plan,frames,plan.burst).effect,0)
  const bad=frames.slice(),idx=r.entry+2
  bad[idx]={...bad[idx],projectiles:bad[idx].projectiles.filter(p=>p.id!==r.id)}
  assert.equal(endingPlan(last,0,null,bad).route,undefined)
  assert.equal(endingPlan(last,r.born,null,frames).route,undefined)
  delete bad[last.tick-12]
  const short=endingPlan(last,0,null,bad)
  assert.equal(short.lead,11)
  assert.equal(endingShot(short,bad,0).renderTick,last.tick-11)
  assert.ok(!endingChoices(true,!!short.route).includes(13))
})

test('随行、胜方掠过与反向观察均可回拨，窄屏和宽屏中主体在画面内',()=>{
  const {plan,frames,last}=film('canyon',9)
  assert.equal(plan.paths[plan.subject].kind,'breakup')
  const defend=endingPlan(last,0,plan.subject,frames)
  assert.equal(director(defend,0,10).film.cut,'reverse')
  assert.equal(defend.hero,Infinity)
  for(const aspect of [16/9,.54]){
    const cam=new PerspectiveCamera(45,aspect,.3,28000)
    const narrow=Math.max(1,1.34/aspect)
    for(const choice of [10,12,13,14]){
      let prior=-Infinity
      for(let n=0;n<=Math.floor(plan.duration*60);n+=3){
        const t=n/60,shot=endingShot(plan,frames,t)
        assert.ok(shot.renderTick>=prior&&shot.renderTick<=last.tick)
        prior=shot.renderTick
        const {film,id}=director(plan,t,choice)
        if(film.cut==='detail')continue
        const scene=shot.effect?screenMatch(last,plan.paths,shot.effect):shot.image
        assert.ok(storyCamera(cam,scene,id,narrow,film))
        cam.updateProjectionMatrix();cam.updateMatrixWorld()
        const item=film.cut==='ride'?scene.projectiles.find(p=>p.id===film.follow):scene.p[id]
        const p=position(item).project(cam)
        assert.ok(Math.abs(p.x)<.95&&Math.abs(p.y)<.95&&Math.abs(p.z)<1,film.cut+' '+t+' '+p.toArray())
      }
    }
  }
})

test('逆转只计算已录到的真实落后，平局、到时与过短片段不拼胜方飞越',()=>{
  const {plan,last,frames}=film('fjord',0,'wisp',['ace','ace'])
  assert.equal(plan.deficit,28)
  assert.match(plan.closing,/曾落后 28 点.*72%/)
  const clipped=endingPlan(last,last.tick-18,null,frames)
  assert.equal(clipped.hero,Infinity)
  assert.doesNotMatch(clipped.closing,/曾落后/)
  const score=create()
  score.winner=0;score.reason='时间结束'
  const compare=endingPlan(score,0,0,[score])
  assert.equal(compare.paths,undefined)
  assert.equal(director(compare,0,10).film.cut,'score')
  assert.equal(compare.hero,Infinity)
})

test('烟迹与飞散零件由同一时刻还原，反复拖动没有未来的残影',()=>{
  const {plan,frames,last}=film('coast',0),before=structuredClone(last)
  const fx=new Effects(new Scene()),cam=new PerspectiveCamera(45,16/9,.3,28000)
  const sample=t=>{
    const s=screenMatch(last,plan.paths,t)
    fx.draw(s,frames,cam,1080,t,plan.subject,0,plan.paths)
    assert.equal(fx.embers.count,0)
    assert.equal(fx.traces.count,0)
    return [fx.fog.xyz.slice(0,fx.fog.geom.drawRange.count*3),
      fx.light.xyz.slice(0,fx.light.geom.drawRange.count*3),fx.chips.instanceMatrix.array.slice(0,fx.chips.count*16)]
  }
  const a=sample(.48)
  assert.ok(a.every(v=>v.length>0&&v.every(Number.isFinite)))
  assert.notDeepEqual(sample(1.45),a)
  assert.deepEqual(sample(.48),a)
  assert.deepEqual(last,before)
})

test('贴地余势到地表为止，胜方将被地形挡住时省去掠过',()=>{
  const s=create(false,0,{map:'coast'}),frames=[]
  s.reason='空中相撞';s.winner=1;s.tick=90
  for(const [id,a] of s.p.entries())Object.assign(a,{x:0,y:150,z:0,vy:-140,life:id?82:0})
  for(let i=0;i<=s.tick;i++)frames.push({...s,tick:i})
  const plan=endingPlan(s,0,null,frames)
  assert.ok(plan.paths.every(p=>p.limit<1.5))
  assert.equal(plan.hero,Infinity)
  for(const path of plan.paths)assert.deepEqual(screenPlane(path,1.6),screenPlane(path,4))
})

test('撞地开场跟随出局机，保留触地帧，不把远处的幸存者拍成追击',()=>{
  const s=create()
  s.tick=98;s.winner=1;s.reason='触地坠毁'
  Object.assign(s.p[0],{crashed:true,life:0})
  const frames=Array.from({length:99},(_,tick)=>({...s,tick}))
  const plan=endingPlan(s,0,null,frames)
  assert.equal(plan.paths[0].kind,'ground')
  assert.equal(plan.route,undefined)
  assert.equal(director(plan,0,10).film.cut,'detail')
  assert.equal(director(plan,0,10).id,0)
  assert.equal(endingShot(plan,frames,plan.pre).image,frames.at(-1))
})
