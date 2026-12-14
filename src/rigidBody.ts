import {Quaternion} from 'three'
import type {Vector3} from 'three'

// Principal body axes, in right-handed order: forward, right, down.
// Positive rates mean right wing down, nose up, nose right. In our world
// renderer those axes are -Z, +X and -Y. Keep this conversion in one place.
export type Triplet=readonly [number,number,number]
export type BodyRates={rollVelocity:number,pitchVelocity:number,yawVelocity:number}

export function angularAcceleration(w:Triplet,moment:Triplet,inertia:Triplet):Triplet{
  const [roll,pitch,yaw]=w,[ix,iy,iz]=inertia
  return [
    (moment[0]+(iy-iz)*pitch*yaw)/ix,
    (moment[1]+(iz-ix)*yaw*roll)/iy,
    (moment[2]+(ix-iy)*roll*pitch)/iz
  ]
}

// Implicit midpoint, with a short fixed iteration at the game's 120 Hz.
// Use the same midpoint for the attitude increment and angular momentum.
// The normalized (1, dt*w/2) increment corresponds to a Cayley rotation.
// With zero external torque both kinetic energy and world momentum should
// remain constant even while all three body-axis speeds are changing.
export function rotateBody(q:Quaternion,state:BodyRates,moment:Triplet,inertia:Triplet,dt:number){
  const x=state.rollVelocity,y=state.pitchVelocity,z=state.yawVelocity
  const h=.5*dt
  let mid:Triplet=[x,y,z]
  for(let n=0;n<4;n++){
    const a=angularAcceleration(mid,moment,inertia)
    mid=[x+h*a[0],y+h*a[1],z+h*a[2]]
  }
  state.rollVelocity=2*mid[0]-x
  state.pitchVelocity=2*mid[1]-y
  state.yawVelocity=2*mid[2]-z
  q.multiply(new Quaternion(h*mid[1],-h*mid[2],-h*mid[0],1)).normalize()
}

// The two normal forces only bend the velocity. Rotate through their arc
// before doing longitudinal work. The caller then adds thrust and gravity.
export function bendVelocity(v:Vector3,lift:Vector3,side:Vector3,normal:number,lateral:number,dt:number){
  const speed=v.length()
  if(speed<1e-8)return
  const angle=Math.hypot(normal,lateral)*dt/speed
  if(angle<1e-12)return
  const t=dt*Math.sin(angle)/angle
  v.multiplyScalar(Math.cos(angle)).addScaledVector(lift,t*normal).addScaledVector(side,t*lateral)
}

// Export YXZ angles for the camera and pilots. Derive pitch with atan2
// instead of dropping roll over a finite zone around the vertical pole.
export function exportPose(q:Quaternion,a:{yaw:number,pitch:number,bank:number}){
  const {x,y,z,w}=q
  const fx=2*(x*z+w*y),fz=1-2*(x*x+y*y),horizontal=Math.hypot(fx,fz)
  a.pitch=Math.atan2(2*(w*x-y*z),horizontal)
  if(horizontal>1e-10){
    a.yaw=Math.atan2(fx,fz)
    a.bank=Math.atan2(2*(x*y+w*z),1-2*(x*x+z*z))
  }else{
    // At the pole only the combined angle is observable.
    const combined=Math.atan2(2*(w*y-x*z),1-2*(y*y+z*z))
    a.bank=(a.yaw-combined)*Math.sign(a.pitch)
    a.bank=Math.atan2(Math.sin(a.bank),Math.cos(a.bank))
  }
}
