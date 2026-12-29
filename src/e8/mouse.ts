import {angle,clamp,type Plane} from '../core.ts'
import {smooth} from '../e4/limits.ts'

// The nose may already be on the ring while the velocity vector still
// trails it. Ask for bank as that gap grows, not simply because the mouse
// sent several small movements in a row.
export function fineAim(a:Plane,cursor:{goal:number,arc:number,rudder:number},cosPath:number){
  if(cursor.arc||a.cursorPass)return
  const heading=angle(Math.atan2(-a.vx,-a.vz)-a.yaw+a.lookX)
  const course=Math.abs(heading)*cosPath
  const nose=Math.abs(a.lookX)*Math.cos(a.pitch)
  // Keep the wings quiet through 3.4°, then share the turn with the
  // ailerons up to 8.3°. Leave dive gestures and vertical loops alone.
  const fine=(1-smooth(Math.max(course,nose),.06,.145))*
    (1-smooth(Math.abs(a.lookY),.06,.15))*(1-smooth(Math.abs(a.pitch),.7,1.1))
  if(!fine)return
  // Borrow a little bank earlier on a sustained pan. Lead the roll-out
  // by 120 ms at most, using the measured body rate so the wing doesn't
  // hunt around the transition when the flight path catches up.
  const run=smooth(a.cursorRun,.025,.12)
  const motion=run*smooth(Math.abs(a.cursorVX),.03,.1)
  cursor.goal*=(1-fine)*(1+.45*fine*motion)
  cursor.goal-=.12*fine*(2-fine)*a.rollVelocity

  // Dampen motion relative to a moving ring. The existing mouse speed
  // estimate resets on reversal. Taper the feed on missed input samples,
  // reserving stronger braking for a confirmed stop after a long drag.
  const brake=.8*fine*(1-smooth(Math.abs(a.bank),.15,.55))
  const lead=clamp(a.cursorVX,-.25,.25)*Math.cos(a.pitch)*run*(1-smooth(a.cursorIdle,.016,.055))
  const stop=1.5*fine*smooth(a.cursorBrake,0,.05)
  cursor.rudder=clamp(cursor.rudder-brake*(a.yawVelocity-.85*lead)-stop*a.yawVelocity)
}
