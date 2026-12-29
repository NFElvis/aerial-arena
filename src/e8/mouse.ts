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
  cursor.goal*=1-fine
  // Ease off the pedal as the nose catches up. During a loaded bank the
  // same body-axis rate also supports pitch, so leave it to the instructor.
  const brake=.8*fine*(1-smooth(Math.abs(a.bank),.15,.55))
  cursor.rudder=clamp(cursor.rudder-brake*a.yawVelocity)
}
