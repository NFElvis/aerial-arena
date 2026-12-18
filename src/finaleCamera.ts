import {PerspectiveCamera,Vector3 as V} from 'three'
import {ahead,clamp,orientation,position,type Match,type Plane,type Slot} from './core.ts'
import {fleet} from './fleet.ts'
import {ground,obstacle} from './terrain.ts'
import {roof} from './regions.ts'
import {lastContact} from './aftermath.ts'
import {fins,tails,wings} from './planform.ts'
import {exterior} from './outerShape.ts'

// Lift only as far as required by the tallest intervening slope. Sampling
// the whole boom keeps the subject visible across the lip of a ridge.
export function lensLift(a:Plane,eye:V){
  const dx=eye.x-a.x,dz=eye.z-a.z,dy=eye.y-a.y
  if(Math.min(a.y,eye.y)>3000)return 0
  const steps=clamp(Math.ceil(Math.hypot(dx,dz)/3),1,120)
  let lift=0
  for(let i=1;i<=steps;i++){
    const t=i/steps,x=a.x+t*dx,z=a.z+t*dz
    const roofline=a.map==='city'?roof(x,z,5):0
    const floor=Math.max(ground(x,z,a.map),roofline?roofline+5:0)
    lift=Math.max(lift,(floor+Math.min(4,t*9)-a.y)/t-dy)
  }
  return lift
}

// Choose one side for the whole cut. Evaluate a broadside silhouette,
// the projected motion of the recorded contact and clearance above scenery.
// This works in world space, including near vertical and inverted attitudes.
export function framing(last:Match,subject:Slot){
  const a=last.p[subject],other=last.p[1-subject],pair=last.reason==='空中相撞'
  const mark=lastContact(last,subject)
  const at=mark?[mark.x-a.x,mark.y-a.y,mark.z-a.z] as const:[0,0,0] as const
  const across=pair?new V(other.vx-a.vx,other.vy-a.vy,other.vz-a.vz):
    mark?new V(mark.fromX-mark.x,mark.fromY-mark.y,mark.fromZ-mark.z):new V()
  across.normalize()
  const near=new V(...at).normalize(),up=new V(0,1,0).applyQuaternion(orientation(a))
  const forward=ahead(a),arm=new V(),eye=new V(),origin=position(a)
  let best=-Infinity,heading=a.yaw,side=1,tilt=.32
  for(const sign of [-1,1])for(const offset of [.78,1.08,1.38,1.68,2.05,2.4]){
    const az=a.yaw+sign*offset
    for(const slope of [.3,.61,-.23,.95]){
      arm.set(Math.sin(az),slope,Math.cos(az)).normalize()
      const profile=1-arm.dot(forward)**2
      const bank=Math.abs(arm.dot(up))
      const lateral=arm.dot(across)
      let score=.69*arm.dot(near)-(pair?3:1.76)*(lateral-(pair?0:.1))**2+
        .5*profile+.63*bank-.2*Math.abs(offset-1.26)-.31*Math.abs(slope-.32)
      if(score<=best)continue
      const span=48*fleet[a.jet].distance
      eye.copy(origin).addScaledVector(arm,span)
      score-=Math.min(4,lensLift(a,eye)*.14)
      // The pull-back sweeps an arc. A clear contact frame alone can
      // still carry the camera through a tower during the aftermath.
      if(score>best&&a.y<2400){
        for(const t of [.52,1]){
          const sweep=az+sign*t*.32
          eye.set(Math.sin(sweep),slope+t*.09,Math.cos(sweep)).normalize()
            .multiplyScalar(32*fleet[a.jet].distance+53*t).add(origin)
          score-=Math.min(3,lensLift(a,eye)*.075)
          if(score<=best)break
        }
      }
      if(a.map==='coast'&&a.y<350){
        for(let d=4;d<=span;d+=4){
          const p=eye.copy(origin).addScaledVector(arm,d)
          if(obstacle(p.x,p.y,p.z,a.map)){score-=4;break}
        }
      }
      if(score>best){best=score;heading=az;side=sign;tilt=slope}
    }
  }
  return {at,side,heading,tilt,pair,airburst:!!mark?.splash}
}

