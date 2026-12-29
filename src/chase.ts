import {Euler,Quaternion,Vector3,PerspectiveCamera} from 'three'
import {position,ahead,clamp,orientation,type Plane} from './core.ts'
import {fleet} from './fleet.ts'
import {exterior} from './outerShape.ts'
import {ground} from './terrain.ts'
import {lensLift} from './finaleCamera.ts'
import {pace,buffet} from './ride.ts'
import {continuous} from './beam.ts'

// A high cliff behind a wing can be hundreds of metres above the aircraft.
// Retract along the intended camera arm instead of lifting the lens over it.
export function clearBoom(cam:PerspectiveCamera,a:Plane,pad:number){
  const p=cam.position
  if(a.map!=='pillars'){
    p.y=Math.max(p.y,ground(p.x,p.z,a.map)+pad)
    return
  }
  const dx=p.x-a.x,dy=p.y-a.y,dz=p.z-a.z
  const length=Math.hypot(dx,dy,dz),steps=Math.min(120,Math.ceil(length/2.5))
  const blocked=(t:number)=>a.y+dy*t<ground(a.x+dx*t,a.z+dz*t,a.map)+pad
  for(let i=1;i<=steps;i++){
    if(!blocked(i/steps))continue
    let lo=(i-1)/steps,hi=i/steps
    for(let j=0;j<6;j++){
      const t=.5*(lo+hi)
      if(blocked(t))hi=t
      else lo=t
    }
    const f=Math.max(0,lo-.75/length)
    p.set(a.x+dx*f,a.y+dy*f,a.z+dz*f)
    break
  }
}

// Orbit the existing chase pose around the aircraft. At zero offset this
// gives exactly the same lens, bank and framing, including during zoom.
export type ViewAngles=[number,number]&{relative?:Quaternion,returning?:boolean,distance?:number}
export function glanceFrom(cam:PerspectiveCamera,a:Plane,angles:ViewAngles,first:boolean){
  if(first){
    cam.quaternion.multiply(new Quaternion().setFromEuler(new Euler(-angles[1],angles[0],0,'YXZ')))
    return
  }
  const frame=orientation(a,a.horizon)
  const delta=frame.clone().multiply(angles.relative??
    new Quaternion().setFromEuler(new Euler(-angles[1],angles[0],0,'YXZ'))).multiply(frame.invert())
  const p=position(a)
  cam.position.sub(p).applyQuaternion(delta).add(p)
  clearBoom(cam,a,3.4)
  cam.quaternion.premultiply(delta)
}

// Compose the two saved positions from a point behind the selected jet.
// Bisect the two sight lines instead of looking at the midpoint, so the
// nearer aircraft keeps its share of the frame even at large separations.
export function pairView(cam:PerspectiveCamera,a:Plane,b:Plane,narrow:number){
  const near=position(a),far=position(b),along=far.clone().sub(near)
  const direction=along.lengthSq()<1?ahead(a):along.normalize()
  const upright=new Vector3(0,1,0)
  const side=direction.clone().cross(upright)
  if(side.lengthSq()<1e-5)side.set(Math.cos(a.yaw),0,-Math.sin(a.yaw))
  side.normalize()
  const rise=side.clone().cross(direction).normalize()
  const scale=fleet[a.jet].distance*narrow
  // A longer lens with matching dolly-back retains the foreground size
  // and gives the second aircraft more pixels at large separations.
  const fraction=clamp((near.distanceTo(far)-120)/1700,0,1)
  const lens=1+3.35*fraction*fraction*(3-2*fraction)
  const half=Math.atan(Math.tan(23*Math.PI/180)/lens)
  cam.position.copy(near).addScaledVector(direction,-35*scale*lens)
    .addScaledVector(side,14).addScaledVector(rise,9)
  cam.position.y+=lensLift(a,cam.position)
  const r=near.distanceTo(cam.position)
  const front=near.sub(cam.position).normalize(),back=far.sub(cam.position).normalize()
  const bisect=front.clone().add(back)
  const fit=front.angleTo(back)*.5+Math.atan(10*scale/Math.max(1,r))
  cam.fov=Math.min(108,Math.max(half,fit)*360/Math.PI)
  cam.up.copy(upright)
  cam.lookAt(cam.position.clone().add(bisect))
}
// Integrate the constant-speed and damped parts of a return in the same
// frame. The time to cross the join then does not depend on refresh rate.
export function centerFraction(r:number,dt:number,steering=false){
  if(r<.0005)return 0
  const limit=steering?11.2:10,gain=steering?21:16
  const knee=limit/gain,linear=Math.max(0,(r-knee)/limit)
  const left=dt<=linear?r-limit*dt:Math.min(r,knee)*Math.exp(-gain*(dt-linear))
  return left<.0005?0:left/r
}
export function centerLook(angles:[number,number],dt:number,steering=false):[number,number]{
  const f=centerFraction(Math.hypot(...angles),dt,steering)
  return f?[angles[0]*f,angles[1]*f]:[0,0]
}

