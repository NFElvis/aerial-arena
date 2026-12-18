import {Vector3,type PerspectiveCamera} from 'three'
import {clamp,position,type Match,type Plane,type Slot} from './core.ts'
import {contactPoint} from './contactArt.ts'
import {fitSilhouette,placeClose,type CloseUp} from './finaleCamera.ts'
import {fragmentPosition,splitAt} from './wreckage.ts'
import type {Film} from './finishStory.ts'
import {confirmedLoss,lastContact,type FlightPath} from './aftermath.ts'
import {scarSide,type EndExposure} from './endGlow.ts'

export type EndPortrait=EndExposure&{director:boolean,site?:Vector3}

// This is the native event receipt, not an inference from a damaged model.
// Never turn a prior wound, timeout or crash into a new hit.
export function endPortrait(image:Match,film:Film,age:number,director:boolean,quiet:boolean):EndPortrait|undefined{
  if(!Number.isFinite(age)||age<0||!film.paths)return
  const id=image.winner===0?1:0
  const path=film.paths[id],loss=confirmedLoss(image,id)
  if(!loss||path.kind==='pass'||path.kind==='ground')return
  const {hit,receipt}=loss
  // A lighter blow can land across the centreline from the dominant
  // breach. Keep its flash at the new contact, but never swap the hot
  // engine. The model and its original damaged plume use this scar too.
  const motor=path.kind==='burn'?receipt.sites?.engine:undefined
  const stain=motor&&motor.x!==0?Math.sign(motor.x):
    path.kind==='glide'&&hit.side?hit.side:scarSide(path,hit)
  let site:Vector3|undefined
  if(path.kind==='breakup'&&hit.surface==='body'){
    const {p,q}=path.samples[0]
    site=contactPoint(hit,path.origin).sub(p).applyQuaternion(q.clone().invert())
  }
  return {paths:film.paths,age,quiet,stain,site,director:director&&film.cut==='detail'}
}

const ramp=(a:number,b:number,v:number)=>{
  const u=clamp((v-a)/(b-a),0,1)
  return u*u*(3-2*u)
}
function fragmentCentre(track:FlightPath,end:number){
  const centre=new Vector3(),p=new Vector3()
  for(let i=0;i<4;i++){
    fragmentPosition(p,track.origin,track.samples[0].q,i,end)
    centre.addScaledVector(p,i===0?.44:i===3?.26:.15)
  }
  return centre
}

// A single damped recoil in the director's close-up. Zero displacement at
// receipt, no added camera movement for manual shots or reduced motion.
function pressure(cam:PerspectiveCamera,time:number,side:number){
  if(time<=0||time>=.58)return
  const spring=Math.sin(time*29)*Math.exp(-time*9)*(1-ramp(.31,.58,time))
  cam.rotateX(.017*spring)
  cam.rotateY(-side*.010*spring)
  cam.rotateZ(side*.023*spring)
  cam.fov+=3.1*ramp(0,.13,time)*(1-ramp(.14,.58,time))
}