export type CloseUp=ReturnType<typeof framing>&{pan:number,after:number,falling?:boolean}

// Protect the actual photographed outline, especially a vertical nose
// against the top strip. Grow the field of view without moving the boom
// through a ridge. The far side of the review bar needs extra clearance.
export function fitSilhouette(cam:PerspectiveCamera,a:Plane){
  const jet=a.jet,shape=exterior[jet]
  const inverse=cam.quaternion.clone().invert()
  const centre=position(a).sub(cam.position).applyQuaternion(inverse)
  const rotation=inverse.multiply(orientation(a)),p=new V()
  let slope=Math.tan(cam.fov*Math.PI/360)
  function include(x:number,y:number,z:number){
    p.set(x,y,z).applyQuaternion(rotation).add(centre)
    if(p.z>=-1)return
    slope=Math.max(slope,Math.abs(p.x)/(-p.z*.87*cam.aspect),Math.abs(p.y)/(-p.z*(p.y>0?.76:.735)))
  }
  include(0,0,shape.nose);include(0,0,shape.tail)
  for(const s of [-1,1]){
    for(const [x,y,z] of fins[jet])include(s*x,y,z)
    for(const [x,z] of tails[jet])include(s*x,0,z)
    for(const [x,z,w,y] of wings[jet]){include(s*x,y,z);include(s*x,y,w)}
  }
  cam.fov=Math.max(cam.fov,Math.min(94,Math.atan(slope)*360/Math.PI))
}

export function placeClose(cam:PerspectiveCamera,a:Plane,b:Plane,narrow:number,shot:CloseUp){
  const {heading,side,pan,tilt,pair}=shot
  const after=Math.max(0,shot.after)
  const angle=heading+side*pan*(shot.falling?.22:.16)
  const retreat=1-Math.exp(-after*after*1.1)
  const centre=position(a),aim=centre.clone()
  const outside=shot.airburst?Math.exp(-pan*pan*3):0
  const separation=pair?position(b).sub(centre).multiplyScalar(shot.falling?Math.exp(-after*after*3):1):new V()
  // Compose a collision around the midpoint without moving either aircraft.
  if(pair){
    centre.addScaledVector(separation,.5)
    aim.copy(centre)
  }else if(outside){
    aim.addScaledVector(new V(...shot.at),.45*outside)
  }else{
    aim.addScaledVector(new V(...shot.at).clampLength(0,6),.38*Math.exp(-pan*pan*2))
  }
  const span=pair?Math.max(fleet[a.jet].distance,fleet[b.jet].distance):fleet[a.jet].distance
  const distance=((32+Math.min(pan,0)**2*3.3)*span+retreat*(shot.falling?25:53)+
    separation.length()*1.58+outside*Math.hypot(...shot.at)*1.03)*narrow
  cam.fov=38+retreat*6
  const arm=new V(Math.sin(angle),tilt+.045*pan,Math.cos(angle)).normalize()
  cam.position.copy(centre).addScaledVector(arm,distance)
  let lift=Math.max(lensLift(a,cam.position),pair?lensLift(b,cam.position):0)
  // In a narrow valley, shorten a blocked arm before raising the lens.
  // An unrestricted vertical jump over a nearby peak loses all detail.
  let reach=distance
  while(!pair&&lift>reach*.68&&reach>26){
    reach=Math.max(26,reach*.88)
    cam.position.copy(centre).addScaledVector(arm,reach)
    lift=lensLift(a,cam.position)
  }
  if(reach<distance)cam.fov=Math.min(81,2*Math.atan(Math.tan(cam.fov*Math.PI/360)*distance/reach)*180/Math.PI)
  cam.position.y+=Math.min(lift,reach*1.5)
  cam.position.y=Math.max(cam.position.y,ground(cam.position.x,cam.position.z,a.map)+4)
  if(shot.falling){
    const incoming=new V(a.vx,a.vy,a.vz).normalize()
    aim.addScaledVector(incoming,-4.6*retreat)
  }
  cam.lookAt(aim.add(new V(0,-.45+retreat*3,0)))
  if(!pair)fitSilhouette(cam,a)
}
