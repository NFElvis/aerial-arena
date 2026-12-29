import {isE6} from './e6/revision.ts'
import {angle,clone,orientation,type Match} from './core.ts'
import {mountRest,type Mount} from './ride.ts'
import {Euler,Vector3} from 'three'
import {exportPose} from './rigidBody.ts'

import {contactPoint} from './contactArt.ts'
import {socket} from './stage.ts'
import {muzzle} from './gunMount.ts'
import {interpolateBeam} from './beam.ts'
import {engineOf} from './missileExhaust.ts'

const mountKeys=Object.keys(mountRest) as (keyof Mount)[]

// Display-only sample. A recorded contact is the end of a stroke in
// the film. Keep the previous frame's condition until the exact endpoint.
// No change to the authoritative snapshots or the ordinary flight step.
export function replayBetween(prev:Match|undefined,now:Match,f:number){
  if(!prev||prev.tick+1!==now.tick||f>=1||f<0)return now
  if(f===0)return prev
  if(!now.contacts.length&&now.collision?.tick!==now.tick&&now.winner===null)return interpolate(prev,now,f,true)
  const image=interpolate(prev,{...now,winner:null},f,true)
  if(prev.court)image.court=prev.court
  image.contacts=[]
  image.strikes=prev.strikes
  if(prev.collision)image.collision=prev.collision
  else delete image.collision
  image.reason=''
  for(const id of [0,1] as const){
    const a=prev.p[id],b=image.p[id]
    for(const k of ['life','hitAge','touchAge','impact','scoreAge','hull','wing','engine','port','starboard','tail'] as const)
      b[k]=a[k]
    b.crashed=a.crashed
    b.hitPart=a.hitPart
    b.scoreKind=a.scoreKind
    b.feedback=a.feedback
    b.splashAge=a.splashAge
    b.waveHits=a.waveHits
    b.salvoHits=a.salvoHits
    b.resultHits=a.resultHits
    b.resultCard=a.resultCard
    b.resultTick=a.resultTick
    b.flight=a.flight
  }
  for(const mark of now.contacts){
    const prior=prev.projectiles.find(p=>p.id===mark.id)
    if(!prior||image.projectiles.some(p=>p.id===mark.id))continue
    const endpoint=contactPoint(mark,now.p[1-mark.owner])
    image.projectiles.push({...prior,
      x:mark.fromX+(endpoint.x-mark.fromX)*f,
      y:mark.fromY+(endpoint.y-mark.fromY)*f,
      z:mark.fromZ+(endpoint.z-mark.fromZ)*f})
  }
  return image
}

// Only interpolate the graphics. Hits, decisions, timers and replay branching
// always read one whole simulation frame and are independent of refresh rate.
export function interpolate(prev:Match|undefined,now:Match,f:number,replay=false):Match{
  if(!prev||prev.tick+1!==now.tick||now.winner!==null||f>=1||f<0)return now
  const s=clone(now)
  if(prev.court)s.court=prev.court
  // A subframe before release cannot show a spent rack or warn of a
  // future round. The flight itself still interpolates continuously.
  const priorArms=replay&&isE6(now.p[0])
  if(priorArms)s.projectiles=s.projectiles.filter(p=>p.born!==now.tick)
  for(const i of [0,1] as const){
    const a=prev.p[i],b=s.p[i]
    if(priorArms){
      const keys=['stock','missile','lock','rockets','recycle','flight','nearest','diverted',
        'departure','departureLane','resultHits','resultCard','resultTick','feedback','waveHits',
        'salvoHits','podCd','podFlash','podBurst','podLinked','spareAmmo','spareReload','ammo',
        'cd','flash','heat','overheat','reload','shots','hits','podShots','rocketHits'] as const
      const prior=a as unknown as Record<string,unknown>,next=b as unknown as Record<string,unknown>
      for(const key of keys)next[key]=prior[key]
    }
    if(Math.abs(a.y-b.y)>60||a.manual!==b.manual){
      if(replay)interpolateBeam(a,now.p[i],b,f,true)
      continue
    }
    for(const k of ['x','y','z','speed','speedRate','stall','sustained','zoom','surge','pitch','lookY','turn','lift','load',...mountKeys,'rollInput','rudder','vx','vy','vz'] as const)
      b[k]=a[k]+(b[k]-a[k])*f
    for(const k of ['yaw','bank','spin','lookX','horizon'] as const)b[k]=a[k]+angle(b[k]-a[k])*f
    if(b.realistic)for(const k of ['alpha','beta','normalG','flapPosition','axialRoll','surfaceRoll','surfacePitch','surfaceYaw',
      'rollVelocity','pitchVelocity','yawVelocity'] as const)b[k]=a[k]+(b[k]-a[k])*f
    // Do not interpolate an Euler pole crossing through a backwards pose.
    const current=now.p[i]
    if(b.realistic||Math.abs(angle(current.yaw-a.yaw))>Math.PI/2||a.spin&&!current.spin&&current.bodyTicks){
      const pose=orientation(a).slerp(orientation(current),f)
      if(b.realistic)exportPose(pose,b)
      else{
        const e=new Euler().setFromQuaternion(pose,'YXZ')
        b.yaw=e.y;b.bank=e.z;b.pitch=e.x
      }
      b.spin=0
      const sky=orientation(a,a.horizon).slerp(orientation(current,current.horizon),f)
      const up=new Vector3(0,1,0).applyQuaternion(sky).applyQuaternion(orientation(b,0).invert())
      b.horizon=Math.atan2(-up.x,up.y)
    }
    interpolateBeam(a,current,b,f,replay)
  }
  for(const item of s.projectiles){
    const prior=prev.projectiles.find(p=>p.id===item.id)
    if(prior){
      if(replay&&engineOf(prior)!==undefined)Object.assign(item,{engineOn:engineOf(prior)})
      for(const k of ['x','y','z'] as const)item[k]=prior[k]+(item[k]-prior[k])*f
    }else{
      const a=s.p[item.owner]
      const origin=item.kind==='bolt'?muzzle(a,item.lane,item.gun):socket(a,item.lane)
      item.x=origin.x;item.y=origin.y;item.z=origin.z
    }
  }
  return s
}