// A held glance hides the aiming UI. On release, bring it back as soon as
// the nose is well inside the lens, even while the last few degrees settle.
export function sightReturning(angles:ViewAngles,cam:PerspectiveCamera){
  if(!angles.returning)return false
  const arc=angles.relative?2*Math.acos(Math.min(1,Math.abs(angles.relative.w))):Math.hypot(...angles)
  return arc<cam.fov*Math.PI/180*.225*Math.min(1,cam.aspect)
}

// Keep room for the controls throughout a replay. Hiding the bar on idle
// must not move the camera. On takeover return the boom, not the controls,
// to its flying position. A clean recording uses the original composition.
export function reviewBlend(watching:boolean,clean:boolean,seconds=Infinity){
  if(clean)return 0
  if(watching)return 1
  const u=clamp(seconds/.32,0,1)
  return 1-u*u*(3-2*u)
}

// The nose stays on the camera's vertical centreline. The mount translates
// across the flight path, but never steers the viewing direction sideways.
export function chase(cam:PerspectiveCamera,a:Plane,t:number,narrow:number,steady:boolean,first:boolean,cockpit=false,intensity=1,inside=0,reviewHeight=0,review=1){
  const p=position(a),dir=ahead(a)
  const span=(1-.51*a.zoom)*Math.min(1,cam.aspect)
  const gain=steady?0:clamp(intensity,0,1.35)
  const fast=pace(a.speed),precision=1-a.zoom*.93
  const low=1-clamp((a.y-ground(a.x,a.z,a.map)-12)/131,0,1)
  // On a 4:3 display keep the inboard edges and the text on both
  // shoulder instruments in view. Preserve the original zoom lens.
  const extra=cockpit?clamp(Math.atan(1.065/cam.aspect)*360/Math.PI-66,0,12):0
  const base=cockpit?66+extra*(1-a.zoom):56
  // Progressive widening with a short extra impulse when boost spools up.
  // Zoom nearly removes it. The telephoto view should not breathe on thrust.
  // Extend the periphery through the Falcon's normal full-throttle range.
  // Let boost take over at top speed. No additional camera shake or lag.
  const rush=a.realistic?pace(a.speed+34)*(1-.82*a.camThrust)*precision:0
  const field=13.25*(fast-pace(185))+a.camThrust*4.82+1.57*a.camImpulse+
    (2.85+1.65*low)*rush+
    1.48*a.load+.97*fast*low+1.85*(a.surge-a.camThrust)
  const lens=base+gain*precision*(cockpit?.55:1)*clamp(field,-5.8,18.3)
  cam.fov=lens*(1-a.zoom*.524)
  const scale=Math.tan(cam.fov*Math.PI/360)/Math.tan(lens*Math.PI/360)
  const bank=steady?a.horizon:cockpit?a.bank+a.spin:a.manual?a.bank:a.horizon+a.cameraBank*span*.62*gain
  const rotation=new Quaternion().setFromEuler(new Euler(a.pitch,a.yaw,bank,'YXZ'))
  const right=new Vector3(1,0,0).applyQuaternion(rotation)
  const up=new Vector3(0,1,0).applyQuaternion(rotation)
  const look=new Vector3(0,0,-1).applyQuaternion(rotation)
  const shock=Math.max(0,1-a.hitAge*3.1)*(a.impact===2?1.35:.52)
  const recoil=a.flash>0&&!continuous(a) ? .0018 : 0
  const pulse=(Math.sin(t*127)+Math.sin(t*87+.3)*.48)*(recoil+shock*.011)
  const separated=a.realistic?clamp((Math.abs(a.alpha)-.2)*8,0,1):0
  // An impaired airframe shudders under load. It settles when unloaded,
  // and steady mode and zoom attenuate it like the rest of the mount.
  const tremor=a.realistic?Math.max(a.port,a.starboard,a.tail,a.hull)*a.load*
    (.32*Math.sin(t*48)+.24*Math.sin(t*76.4+1.2)):0
  const jitter=buffet(t,a.load,a.speed,a.surge,inside,low)+tremor+
    separated*(.31*Math.sin(t*57.23)+.23*Math.sin(t*83.75+.6))
  const vibration=gain*scale*precision*(pulse+jitter*(first?.00152:.00235))
  cam.up.copy(up)
  if(first){
    const [z,,length,rise,base]=exterior[a.jet].glass
    cam.position.copy(p).addScaledVector(dir,cockpit?-z-length*.2:6).addScaledVector(up,cockpit?base+.72*rise:1.1)
    cam.lookAt(cam.position.clone().add(dir).addScaledVector(up,vibration))
    return
  }
  const dolly=gain*precision*(a.cameraPush*1.68+a.camImpulse*.58+.76*rush)
  const steep=a.realistic||reviewHeight?Math.sin(a.bank+a.spin-a.horizon)**2*gain*precision*(1-a.axialRoll):0
  // Reserve the lower strip of the spectator view for the scrubber.
  // Keep identical framing on either side of a swap, without steering the lens.
  const room=reviewHeight?clamp(720/reviewHeight,.68,1.75)*review:0
  const distance=(27.1+dolly+steep*1.85+5.3*room)*fleet[a.jet].distance
  const tilt=Math.tan(lens*Math.PI/360)
  const travel=gain*scale*precision
  const heave=(a.camLift*(a.manual?.48:1)-.38*a.camImpulse-.36*low*fast+.108*jitter)*travel
  // With a wide lens, slowing through a roll used to move even a perfectly
  // centred airframe in screen space. Follow more of the framing change.
  const height=distance*(.28+.24*(tilt-.52)-.028*steep*(1-Math.min(1,room))-.10*room)+heave
  const offset=(a.manual?.28:1)*a.camSlide*travel
  cam.position.copy(p).addScaledVector(look,-distance*narrow/scale)
    .addScaledVector(up,height*narrow).addScaledVector(right,offset)
  clearBoom(cam,a,3.4)
  const ray=look.clone().addScaledVector(up,-.181*scale*tilt+vibration)
  cam.lookAt(cam.position.clone().add(ray))
}

