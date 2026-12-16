// Compact observations for the next pilot iteration. All responses come
// from the same step() as a player flight, not an independent fit.
import {HZ,step} from '../../src/core.ts'
import {applyWear,durability} from '../../src/damage.ts'
import {flightRevision} from '../../src/airdata.ts'
import {start} from './measure.mjs'

const round=n=>+n.toFixed(3)
function sample(jet,height,speed,damage,seconds,action,observe){
  const s=start(jet,height,speed),a=s.p[0]
  if(damage)applyWear(a,{[damage]:durability[damage]*.5})
  for(let tick=0;tick<seconds*HZ;tick++){
    step(s,[{manual:true,lever:1,...action(tick)},{}])
    if(a.lowAssist||a.returnTurn||a.returnDive||a.respawned||a.crashed||!Number.isFinite(a.speed+a.y+a.bank))
      throw Error('Intervention or invalid reading for '+jet+' at '+height)
    observe?.(a,tick)
  }
  return a
}

export function handlingChecks(jet,height){
  const accelerate=part=>round(sample(jet,height,666,part,3,()=>({})).speed*3.6-666)
  const roll=part=>round(Math.abs(sample(jet,height,666,part,1,()=>({right:1})).rollVelocity)*180/Math.PI)
  // Two seconds of full pitch at 450, then neutral. Require 15 consecutive
  // clean ticks, reporting the start of the clean interval, not its end.
  let stallTicks=0,stable=0,clearAfter=null
  sample(jet,height,450,null,5,tick=>({up:tick<2*HZ?1:0}),(a,tick)=>{
    if(tick<2*HZ){if(a.stalled)stallTicks++;return}
    stable=a.stalled?0:stable+1
    if(stable===15&&stallTicks&&clearAfter===null)clearAfter=tick+1-stable-2*HZ
  })
  return {gain3Kmh:accelerate(),engineHalfGain3Kmh:accelerate('engine'),
    rollAt1DegPerSec:roll(),leftWingHalfRollAt1DegPerSec:roll('port'),stallTicks,clearAfter}
}

export function profile({version,fingerprint,set,rows}){
  const samples=rows.map(row=>{
    const at=v=>row.handling.find(m=>m.v===v)
    const m=at(666)
    if(!row.verified)throw Error('Unverified turn for '+row.jet+' at '+row.height)
    return {jet:row.jet,heightM:row.height,stallRefKmh:round(row.stall),topKmh:round(row.top),
      sustainedKmh:row.verified.v,sustainedDegPerSec:round(row.verified.measured),
      slow180Sec:at(450).double.seconds,exit180Kmh:round(m.double.exit),
      roll90Sec:m.roll,mouseReverseTicks:m.mouseReverse,manualReverseTicks:m.reverseTicks,
      ...handlingChecks(row.jet,row.height)}
  })
  return {schema:1,version,revision:set==='B1'?flightRevision:'control-'+set,fingerprint,hz:HZ,samples}
}
