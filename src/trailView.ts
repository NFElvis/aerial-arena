import {Vector3 as V,type PerspectiveCamera} from 'three'
import {ground} from './terrain.ts'
import type {Match,Slot} from './core.ts'

// A viewing lens, derived entirely from already recorded frames. A second
// departure never steals the camera while the first piece is still visible.
export function trailShot(s:Match,history:Match[],id:Slot,follow?:number){
  const current=s.projectiles.find(o=>o.owner===id&&o.kind==='chaser'&&(follow===undefined||o.id===follow))
  if(current)return {piece:current,point:new V(current.x,current.y,current.z),tail:0,impact:false}
  for(let k=0;k<28;k++){
    const f=k?history[s.tick-k]:s
    if(!f||f.tick!==s.tick-k)break
    const prev=history[f.tick-1]
    if(!prev||prev.tick!==f.tick-1)break
    const piece=prev.projectiles.find(o=>o.owner===id&&o.kind==='chaser'&&(follow===undefined||o.id===follow))
    if(!piece)continue
    const hit=f.contacts.find(o=>o.id===piece.id)
    const pos=hit??piece
    return {piece,point:new V(pos.x,pos.y,pos.z),tail:k+1,impact:!!hit&&(hit.surface==='body'||hit.surface==='wing'||hit.surface==='tail')}
  }
}
export function trailCamera(cam:PerspectiveCamera,s:Match,history:Match[],id:Slot,narrow:number,follow?:number){
  const shot=trailShot(s,history,id,follow)
  if(!shot)return false
  const {piece,point,tail}=shot,age=s.tick-piece.born
  const axis=new V(piece.dx,piece.dy,piece.dz).normalize()
  const right=new V(-axis.z,0,axis.x)
  if(right.lengthSq()<1e-5)right.set(1,0,0)
  right.normalize()
  const up=right.clone().cross(axis).normalize()
  const side=piece.lane%2===0?-1:1
  const leave=Math.min(1,age/24),ease=leave*leave*(3-2*leave)
  const drift=Math.sqrt(tail/28)
  // Open under the wing, arc above the wake, then hold the end of the
  // path long enough to read the result. The plane stays in player hands.
  // On a grazing contact the sparks and the aircraft can be on opposite
  // sides of the lens. Compose both only once a real impact is recorded.
  const b=s.p[1-id],subject=new V(b.x,b.y,b.z)
  const separation=point.distanceTo(subject)
  const approach=Math.max(0,Math.min(1,(125-separation)/103))
  const frame=shot.impact?1:tail?0:approach*approach*(3-2*approach)
  // Hold the rear quarter while tracking so the seeker, fins and nozzle
  // read as separate shapes. Ease back onto the line of flight for contact.
  const quarter=(1-frame)*ease
  // In portrait use the height for separation. Pulling straight back
  // both foreshortens the casing and leaves the target on the side rail.
  const slim=Math.min(1,Math.max(0,(narrow-1)/1.38))
  const vertical=quarter*slim*slim*(3-2*slim)
  const depth=narrow-(narrow-1)*.78*vertical
  const back=(8+ease*3-1.65*quarter+drift*23+frame*(16+Math.min(26,separation*.66)))*depth
  const lift=-2.9+ease*5.2+quarter*.62+1.72*vertical+drift*9
  cam.position.copy(point).addScaledVector(axis,-back)
    .addScaledVector(right,side*(5.1-2.65*ease+3.15*quarter-3.87*vertical+drift*11)).addScaledVector(up,lift)
  cam.position.y=Math.max(cam.position.y,ground(cam.position.x,cam.position.z,s.p[id].map)+2.1)
  cam.up.copy(up)
  cam.fov=51-ease*10+drift*12+frame*9
  cam.lookAt(point.addScaledVector(axis,(2.5+ease*6-1.16*quarter)*(1-drift)*(1-frame)).lerp(subject,frame*.55))
  return true
}