// Move the observer and change the lens together. A pure dolly against a
// skyline several km away leaves everything except the near jet nearly still.
// Preserve the original zoom range: projected size varies as 1/(boom*tan(fov/2)).
export function observerView(cam:PerspectiveCamera,a:Plane,t:number,narrow:number,angles:ViewAngles,height:number,review:number){
  chase(cam,a.zoom?{...a,zoom:0}:a,t,narrow,true,false,false,0,0,height,review)
  const distance=angles.distance??1
  if(distance!==1){
    const lens=Math.cbrt(distance)
    cam.fov=Math.atan(Math.tan(cam.fov*Math.PI/360)*lens)*360/Math.PI
    const pivot=position(a)
    const boom=cam.position.sub(pivot)
    // The chase view reserves space below the plane for replay controls.
    // Keep its screen anchor through zoom, also after rotating the orbit.
    const local=boom.clone().applyQuaternion(cam.quaternion.clone().invert())
    cam.rotateX(Math.atan2(local.y*lens,local.z)-Math.atan2(local.y,local.z))
    boom.multiplyScalar(distance/lens).add(pivot)
  }
  glanceFrom(cam,a,angles,false)
}

// A nearby observation point outside the flow, above the wing. Use a
// transported horizon to keep the view continuous in steep climbs.
export function escort(cam:PerspectiveCamera,a:Plane,t:number,narrow:number,steady:boolean){
  const q=orientation(a,a.horizon+(steady?0:a.cameraBank*.82))
  const scale=fleet[a.jet].distance*narrow
  const offset=steady?0:Math.sin(t*.396-.88)
  const drift=steady?0:Math.sin(.663*t)
  cam.fov=43
  cam.position.set(17.45+offset*3.57,6.93+drift*2.05,12.7-offset*6.21)
    .multiplyScalar(scale).applyQuaternion(q).add(position(a))
  clearBoom(cam,a,4)
  cam.up.set(0,1,0).applyQuaternion(q)
  cam.lookAt(position(a).addScaledVector(ahead(a),.42))
}
