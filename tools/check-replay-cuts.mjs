// node --experimental-strip-types tools/check-replay-cuts.mjs [first-seed]
// Audit twelve consecutive built-in recordings in every arena.
// Camera-only QA. Compare the auto insert to the unaltered manual close-up,
// including the outgoing cut. This is not a frame-rate or UI-visibility test.
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3 as V} from 'three'
import {arenaIds,configure} from '../src/catalog.ts'
import {position,orientation} from '../src/core.ts'
import {exhibition} from '../src/exhibition.ts'
import {fleet} from '../src/fleet.ts'
import {screenMatch} from '../src/aftermath.ts'
import {endingPlan,endingShot} from '../src/duelEnd.ts'
import {director,storyCamera} from '../src/finishStory.ts'
import {placeClose} from '../src/finaleCamera.ts'
import {onClearLine,visibleFuselage} from '../src/finaleLens.ts'
import {sun} from '../src/weather.ts'

const from=Number(process.argv[2]??0)
assert(Number.isInteger(from)&&from>=0&&from<=50000,'Specify a nonnegative starting seed up to 50000')
const formats=[[320,840],[390,844],[667,375],[1920,1080]]
const report={games:0,eligible:0,combinations:0,inserts:0,poses:0,errors:[]}
const change=(a,b)=>[a.look.angleTo(b.look),Math.abs(a.look.dot(sun)-b.look.dot(sun))]
for(const map of arenaIds)for(let seed=from;seed<from+12;seed++){
  const frames=exhibition(seed,configure({map,physics:'realistic'})),last=frames.at(-1)
  const plan=endingPlan(last,0,null,frames)
  report.games++
  if(!plan.junction)continue
  report.eligible++
  for(const [width,height] of formats)for(const calm of [false,true]){
    report.combinations++
    const aspect=width/height,narrow=Math.max(1,1.34/aspect)
    const pose=(t,manual=false)=>{
      const camera=new PerspectiveCamera(50,aspect,.35,48000)
      const shot=endingShot(plan,frames,t),{id,film}=director(plan,t,manual?11:10)
      const screen=shot.effect?screenMatch(shot.image,plan.paths,shot.effect):shot.image
      const actor=screen.p[id],used=storyCamera(camera,screen,id,narrow,film,calm)
      if(!used)placeClose(camera,actor,screen.p[1-id],narrow,shot.close,calm)
      camera.updateProjectionMatrix();camera.updateMatrixWorld()
      return {camera,actor,used,look:camera.getWorldDirection(new V())}
    }
    const t=plan.pre+.24,insert=pose(t)
    if(!insert.used)continue
    report.inserts++
    const fail=condition=>report.errors.push({map,seed,width,height,calm,condition})
    const outgoing=pose(t-.0001),a=change(outgoing,pose(t,true)),b=change(outgoing,insert)
    if(b[0]>=a[0]||b[1]>=a[1])fail('entry')
    if(Number.isFinite(plan.hero)){
      const exit=pose(plan.hero),prior=change(pose(plan.hero-.0001,true),exit),next=change(pose(plan.hero-.0001),exit)
      if(next[0]>prior[0]+.201||next[1]>prior[1]+.121)fail('exit')
      if(next[0]+b[0]>=prior[0]+a[0]||next[1]+b[1]>=prior[1]+a[1])fail('total')
    }
    let previous
    for(let i=0;t+i/60<Math.min(plan.hero,plan.duration);i++){
      const {actor,camera}=pose(t+i/60)
      report.poses++
      if(!onClearLine(visibleFuselage(actor),camera.position)){fail('sightline '+i);break}
      if(previous&&(camera.position.distanceTo(previous.position)>33||
        camera.quaternion.angleTo(previous.quaternion)>.24||Math.abs(camera.fov-previous.fov)>7)){
        fail('rail '+i);break
      }
      // Conservative hull landmarks only, not a silhouette mask or DOM test.
      const f=fleet[actor.jet],q=orientation(actor),p=position(actor)
      const outline=[new V(0,0,-9.2*f.distance),new V(0,0,8.9*f.distance),
        new V(-f.tip,0,3.39),new V(f.tip,0,3.39),new V(0,3.7*f.distance,5.8*f.distance)]
      const clipped=outline.some(v=>{
        v.applyQuaternion(q).add(p).project(camera)
        return !(Math.abs(v.x)<.985&&Math.abs(v.y)<.985&&Math.abs(v.z)<1)
      })
      if(clipped){fail('hull '+i);break}
      previous=camera
    }
    const rewind=pose(t)
    assert.deepEqual(rewind.camera.position.toArray(),insert.camera.position.toArray())
    assert.deepEqual(rewind.camera.quaternion.toArray(),insert.camera.quaternion.toArray())
  }
}
console.log(JSON.stringify({from,...report}))
assert(!report.errors.length,'Review camera regressions above')
