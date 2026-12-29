import {writeFile} from 'node:fs/promises'
import {HZ,toDeg} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {defaultPack} from '../../src/payload.ts'
import {aircraft,rollAuthority} from '../../src/e7/aircraft.ts'
import {e7Step as fly,e6Step as old} from './physical.mjs'
import {start,halfTurn,measureProfile,sweep} from './e2-bench.mjs'
import {entry} from './e3-bench.mjs'
import {pedal,flapPass} from './e5-bench.mjs'
import {pressure} from '../../src/e2/model.ts'

const fmt=x=>+x.toFixed(4)
// Apply a constant direct pull and then introduce a half-second bank input.
// Record the angular travel of the rigid body, not the camera or bank UI.
export function loadedRoll(jet,up=.26,sign=1,simulate=fly){
  const s=start(jet,450,1500,defaultPack,simulate),a=s.p[0]
  const stick=right=>simulate(s,[{manual:true,lever:1,up,right},{}])
  for(let i=0;i<42;i++)stick(0)
  const alpha=a.alpha*toDeg
  let angle=0,stall=0
  for(let i=0;i<HZ/2;i++){
    const before=a.rollVelocity
    stick(sign)
    angle+=sign*(before+a.rollVelocity)*toDeg/(2*HZ)
    if(a.stalled)stall++
  }
  return {alpha:fmt(alpha),angle:fmt(angle),stall,exit:fmt(a.speed*3.6)}
}

export function profile(jet){
  const r=measureProfile(jet,fly)
  const p=aircraft[jet],a=start(jet,450,1500,defaultPack,fly).p[0],q=pressure(a.y,a.speed)
  return {...r,entry:entry({jet},fly),geometry:{area:fmt(p.area),span:p.span,
    outerSweep:fmt(p.sweep*toDeg),critical:fmt(p.critical*toDeg),
    rollAtLimit:fmt(rollAuthority(a,p.critical,q)/rollAuthority(a,0,q))},
    gates:[800,916,1050,1200].map(kmh=>({kmh,old:halfTurn(jet,kmh,1500,1,defaultPack,old,true),
      now:halfTurn(jet,kmh,1500,1,defaultPack,fly,true)})),
    roll:{level:loadedRoll(jet,0),loaded:loadedRoll(jet),previous:loadedRoll(jet,.26,1,old)},
    pedal:pedal({jet},fly),
    flaps:[0,.35].map(up=>({up,clean:flapPass(jet,550,up,false,fly),now:flapPass(jet,550,up,true,fly)}))}
}
if(import.meta.main){
  const report={revision:fly.revision,hz:HZ,pack:defaultPack,samples:jetIds.map(profile)}
  console.table(report.samples.map(r=>({jet:r.jet,top:r.levelTopKmh,slow:r.slow180Sec,
    burst:r.burstRate,hold:r.sustainRate,fast:r.turns[4].sec,exit:r.exit180Kmh,
    reverse:r.mouseReverseTicks,angle:r.roll.loaded.alpha,roll:r.roll.loaded.angle,
    level:r.roll.level.angle,old:r.roll.previous.angle,stall:r.roll.loaded.stall,yaw:r.pedal.drop})))
  if(process.argv.includes('--write'))await writeFile('docs/reports/energy-e7.json',JSON.stringify(report,null,2)+'\n')
  if(process.argv.includes('--sweep'))console.table(sweep(fly))
}
