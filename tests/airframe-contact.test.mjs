import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,clone,step,skyDist,HZ} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {trimStart} from '../src/aero.ts'
import {highlights} from '../src/chapters.ts'
import {crossingClip} from '../src/exhibition.ts'
import {replayBetween} from '../src/interpolate.ts'
import {endingPlan,endingShot} from '../src/duelEnd.ts'

function pair({x=0,y=0,rear=0,jet='falcon',jet2=jet,physics='classic'}={}){
  const s=create(false,0,{map:'coast',physics,blue:{jet},red:{jet:jet2}})
  Object.assign(s.p[0],{x:0,y:1700,z:rear?21:85,yaw:0,speed:rear?130+rear:290})
  Object.assign(s.p[1],{x,y:1700+y,z:rear?0:-85,yaw:rear?0:Math.PI,speed:rear?130:290})
  if(s.p[0].realistic)for(const a of s.p)trimStart(a)
  return s
}
function run(s,count=90){
  const events=[]
  for(let i=0;i<count&&s.winner===null;i++){
    step(s,[{},{}])
    if(s.collision?.tick===s.tick)events.push(s.collision)
  }
  return events
}

test('五机交会两种规则都能判正撞，换边不改结论，垂直分离与自由飞行不扣机况',()=>{
  for(const jet of jetIds)for(const physics of ['classic','realistic']){
    const s=pair({jet,physics}),other=clone(s)
    other.p.reverse()
    assert.equal(run(s).length,1)
    run(other)
    assert.equal(s.reason,'空中相撞')
    assert.equal(s.winner,2)
    assert.equal(other.tick,s.tick)
    assert.equal(other.winner,2)
    const high=pair({jet,physics,y:6}),solo=pair({jet,physics})
    solo.free=true
    for(const m of [high,solo]){
      assert.equal(run(m).length,0)
      assert.deepEqual(m.p.map(p=>p.life),[100,100])
    }
  }
})

test('翼尖擦碰跟随机身左右，机体外空隙无伤，宽翼和窄翼用不同轮廓',()=>{
  for(const x of [-11,11]){
    const s=pair({x}),part=x>0?'starboard':'port'
    const hits=run(s)
    assert.equal(hits.length,1)
    assert.deepEqual(hits[0].parts,[part,part])
    for(const p of s.p){
      assert.ok(p.life<100&&p.life>50&&p[part]>0)
      assert.equal(p.hits,0)
      assert.equal(p.rocketHits,0)
      assert.equal(p.hitPart,part)
    }
  }
  assert.equal(run(pair({x:14,jet:'wisp'})).length,0)
  assert.equal(run(pair({x:14,jet:'orca'})).length,1)
  assert.equal(run(pair({x:12,y:1.5})).length,0)
})

test('追尾只计一次，撞击按接近速度加重，相撞后两机能分开',()=>{
  let prior=0
  for(const rear of [5,25,100,190]){
    const s=pair({rear})
    const hits=run(s,145)
    assert.equal(hits.length,1)
    assert.deepEqual(hits[0].parts,['hull','engine'])
    assert.ok(hits[0].loss[0]>prior)
    prior=hits[0].loss[0]
    if(rear<190){
      assert.equal(s.winner,null)
      assert.ok(s.p[0].touchAge>1&&skyDist(...s.p)>20)
    }else assert.equal(s.winner,2)
  }
})

test('交换位置后同帧双向擦碰仍等价，带伤单机可独自出局',()=>{
  for(const x of [2,4,6,11]){
    const s=pair({x}),swapped=clone(s)
    swapped.p.reverse()
    run(s);run(swapped)
    assert.deepEqual(s.p,swapped.p.reverse())
    assert.equal(s.p[0].life,s.p[1].life)
  }
  const s=pair({x:11})
  s.p[0].life=7
  const events=run(s)
  assert.equal(s.winner,1)
  assert.equal(s.reason,'空中相撞')
  assert.equal(events[0].loss[0],7)
  assert.ok(s.p[1].life>0)
})

test('回看与接管都按同一帧判定，不提前亮出损伤或重复扣分',()=>{
  for(const wing of [false,true]){
    const frames=crossingClip(wing),at=frames.findIndex(s=>s.tick===s.collision?.tick)
    assert.ok(at>2*HZ)
    const prev=frames[at-1],hit=frames[at],saved=structuredClone(hit)
    const before=replayBetween(prev,hit,.99)
    assert.equal(before.collision,undefined)
    assert.deepEqual(before.p.map(a=>a.life),[100,100])
    assert.ok(before.p.every(a=>a.touchAge>1))
    const branch=clone(prev);step(branch,[{},{}])
    assert.deepEqual(branch,hit)
    if(wing){
      assert.deepEqual(hit.collision.loss,[27,27])
      assert.deepEqual(highlights(frames,0).map(m=>m.label),['相撞'])
      const live=clone(hit);run(live,50)
      assert.deepEqual(live,frames[at+50])
    }else{
      const plan=endingPlan(hit,0,null)
      assert.equal(plan.pair,true)
      assert.equal(endingShot(plan,frames,plan.pre-.01).image.collision,undefined)
      assert.equal(endingShot(plan,frames,plan.pre).image.collision.tick,at)
    }
    assert.deepEqual(hit,saved)
  }
})
