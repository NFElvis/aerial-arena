// Reproduce the three camera takes in the R12.2 delivery. Feed the
// pilot exactly the mouse reports and key transitions used in the browser.
// Angles below are simultaneous nose-to-target errors, not total rotation.
import assert from 'node:assert/strict'
import {ahead} from '../../src/core.ts'
import {jetIds,fleet} from '../../src/fleet.ts'
import {scene,deg,round} from './sky-lab.mjs'

function take(jet,old=false,top=false,keys=top,drag=true){
  const {a,s,move,pilot,tick,direction,cursor}=scene({jet,full:true,boost:top,seed:3214106})
  cursor.continuous=!old
  pilot.pilot.maneuverLook=old
  const end=top?94:70,delta=t=>Math.round(-2840*t/64)
  let angle,steady=0,settled=null,stallFrames=0
  for(let frame=1;frame<=540;frame++){
    const t=frame-30
    if(keys&&(frame===26||frame===96))pilot.input('KeyS',frame===26)
    if(drag&&t>0&&frame<=end){
      if(top)move(0,delta(t)-delta(t-1))
      else move(20,0)
    }
    tick()
    if(!a.life||s.tick!==frame)break
    const arc=direction().angleTo(ahead(a))*deg
    if(a.stalled)stallFrames++
    if(frame===end)angle=round(arc)
    if(frame>end&&drag){
      steady=arc<1.67?steady+1:0
      if(steady>=12){settled=round((frame-11-30)/60);break}
    }
  }
  return {angle,settled,stallFrames}
}

const results=jetIds.map(jet=>{
  const before=take(jet,true),after=take(jet),top=take(jet,false,true)
  return {jet,name:fleet[jet].name,before,after,top}
})
// The full elevator key can briefly stall the V-28. Isolate it from
// mouse travel and compare the old keyboard-only response as a control.
const volt={
  keyOnly121:take('volt',true,true,true,false).stallFrames,
  keyOnly122:take('volt',false,true,true,false).stallFrames,
  mouseOnly122:take('volt',false,true,false).stallFrames,
  both122:results.find(r=>r.jet==='volt').top.stallFrames
}
console.log(JSON.stringify({results,volt},null,2))
const reference=results.find(r=>r.jet==='raven')
assert.deepEqual([reference.before.angle,reference.after.angle,reference.top.angle],[92.51,27.894,148.077])
assert.equal(reference.top.settled,6.283)
