import {rollCommand} from '../e7/aircraft.ts'
import {entryBlend} from '../e3/response.ts'
import type {Plane} from '../core.ts'
import {airframes} from '../airdata.ts'
import {designFor} from '../e2/model.ts'
import type {RateControl} from '../e2/forces.ts'
import {pilotControl as previous,pitchInput} from '../e4/control.ts'
import {smooth} from '../e4/limits.ts'
export {followGain,rollSupport} from '../e4/control.ts'

type PilotInput=Parameters<typeof pitchInput>[1] & {rudder:number}
type State=Plane & {yawCenter?:0|1|2}

// Keep the pedal transition in the frame. A neutral stick at spawn, a
// mouse correction and an actual pedal release are three different things.
export function pilotInput(a:State,c:PilotInput){
  pitchInput(a,c)
  if(a.mouseAim||c.level||a.lowAssist||c.flip||a.rollRemaining||(!c.direct&&c.right)){
    a.yawCenter=0
  }else if(c.rudder)a.yawCenter=1
  else if(a.yawCenter)a.yawCenter=2
}

export const pilotControl:RateControl={
  ...previous,
  yaw(a:State,rate,coordinated,inertia){
    if(a.yawCenter!==2)return previous.yaw!(a,rate,coordinated,inertia)
    const slip=Math.abs(a.beta)
    const motion=Math.max(smooth(Math.abs(a.yawVelocity-coordinated),.002,.025),
      smooth(slip,.00025,.002),smooth(Math.abs(a.rudder),.001,.02))
    // Yield to the normal coordination loop in a roll or a stall.
    const steady=1-smooth(Math.abs(a.rollVelocity),.05,.65)
    const attached=(1-smooth(slip,.09,.17))*(1-smooth(Math.abs(a.alpha)-designFor(a).critical,-.055,0))
    const weight=motion*steady*attached
    if(!weight){a.yawCenter=0;return previous.yaw!(a,rate,coordinated,inertia)}
    // Arrest angular velocity via the finite rudder moment. Do not set a
    // heading or rotate the velocity vector. Side force bleeds off sideslip.
    const tau=inertia[2]*.96/airframes[a.jet].moments[2]
    const gain=Math.max(1.5,Math.min(8,tau/.018-1))
    const brake=Math.max(-1.2,Math.min(1.2,coordinated+gain*(coordinated-a.yawVelocity)))
    return rate+(brake-rate)*weight
  }
}

// Slightly faster roll-in and reversal. Ease off at high normal load to
// avoid demanding a full roll at the same time as a maximum pull.
export function rollGain(a:Plane){
  const effort=a.jet==='orca'?.16:a.jet==='raven'?.08:.12
  return rollCommand(a)*(1+effort*entryBlend(a)*(1-smooth(Math.abs(a.normalG),3,8)))
}