// With a steep downward view a roll can read as a still cutout on a street
// plan. Bring in the horizon continuously. The contact, manual views and
// survivor handoff keep their original camera. Terrain clearance still goes
// through the native lens routine after the revised elevation is selected.
export function placePortrait(cam:PerspectiveCamera,a:Plane,b:Plane,id:Slot,narrow:number,shot:CloseUp,x?:EndPortrait,rollAge=0){
  const track=x?.paths[id]
  if(!x?.director||x.quiet||shot.pair||!track||x.age<=0){
    placeClose(cam,a,b,narrow,shot)
    return
  }
  if(x.site&&x.site.z< -4&&track.kind==='breakup'&&shot.tilt>=.5&&shot.after>.04&&track.origin.y>=890){
    // High, square-on impressions make separated panels look like a parts
    // catalogue. Continue the native arc and keep the distant land moving
    // below the rotating silhouette. No override for an observer's orbit.
    const u=clamp((shot.after-.04)/1.55,0,1),t=u*u*(3-2*u)
    const slope=Math.tan(Math.atan(shot.tilt)*(1-t)-.235*t)
    placeClose(cam,a,b,narrow,{...shot,tilt:slope,heading:shot.heading+shot.side*t*.33})
    if(rollAge>splitAt){
      // The exposure clock decelerates independently from the existing
      // four-piece motion. Follow their visible weight instead of looking
      // back at an empty origin once the pieces have started to fall.
      const centre=fragmentCentre(track,rollAge),axis=cam.getWorldDirection(new Vector3())
      const catchUp=clamp((rollAge-splitAt)/.86,0,1)
      axis.lerp(centre.sub(cam.position).normalize(),.71*catchUp*catchUp*(3-2*catchUp))
      // The measured centre rolls through the sky as the horizon enters.
      // Protect the lower third for the falling mass; do not chase its
      // vertical motion so tightly that it appears to hover.
      const fall=clamp((shot.after-.56)/1.34,0,1)
      // A wide frame fills vertically as it pushes in. Leave space
      // for the review strip below the lowest piece, even one frame
      // before the handoff. Ease over the whole fall, not just the
      // final tip (which would make the pilot's view bob on each roll).
      const wide=clamp((cam.aspect-.97)/.435,0,1)
      const margin=.056+.029*clamp((cam.aspect-.89)/.73,0,1)-.208*wide*wide*(3-2*wide)
      // Let gravity carry the foreground through the composition instead
      // of locking the fold to a constant row as the camera pulls back.
      const early=clamp((shot.after-.265)/.61,0,1),late=clamp((shot.after-.85)/1.08,0,1)
      const lead=early*early*(3-2*early)*(1-late*late*(3-2*late))
      const rise=(.122+.079*clamp((cam.aspect-.71)/.78,0,1))*lead
      axis.y+=Math.tan(cam.fov*Math.PI/360)*(margin*fall*fall*(3-2*fall)-rise)
      cam.lookAt(axis.add(cam.position))
    }
    const zoom=1+clamp((cam.aspect-.83)/.74,0,1)*.285*(1-Math.exp(-1.6*(shot.after-.04)**2))
    cam.fov=360/Math.PI*Math.atan(Math.tan(cam.fov*Math.PI/360)/zoom)
  }else if(track.kind==='breakup'){
    placeClose(cam,a,b,narrow,shot)
    if(rollAge>splitAt){
      // The old centre is only an empty patch of smoke by the time the
      // larger pieces fall. Follow their joint motion, keeping some sky.
      const anchor=fragmentCentre(track,rollAge)
      const shift=ramp(splitAt,.77,rollAge)
      const axis=cam.getWorldDirection(new Vector3())
      axis.lerp(anchor.sub(cam.position).normalize(),.93*shift)
      axis.y+=.018*shift
      cam.lookAt(axis.add(cam.position))
    }
  }else{
    const arc=ramp(.085,1.68,shot.after)
    const high=ramp(380,930,track.origin.y)
    const tilt=shot.tilt+(-.105-shot.tilt)*arc*high
    placeClose(cam,a,b,narrow,{...shot,tilt})
    // Ease back behind the centre of the silhouette during the tear.
    // Leave room for the lost part without chasing it out of the shot.
    const trail=ramp(.04,.40,shot.after)*(1-ramp(.67,1.37,shot.after))
    if(trail>0){
      const aim=cam.getWorldDirection(new Vector3()).multiplyScalar(cam.position.distanceTo(position(a))).add(cam.position)
      aim.addScaledVector(new Vector3(a.vx,a.vy,a.vz).normalize(),-2.32*trail)
      cam.lookAt(aim)
    }
    const zoom=1+arc*.18*clamp((cam.aspect-.78)/.68,0,1)
    cam.fov=360/Math.PI*Math.atan(Math.tan(cam.fov*Math.PI/360)/zoom)
  }
  pressure(cam,x.age,shot.side)
  if(track.kind!=='breakup')fitSilhouette(cam,a)
}


// Only a frontal loss can put the held, outgoing highlight directly
// over the approach on the same cut. Meter that extra stroke like a short
// photographic exposure. No hidden shot, changed endpoint or new path.
export function crossExposure(image:Match,film:Film,age:number,director:boolean){
  if(!director||film.cut!=='detail'||!Number.isFinite(age)||age<=-.48||age>.24)return 0
  const portrait=endPortrait(image,film,0,true,false)
  if(!portrait?.site||portrait.site.z>=-4)return 0
  const hit=lastContact(image,image.winner===0?1:0)
  if(!hit||hit.kind!=='chaser')return 0
  const t=clamp((age+.48)/.26,0,1)
  return t*t*(3-2*t)
}
