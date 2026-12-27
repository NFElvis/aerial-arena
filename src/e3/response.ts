import type {Plane} from '../core.ts'
import {airframes,soundSpeed} from '../airdata.ts'
import {pressure,g,trimAngle} from '../e2/model.ts'
import type {RateControl} from '../e2/forces.ts'

function blend(value:number,lo:number,hi:number){
  const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)))
  return t*t*(3-2*t)
}

// The schedule is a handling choice for these five fictional jets. Use
// dynamic pressure so the same airspeed buys less response at altitude.
// Leave slow flight alone and ease the extra demand near the speed of sound.
export function entryBlend(a:Plane){
  return blend(pressure(a.y,a.speed),14000,30000)*(1-.25*blend(a.speed/soundSpeed(a.y),.95,1.25))
}

// Follow slow, steady mouse travel once the surfaces have enough authority.
export const trackingBlend=(a:Plane)=>blend(pressure(a.y,a.speed),14000,23000)

// Only a guided bank needs a faster roll-in. Keep the original manual
// roll rate, single-roll command and conservative terrain forecast.
function rollIn(a:Plane){
  return a.mouseAim?blend(Math.hypot(a.lookX,a.lookY),.05,.20):1
}
export function bankRate(a:Plane,error:number,normalRate:number){
  const q=entryBlend(a)*rollIn(a)
  const light=1-.5*blend(Math.abs(a.normalG),3.6,9)
  const cap=Math.min(4.5,normalRate*(1+.69*q*light))
  const gain=q*blend(Math.abs(error),.02,.42)
  const rate=-error*(6.8+5*gain)-.2*gain*a.rollVelocity
  return Math.max(-cap,Math.min(cap,rate))
}

// Never read the other aircraft. The ring is a direction chosen by the
// pilot. Back off the extra authority as sideslip builds or the error closes.
export function rudderGain(a:Plane){
  if(!a.mouseAim)return 1
  return 1+.78*entryBlend(a)*blend(Math.abs(a.lookX),.075,.28)*(1-blend(Math.abs(a.beta),.043,.082))
}
export function pointingGain(a:Plane,x:number,y:number){
  return 1+.15*entryBlend(a)*blend(Math.hypot(x,y),.025,.095)
}

export const entryControl:RateControl={
  rudderGain,
  roll(a,rate){
    // More travel while the measured rate lags, opposite travel to arrest it.
    return rate+1.5*entryBlend(a)*rollIn(a)*(rate-a.rollVelocity)
  },
  pitch(a,rate,error,perG,alphaRate,load,inertia){
    const q=entryBlend(a)
    if(!q)return rate
    const spec=airframes[a.jet]
    const [ix,iy,iz]=inertia
    const demand=blend(error/perG,.45,4)
    const pull=1.24*demand*rate
    // In the unsaturated region the pitch rate responds with time constant
    // Iyy * elevator travel / available moment. Compare the time left to
    // reach the requested incidence with this lag, then lead the release.
    const tau=iy*1.15/spec.moments[1]
    const rising=Math.max(0,alphaRate)
    const remaining=error/Math.max(.00001,rising)
    const ease=.69*rising*(1-blend(remaining,.36*tau,1.6*tau))
    // Euler pitch coupling during a rolling pull. Request the opposing
    // elevator moment through the same servo. No torque is injected.
    const coupled=(iz-ix)*a.yawVelocity*a.rollVelocity*tau/iy
    return rate+q*(pull-blend(load,4,7)*(ease+coupled))
  }
}

// A steadily moving ring asks for a turn. At speed, holding wings level
// would eventually saturate the rudder. Bank into that motion while the
// measured drag persists. A centred ring or a reversal cannot start a roll.
export function followBank(a:Plane,bank:number,arc:number){
  if(!a.cursorRun||arc||a.cursorVX*bank<=0)return bank
  const speed=a.cursorVX*Math.cos(a.pitch)
  const direction=Math.sign(speed),omega=Math.abs(speed)
  const factor=trackingBlend(a)*blend(a.cursorRun,.10,.22)*blend(omega,.025,.09)*
    (1-blend(omega,.31,.64))*(1-blend(Math.abs(a.lookY),.055,.19))
  const expected=Math.min(1.26,Math.atan(omega*a.speed/g))
  return bank+factor*direction*Math.max(0,expected-direction*bank)
}

// Mouse events may arrive every 1, 2, 3 or 4 physics ticks. Estimate speed
// from travel over the whole interval instead of pulsing the bank command
// on alternate ticks. The estimate is part of the ordinary replay state.
export function trackDrag(a:Plane,sweep:number,drop:number,dt:number){
  const delta=Math.hypot(sweep,drop),idle=a.cursorIdle
  const moving=delta>=.00001
  a.cursorIdle=moving?0:Math.min(2,idle+dt)
  a.cursorBrake=moving?0:Math.max(0,a.cursorBrake-dt)
  if(!moving&&a.cursorIdle<.055)return
  if(!moving||delta>.026||sweep*a.cursorVX-drop*a.cursorVY<-.00001){
    if(!moving&&a.cursorRun>.12)a.cursorBrake=.1
    a.cursorVX=a.cursorVY=a.cursorRun=0
    return
  }
  const elapsed=dt+Math.min(.05,idle)
  const weight=1-Math.exp(-elapsed/.075)
  a.cursorVX+=(sweep/elapsed-a.cursorVX)*weight
  a.cursorVY+=(-drop/elapsed-a.cursorVY)*weight
  a.cursorRun=Math.min(.24,a.cursorRun+(a.cursorRun?elapsed:dt))
}

// On a wide sweep the mouse can sit past the wingtip. Pointing all the
// lift sideways loses the vertical support load. Reserve that component
// with bank, then let the rudder return towards coordinated flight.
export function supportTurn(a:Plane,cursor:{goal:number,normal:number,rudder:number,arc:number}){
  const aim=a.pitch+a.lookY
  const span=Math.abs(a.lookX)*Math.cos(a.pitch)
  if(span<=.62||cursor.arc||a.bank*a.lookX>=0||cursor.goal*a.lookX<=0)return
  const w=trackingBlend(a)*blend(span,.62,1.28)*blend(a.normalG,3.5,6.6)*
    (1-blend(Math.abs(a.lookY),.06,.23))*(1-blend(Math.abs(aim),.19,.51))*
    (1-blend(Math.abs(a.rollVelocity),.32,3.3))
  if(!w)return
  const slope=Math.asin(Math.max(-1,Math.min(1,a.vy/a.speed)))
  const error=aim-trimAngle(a,a.speed)-slope
  const support=Math.cos(slope)+Math.max(-1.8,Math.min(2.1,error*a.speed/(g*.95)))
  const load=Math.max(2,a.normalG)
  const bank=Math.acos(Math.max(-.8,Math.min(.8,support/load)))
  cursor.goal+=w*(Math.sign(cursor.goal)*bank-cursor.goal)
  cursor.rudder*=1-w
}
