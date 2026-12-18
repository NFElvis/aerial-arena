import {Vector3,type PerspectiveCamera} from 'three'
import {clamp,type Match,type Plane,type Slot} from './core.ts'
import {contactPoint} from './contactArt.ts'
import {finishingHit} from './hitFeedback.ts'
import {placeClose,type CloseUp} from './finaleCamera.ts'
import {fragmentPosition,splitAt} from './wreckage.ts'
import type {Film} from './finishStory.ts'
import {lastContact} from './aftermath.ts'
import {scarSide,type EndExposure} from './endGlow.ts'

export type EndPortrait=EndExposure&{director:boolean,site?:Vector3}

// This is the native event receipt, not an inference from a damaged model.
// Never turn a prior wound, timeout, glancing score or crash into a new hit.
export function endPortrait(image:Match,film:Film,age:number,director:boolean,quiet:boolean):EndPortrait|undefined{
  if(!Number.isFinite(age)||age<0||!film.paths)return
  const receipt=finishingHit(image)
  if(!receipt||receipt.graze)return
  const id=image.winner===0?1:0
  const path=film.paths[id],hit=lastContact(image,id)
  if(!hit||hit.splash||path.kind==='pass'||path.kind==='ground'||path.kind==='glide')return
  // A lighter blow can land across the centreline from the dominant
  // breach. Keep its flash at the new contact, but never swap the hot
  // engine. The model and its original damaged plume use this scar too.
  const motor=path.kind==='burn'?receipt.sites?.engine:undefined
  const stain=motor&&motor.x!==0?Math.sign(motor.x):scarSide(path,hit)
  let site:Vector3|undefined
  if(path.kind==='breakup'&&hit.surface==='body'){
    const {p,q}=path.samples[0]
    site=contactPoint(hit,path.origin).sub(p).applyQuaternion(q.clone().invert())
  }
  return {paths:film.paths,age,quiet,stain,site,director:director&&film.cut==='detail'}
}

// With a steep downward view a roll can read as a still cutout on a street
// plan. Bring in the horizon continuously. The contact, manual views and
// survivor handoff keep their original camera. Terrain clearance still goes
// through the native lens routine after the revised elevation is selected.
export function placePortrait(cam:PerspectiveCamera,a:Plane,b:Plane,id:Slot,narrow:number,shot:CloseUp,x?:EndPortrait,rollAge=0){
  const track=x?.paths[id]
  if(x?.director&&!x.quiet&&x.site&&x.site.z< -4&&track?.kind==='breakup'
      &&!shot.pair&&shot.tilt>=.5&&shot.after>.04&&track.origin.y>=890){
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
      const centre=new Vector3(),p=new Vector3(),axis=cam.getWorldDirection(new Vector3())
      for(let i=0;i<4;i++){
        fragmentPosition(p,track.origin,track.samples[0].q,i,rollAge)
        centre.addScaledVector(p,i===0?.44:i===3?.26:.15)
      }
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
    return
  }
  if(!x?.director||x.quiet||shot.pair||shot.after<=.045||shot.tilt<.55||
     !track||track.kind!=='spiral'||track.origin.y<720){
    placeClose(cam,a,b,narrow,shot)
    return
  }
  const u=clamp((shot.after-.045)/1.39,0,1),t=u*u*(3-2*u)
  const slope=Math.tan(Math.atan(shot.tilt)*(1-t)-.235*t)
  placeClose(cam,a,b,narrow,{...shot,tilt:slope})
  const scale=1+.29*t*clamp((cam.aspect-.74)/.75,0,1)
  cam.fov=360/Math.PI*Math.atan(Math.tan(cam.fov*Math.PI/360)/scale)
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
