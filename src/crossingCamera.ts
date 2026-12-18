import {Vector3,type PerspectiveCamera} from 'three'
import {ahead,position,type Match} from './core.ts'
import {lensLift} from './finaleCamera.ts'

// Lock the camera to one side of the crossing. A sightline pointing from
// one jet at the other would reverse in a single frame at the merge.
export function crossingCamera(cam:PerspectiveCamera,s:Match,anchor:Match,narrow:number){
  const [a,b]=s.p,pa=position(a),pb=position(b)
  const centre=pa.clone().lerp(pb,.5)
  const [m,n]=anchor.p
  const axis=ahead(m).multiplyScalar(m.speed).addScaledVector(ahead(n),-n.speed)
  const side=axis.cross(new Vector3(0,1,0))
  if(side.lengthSq()<.001)side.set(1,0,0)
  side.normalize()
  const span=pa.distanceTo(pb)
  // Ease the dolly near minimum separation. Maintain enough margin for
  // the wings on narrow displays and climb above intervening rooftops.
  const range=(Math.hypot(span*.82,52)+19)*narrow
  cam.position.copy(centre).addScaledVector(side,range*.9)
  cam.position.y+=range*.48
  cam.position.y+=Math.max(lensLift(a,cam.position),lensLift(b,cam.position))
  cam.up.set(0,1,0)
  const front=pa.sub(cam.position),back=pb.sub(cam.position)
  const nearest=Math.min(front.length(),back.length())
  const half=front.angleTo(back)*.5
  // A high-low pass can put the lower aircraft behind the scrub bar.
  // Aim between the two rays so both pilots keep the same screen margin.
  const fit=Math.min(.68,.81*cam.aspect)
  const halfFov=Math.atan(Math.tan(half+Math.atan(11/nearest))/fit)
  cam.fov=Math.min(110,Math.max(42,halfFov*360/Math.PI))
  cam.lookAt(front.normalize().add(back.normalize()).add(cam.position))
}
