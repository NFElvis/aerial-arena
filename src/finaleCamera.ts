import {PerspectiveCamera,Vector3 as V} from 'three'
import {ahead,clamp,orientation,position,type Match,type Plane,type Slot} from './core.ts'
import {fleet} from './fleet.ts'
import {ground,obstacle} from './terrain.ts'
import {roof} from './regions.ts'
import {lastContact} from './aftermath.ts'
import {compose,onClearLine,openBoom,smooth,vertical,visibleFuselage} from './finaleLens.ts'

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
export function framing(last:Match,subject:Slot,anchors:readonly Plane[]=[]){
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
      // Pick a rail that is clear over the recorded approaches too. A
      // silhouette at the marked moment is not enough to justify a cut.
      for(const frame of anchors){
        if(score<=best)break
        eye.set(frame.x,frame.y,frame.z).addScaledVector(arm,span)
        if(frame.y<3000){
          score-=Math.min(2.4,lensLift(frame,eye)*.038)
          if(!onClearLine(visibleFuselage(frame),eye))score-=.19
        }
      }
      if(score>best){best=score;heading=az;side=sign;tilt=slope}
    }
  }
  return {at,side,heading,tilt,pair}
}

export type CloseUp=ReturnType<typeof framing>&{pan:number,after:number,falling?:boolean}

export function placeClose(cam:PerspectiveCamera,a:Plane,b:Plane,narrow:number,shot:CloseUp,calm=false){
  const {heading,side,pan,tilt,pair}=shot
  const after=Math.max(0,shot.after)
  // A physical dolly, not a spin around the model. Keep the end impact in
  // the same composition and open space gradually for the wreck or glide.
  const retreat=smooth(after/1.68),track=smooth((pan+.45)/2.55)
  const angle=heading+side*(calm?0:.24)*(track-.09)
  const centre=position(a),secondary=pair?position(b):undefined
  const separation=secondary?secondary.clone().sub(centre):new V()
  const span=pair?Math.max(fleet[a.jet].distance,fleet[b.jet].distance):fleet[a.jet].distance
  if(pair)centre.addScaledVector(separation,.5*(shot.falling?Math.exp(-after*after*2):1))
  const aim=centre.clone()
  if(!pair){
    const velocity=new V(a.vx,a.vy,a.vz).normalize()
    aim.addScaledVector(new V(...shot.at).clampLength(0,6),.36*Math.exp(-pan*pan*1.9))
    aim.addScaledVector(velocity,shot.falling?-3.5*retreat:1.85*retreat)
    aim.addScaledVector(vertical,.65+retreat*2.6)
  }
  const crop=Math.min(1.62,Math.sqrt(narrow))
  const pairReach=separation.length()*(.64+.31*Math.min(1.7,narrow-1))
  const radius=(8.3+retreat*(shot.falling?2.4:5))*span
  const distance=((48+Math.min(pan,0)**2*2.3)*span+retreat*(shot.falling?19:34))*crop+pairReach
  const arm=new V(Math.sin(angle),tilt+(calm?0:.08*track),Math.cos(angle)).normalize()
  cam.position.copy(centre).addScaledVector(arm,distance)
  openBoom(a,cam.position)
  if(pair&&separation.length()<88){
    const correction=lensLift(visibleFuselage(b),cam.position)
    cam.position.y+=Math.min(correction,28)
  }
  compose(cam,aim,position(a),radius,28+retreat*3,secondary,8.8*span)
}
