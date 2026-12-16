import {PerspectiveCamera,Vector3 as V} from 'three'
import {clamp,position,type Plane} from './core.ts'
import {ground,obstacle,crossing,beacon} from './terrain.ts'
import {roof} from './regions.ts'

export const vertical=new V(0,1,0)
export const smooth=(x:number)=>{const k=clamp(x,0,1);return k*k*(3-2*k)}
const degrees=180/Math.PI

// Test the bridge as a volume, not a solid wall down to sea level. Endpoint
// margins include the camera rather than assuming the lens has no thickness.
export function onClearLine(actor:Plane,eye:V){
  const {x,y,z,map}=actor
  const dx=eye.x-x,dy=eye.y-y,dz=eye.z-z
  if(Math.min(y,eye.y)>3000)return true
  const bridge=map==='coast'&&(
    Math.min(Math.abs(z-crossing.z),Math.abs(eye.z-crossing.z))<92||
    (z-crossing.z)*(eye.z-crossing.z)<0||
    Math.min(Math.abs(z-beacon.z),Math.abs(eye.z-beacon.z))<28||
    (z-beacon.z)*(eye.z-beacon.z)<0)
  const steps=clamp(Math.ceil(Math.hypot(dx,dz)/(bridge?2.4:4.2)),1,86)
  for(let i=1;i<=steps;i++){
    const t=i/steps,u=x+t*dx,v=z+t*dz,h=y+t*dy
    if(h<ground(u,v,map)+Math.min(3,t*8))return false
    if((bridge||map==='city')&&obstacle(u,h,v,map))return false
  }
  return true
}

// Camera lenses should track the visible part of an aircraft that is on the
// ground, rather than letting the first terrain sample force a 100 m jump.
export function boomLift(actor:Plane,eye:V){
  const {x,y,z,map}=actor,dx=eye.x-x,dy=eye.y-y,dz=eye.z-z
  if(Math.min(y,eye.y)>3000)return 0
  const steps=clamp(Math.ceil(Math.hypot(dx,dz)/3),1,86)
  let lift=0
  for(let i=1;i<=steps;i++){
    const t=i/steps,u=x+t*dx,v=z+t*dz
    const roofline=map==='city'?roof(u,v,5):0
    const floor=Math.max(ground(u,v,map),roofline?roofline+5:0)
    lift=Math.max(lift,(floor+Math.min(4,t*9)-y)/t-dy)
  }
  return lift
}

export function visibleFuselage(a:Plane):Plane{
  if(a.y>3000)return a
  const floor=ground(a.x,a.z,a.map)
  if(a.y>floor+3)return a
  return {...a,y:floor+3.05}
}

// Pick a constrained lens position without carrying state from the preceding
// frame: direct links, changing viewport and scrubbing see the same pose.
export function openBoom(actor:Plane,eye:V,maxLift=42){
  const a=visibleFuselage(actor)
  const centre=position(a),desired=eye.clone(),span=desired.distanceTo(centre)
  const boom=desired.clone().sub(centre)
  let lift=boomLift(a,desired)
  const shrink=.46*smooth((lift-10)/Math.max(12,span*.55))
  if(shrink>.0001){
    eye.copy(centre).addScaledVector(boom,1-shrink)
    lift=boomLift(a,eye)
  }
  eye.y+=Math.min(lift,Math.max(maxLift,span*.58))
  eye.y=Math.max(eye.y,ground(eye.x,eye.z,a.map)+4.25)
  if(onClearLine(a,eye))return
  // Narrow streets, ridge corners, and open bridge spans. Keep camera and
  // subject on the same side of a volume before resorting to a steep angle.
  const alternatives=[.74,.52,.33,.23]
  for(const r of alternatives){
    eye.copy(centre).addScaledVector(boom,r)
    eye.y+=Math.min(boomLift(a,eye),Math.max(maxLift,span*.58))
    eye.y=Math.max(eye.y,ground(eye.x,eye.z,a.map)+4.25)
    if(onClearLine(a,eye))return
  }
  eye.copy(centre).addScaledVector(boom.setY(0).normalize(),3)
  eye.y+=11
  if(!onClearLine(a,eye))eye.copy(centre).add(new V(0,13,0))
}

// Compose with actual viewport aspect. A camera that zooms only for the
// vertical axis cuts off wingtips on mobile; a center-only fit misses both
// the letterbox and aircraft half-extents.
export function compose(cam:PerspectiveCamera,aim:V,primary:V,radius:number,focal:number,
  secondary?:V,secondaryRadius=0,secondaryWeight=1){
  const direction=aim.clone().sub(cam.position).normalize()
  const x=new V().crossVectors(direction,vertical)
  // Avoid an undefined or violently rolling up vector on a near-vertical
  // line. The rails do not inherit the animated model's bank.
  if(x.lengthSq()<1e-7)x.set(1,0,0)
  else x.normalize()
  const up=new V().crossVectors(x,direction).normalize()
  cam.up.copy(up);cam.lookAt(aim)
  const aspect=Math.max(.22,cam.aspect)
  const fit=(point:V,r:number)=>{
    const v=point.clone().sub(cam.position),d=Math.max(2,v.dot(direction)-r*.55)
    return 2*degrees*Math.atan(Math.max((Math.abs(v.dot(x))+r)/(d*aspect*.84),(Math.abs(v.dot(up))+r)/(d*.77)))
  }
  const first=fit(primary,radius),second=secondary?fit(secondary,secondaryRadius):0
  cam.fov=clamp(Math.max(focal,first,first+(second-first)*secondaryWeight),18,106)
}

export function headingBetween(a:{x:number,z:number},b:{x:number,z:number},fallback:number){
  return Math.hypot(b.x-a.x,b.z-a.z)>3?Math.atan2(b.x-a.x,b.z-a.z):fallback
}
