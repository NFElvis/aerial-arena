import test from 'node:test'
import assert from 'node:assert/strict'
import {Director15,guide15,highlightEnd15,openClip15} from '../../src/raid/director15.ts'
import {clipLens13,clipSpeed13} from '../../src/raid/show13Plan.ts'

const event=(tick=690,target=0,actor=1)=>({tick,target,actor,type:'kill'})
const hit={tick:690,actor:1,target:0}
const bullet={id:0,owner:1,target:0,kind:'chaser',born:610,x:0,y:0,z:0}
const guide=(override={})=>guide15([event()],new Map([[0,{...hit,...override}]]))
const beat={tick:690,target:0,actor:1,kind:'kill',first:540,last:782}
const pair={mode:'track',focus:1,partner:0}
function frame(tick,shots=[bullet],events=[event()]){
  return {
    tick,network:true,sides:[0,1,1,0],target:[1,0,3,2],
    p:[1100,0,130,1350].map((x,i)=>({x,y:0,z:0,life:+!events.some(e=>e.tick<=tick&&e.target===i),
      lock:0,flash:false,hitAge:2})),
    events:events.filter(e=>e.tick===tick),projectiles:shots.filter(q=>tick>=q.born&&tick<690)
  }
}
function play(d,book,options={}){
  const {first=400,last=810,shots,losses,speed=1,clip}=options
  let cam={...pair}
  const result=new Map()
  for(let tick=first;tick<=last;tick++){
    const s=frame(tick,shots,losses)
    cam=d.cut(s,cam,clip?clipSpeed13(clip,tick):speed,book,clip)??cam
    result.set(tick,cam)
  }
  return result
}
const missiles=frames=>[...frames.values()].filter(c=>c.mode==='missile')
test('R15 实况只按当下交锋取景，快速换锁不会让镜头追着齐射乱切',()=>{
  const d=new Director15(),cuts=[]
  let cam={mode:'track',focus:1}
  for(let tick=1;tick<=3600;tick++){
    const s=frame(tick,[],[])
    s.target=tick%2?[1,0,3,2]:[2,3,0,1]
    s.projectiles=[{...bullet,born:tick-10,id:tick},{...bullet,born:tick-9,id:tick+1}]
    s.events=[{tick,type:'launch',actor:1,target:s.target[1]}]
    const next=d.cut(s,cam)
    if(next){cuts.push(tick);cam=next}
    assert.notEqual(cam.mode,'missile')
  }
  assert.ok(cuts.length>=3&&cuts.length<=18)
  assert.ok(cuts.every((t,i)=>!i||t-cuts[i-1]>=180))
  const live=play(new Director15(),undefined)
  assert.equal(missiles(live).length,0)
  assert.notEqual(live.get(690).partner,0)
})
test('R15 只认真实直击索引内的同一弹号、发射者和受击者，拒绝同弹架的替身',()=>{
  const reject=(book,q)=>assert.equal(missiles(play(new Director15(),book,{shots:[q]})).length,0)
  reject(guide15([event()]),bullet)
  reject(guide(),{...bullet,id:91})
  reject(guide({actor:2}),bullet)
  reject(guide({target:3}),bullet)
  reject(guide(),{...bullet,lured:true})
  reject(guide(),{...bullet,passed:true})
  reject(guide(),{...bullet,kind:'gun'})
  reject(guide(),{...bullet,born:660})
  reject(guide(),{...bullet,x:950})
  assert.equal(missiles(play(new Director15(),guide(),{speed:2})).length,0)
  const audit=play(new Director15(),guide(),{shots:[{...bullet,id:2},bullet]})
  assert.ok(missiles(audit).length>=66)
  assert.ok(missiles(audit).every(c=>c.projectile===0))
  assert.equal(audit.get(689).mode,'missile')
  assert.deepEqual(audit.get(690),{mode:'portrait',focus:0,cut:true})
  assert.equal(audit.get(690),audit.get(785))
  assert.notEqual(audit.get(690),audit.get(790))
})
test('R15 同一时刻重复绘制不重切，跳读不残留上段随弹',()=>{
  const d=new Director15(),book=guide()
  const current=play(d,book,{last:660}).get(660)
  assert.equal(current.mode,'missile')
  assert.equal(d.cut(frame(660),current,1,book),undefined)
  assert.equal(d.cut(frame(661),current,1,book),undefined)
  assert.notEqual(d.cut(frame(500),current,1,book)?.mode,'missile')
  assert.equal(d.cut(frame(501),pair,1,book),undefined)
})
test('R15 已在画面内的受击方不被切走，包括零号、慢放、连环击落及夹杂坠毁的片段',()=>{
  for(const speed of [1,.5,.25]){
    const frames=play(new Director15(),guide15([event()]),{speed})
    const before=frames.get(689)
    assert.equal(frames.get(690),before)
    assert.equal(frames.get(690+Math.floor(1.5*60*speed)),before)
    assert.notEqual(frames.get(690+Math.ceil(1.7*60*speed)),before)
  }
  const events=[event(),{...event(707,1,1),type:'crash'}],book=guide15(events)
  const frames=play(new Director15(),book,{losses:events})
  assert.equal(frames.get(689),frames.get(707))
  assert.equal(frames.get(689),frames.get(800))
  assert.notEqual(frames.get(689),frames.get(810))
  assert.deepEqual(openClip15(beat,book),{mode:'track',focus:0,partner:1,cut:true})
  assert.equal(highlightEnd15(beat,book),747)
})
test('R15 集锦只裁自动慢动作尾段，手动机位、原录像边界、经典终局不变',()=>{
  const b=Object.freeze({...beat,projectile:0})
  const book=guide()
  assert.equal(highlightEnd15(b,book),730)
  assert.equal(highlightEnd15({...b,terminal:true},book),782)
  assert.equal(highlightEnd15({...b,kind:'hit'},book),782)
  assert.equal(highlightEnd15({...b,last:701},book),701)
  assert.equal(highlightEnd15(b,guide15([event(),event(795,2)])),730)
  const frames=play(new Director15(),book,{clip:b,first:540,last:730})
  const impact=frames.get(690)
  assert.ok(impact.focus===0||impact.partner===0)
  assert.equal(frames.get(730),impact)
  const pre=frame(660)
  assert.equal(clipLens13(pre,b,'wide').mode,'wide')
  assert.equal(clipLens13(pre,b,'pilot').mode,'chase')
  assert.equal(clipLens13(pre,b,'victim').focus,0)
  assert.equal(clipLens13(pre,b,'round').projectile,0)
})
test('R15 出局后命中的合并片段以发射者开镜，片段开始前已出局则只跟受击者',()=>{
  const b={...beat,kind:'hit',orphan:true}
  assert.deepEqual(openClip15(b,guide15([event(671,1,3)])),{mode:'track',focus:1,partner:0,cut:true})
  assert.deepEqual(openClip15(b,guide15([event(514,1,3)])),{mode:'portrait',focus:0,cut:true})
  assert.equal(openClip15({...beat,kind:'decision'}).mode,'wide')
  assert.equal(openClip15({...beat,kind:'crash'}).mode,'portrait')
})
