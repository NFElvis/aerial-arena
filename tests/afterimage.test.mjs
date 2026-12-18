import {test} from 'node:test'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {exhibition,duelOpening} from '../src/exhibition.ts'
import {matchSetup} from '../src/catalog.ts'
import {endingPlan,endingShot} from '../src/duelEnd.ts'
import {director,storyCamera} from '../src/finishStory.ts'
import {screenMatch,lastContact} from '../src/aftermath.ts'
import {finishingHit} from '../src/hitFeedback.ts'
import {endPortrait} from '../src/endPortrait.ts'
import {placeAfterimage} from '../src/afterimage.ts'
const sha=f=>createHash('sha256').update(f.map(s=>JSON.stringify(s)+'\n').join('')).digest('hex')
const specs=[['canyon',21],['coast',5],['city',11]]
for(const [map,seed] of specs)test('a shared view is reversible and selective: '+map+' '+seed,()=>{
  const q=new URLSearchParams({watch:'duel',ending:'1',physics:'realistic',map,seed:String(seed)})
  const opening=duelOpening(q),frames=exhibition(opening.seed,matchSetup(q),opening.pilots),last=frames.at(-1)
  const digest=sha(frames),plan=endingPlan(last,0,null,frames),age=d=>endingShot(plan,frames,plan.hero+d).effect
  const receipt=finishingHit(last)
  assert(receipt?.fatal)
  const role=endPortrait(last,director(plan,plan.pre,10).film,0,true,false)
  assert(role)
  if(map==='coast'){
    // The largest recorded burn and the last flash lie on opposite
    // sides of the same nozzle pair in this 0.33.0 recording.
    const ray=lastContact(last,plan.subject),mark=receipt.sites.engine
    assert.notEqual(Math.sign(ray.lx),Math.sign(mark.x))
    assert.equal(role.stain,Math.sign(mark.x))
  }
  const frozen=JSON.stringify(last),path=JSON.stringify(plan)
  for(const [w,h] of [[800,450],[390,844],[320,840]]){
    function at(d,mode,fixture=plan,record=last){
      const t=plan.hero+d,{id,film}=director(plan,t,mode),shot=endingShot(plan,frames,t)
      const s=screenMatch(last,film.paths,shot.effect),base=new PerspectiveCamera(57,w/h,.35,48000)
      storyCamera(base,s,id,Math.max(1,1.34/base.aspect),film)
      const actual=base.clone(),changed=mode===10&&placeAfterimage(actual,fixture,record,s,id,film,shot.effect,age)
      if(!changed)assert(actual.position.equals(base.position)&&actual.quaternion.equals(base.quaternion)&&actual.fov===base.fov)
      return {pose:[...actual.position.toArray(),...actual.quaternion.toArray(),actual.fov],changed}
    }
    const duration=plan.duration-plan.hero
    const t=i=>duration*i/88
    const coldSeek={...plan}
    const fromLater=at(.76,10,coldSeek)
    const result=Array.from({length:89},(_,i)=>at(t(i),10))
    const count=result.filter(r=>r.changed).length
    if(map==='canyon'){
      assert.ok(count>36&&count<result.length)
      assert(result[0].changed)
      assert(!result.at(-1).changed)
      const native=result.findIndex(row=>!row.changed)
      assert(result.slice(native).every(row=>!row.changed))
    }else assert.equal(count,0)
    assert.deepEqual(fromLater,at(.76,10))
    for(let i=result.length-1;i>=0;i--)assert.deepEqual(at(t(i),10),result[i])
    const splash={...last,contacts:last.contacts.map(hit=>({...hit,splash:true}))}
    assert(!at(0,10,plan,splash).changed)
    assert(!at(-.1,10).changed&&!at(0,12).changed&&!at(1.38,10).changed)
  }
  assert.equal(JSON.stringify(last),frozen)
  assert.equal(JSON.stringify(plan),path)
  assert.equal(sha(frames),digest)
})
