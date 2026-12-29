import type {Plane} from '../core.ts'
import {airframes} from '../airdata.ts'
import {designs,loadEnvelope,rating} from '../e2/model.ts'
import type {RateControl} from '../e2/forces.ts'
import {entryControl,entryBlend} from '../e3/response.ts'
import {smooth} from './limits.ts'

type BodyInput={direct:boolean,up:number,right:number,flip:number,level:boolean}
type State=Plane & {pitchCenter?:0|1|2}

// 0 idle, 1 explicit pitch input, 2 stick centering. Store this in the
// match, not in the view. A replay or takeover can start on any tick.
export function pitchInput(a:State,c:BodyInput){
  if(a.mouseAim||c.level||a.lowAssist||c.flip||a.rollRemaining||(!c.direct&&c.right)){
    a.pitchCenter=0
  }else if(c.up)a.pitchCenter=c.direct?1:0
  else if(a.pitchCenter)a.pitchCenter=2
}

// Releasing pitch while still holding roll is not a pure axial roll yet.
// Let the support trim fade in as the outstanding normal load disappears.
export function rollSupport(a:State){
  if(a.pitchCenter!==2)return 1
  const support=Math.cos(a.bank)*Math.hypot(a.vx,a.vz)/Math.max(1,a.speed)
  return 1-smooth(Math.abs(a.normalG-support),.25,1.5)
}

function tracking(a:Plane){
  return a.mouseAim&&rating(a)?entryBlend(a):0
}
export function followGain(a:Plane,x:number,y:number){
  return 1+.2*tracking(a)*smooth(Math.hypot(x,y),.018,.10)
}

export const pilotControl:RateControl={
  ...entryControl,
  pitch(a:State,rate,error,perG,alphaRate,load,inertia){
    const feedback=entryControl.pitch(a,rate,error,perG,alphaRate,load,inertia)
    if(a.pitchCenter!==1||load>=-1)return feedback
    const reserve=a.normalG-loadEnvelope(a).negative
    const near=1-smooth(reserve,.18,2.5)
    const restoring=(inertia[2]-inertia[0])*a.yawVelocity*a.rollVelocity*1.15/airframes[a.jet].moments[1]
    return feedback+near*(.68*Math.max(0,-alphaRate)-restoring)
  },
  yaw(a:State,rate){
    if(a.pitchCenter===2){
      const free=1-smooth(Math.abs(a.rudder),.01,.15)
      const slip=1-smooth(Math.abs(a.beta),.048,.12)
      const weight=free*slip*(1-smooth(Math.abs(a.alpha)-designs[a.jet].critical,-.05,0))
      const damp=Math.max(-1.2,Math.min(1.2,-1.8*a.yawVelocity))
      return rate+(damp-rate)*weight
    }
    const weight=tracking(a)*smooth(Math.hypot(a.lookX,a.lookY),.018,.16)
    return rate+.5*weight*(rate-a.yawVelocity)
  },
  center(a:State,goal,base,error,alpha,inertia,perG){
    if(a.pitchCenter!==2)return goal
    // After neutral the old positive-gain pull could interpret a recovery
    // from negative g as a fresh command. Use the unboosted loop here.
    const rate=a.pitchVelocity
    const motion=smooth(Math.abs(rate),.01,.07)
    // At low dynamic pressure a tiny load error can span a large angle.
    // Release the damper as the remaining load error becomes negligible.
    const offTrim=smooth(Math.abs(error),Math.max(.035*Math.PI/180,.020*perG),
      Math.max(.28*Math.PI/180,.09*perG))
    const weight=Math.max(motion,offTrim)
    if(!weight){a.pitchCenter=0;return base}
    // Rate damping through the bounded elevator. The path continues to
    // curve with the actual lift. Cancel the rotation rather than abruptly
    // demanding a change of incidence while the velocity catches up.
    const tau=inertia[1]*1.15/airframes[a.jet].moments[1]
    // Aim to arrest rotation on the scale of a 60 Hz input tick.
    // A saturated or damaged surface will take longer.
    const feedback=Math.max(1.5,Math.min(7,tau/.017-1))
    const brake=Math.max(-1.75,Math.min(1.75,-feedback*rate+.047*base))
    const critical=designs[a.jet].critical
    const recovery=smooth(Math.abs(alpha)-critical,-.028,.004)
    return base+weight*(1-recovery)*(brake-base)
  }
}
