import type {VisibleObservation} from './core.ts'
import {clamp,relative} from './core.ts'
import {travel} from './projectiles.ts'
import {BRAIN,HZ} from './contestRules.ts'

// A fixed look-ahead can fall behind a fast crossing, or put an instant
// pulse far in front of the other aircraft. Aim the aircraft, never the shot.
export function fastTrack(v:VisibleObservation,lag:number){
  const {self:a,other:b,target:r}=v
  const pace=travel[a.gun]*HZ
  // Only two consecutive, visible decisions can predict the next bend.
  const sample=a.track&&Math.abs(v.time-a.track.time-BRAIN/HZ)<.001?a.track:undefined
  const k=HZ/BRAIN
  const dx=b.x-a.x-a.vx*lag,dy=b.y-a.y-a.vy*lag,dz=b.z-a.z-a.vz*lag
  const ax=sample?clamp((b.vx-sample.vx)*k,-94,94):0
  const ay=sample?clamp((b.vy-sample.vy)*k,-94,94):0
  const az=sample?clamp((b.vz-sample.vz)*k,-94,94):0
  let dt=r.range/pace,x=dx,y=dy,z=dz
  for(let n=0;n<3;n++){
    const t=dt+lag,curvature=Math.min(.57,.41*t*t)
    x=dx+b.vx*t+ax*curvature
    y=dy+b.vy*t+ay*curvature
    z=dz+b.vz*t+az*curvature
    dt=Math.max(0,Math.hypot(x,y,z)-3.1)/pace
  }
  return relative(a,{x:a.x+x,y:a.y+y,z:a.z+z})
}

export function fastWeight(o:VisibleObservation){
  const {self:a,other:b,target:r}=o
  if(!a.realistic||!a.pack||r.range<180||r.range>1770||Math.abs(r.right)>.85)return 0
  const fast=clamp((b.speed-214)/27,0,1)
  const recent=a.track?clamp((a.track.until-o.time)/1.25,0,1):0
  return Math.max(fast,recent)*clamp((1770-r.range)/500,0,1)*clamp((r.range-180)/150,0,1)
}
