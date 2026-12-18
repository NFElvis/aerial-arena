import {Euler,Quaternion,Vector3 as V} from 'three'
import {clamp,orientation,position,type Match,type Plane,type Slot} from './core.ts'
import {fleet} from './fleet.ts'
import {ground,obstacle} from './terrain.ts'

export type Fate='pass'|'breakup'|'burn'|'wing'|'spiral'|'glide'|'ground'
export type FatePair=readonly [FlightPath,FlightPath]
type Sample={p:V,q:Quaternion}
export type FlightPath={kind:Fate,side:number,origin:Plane,samples:Sample[],limit:number,sever?:number}
const Hz=90,up=new V(0,1,0)
export const wingRelease=.075
export const labelFor:Record<Fate,string>={
  pass:'脱离',breakup:'空中解体',burn:'带火下坠',wing:'机翼断裂',spiral:'失控翻滚',glide:'滑坠',ground:'坠毁'
}
export function lastContact(s:Match,id:Slot){
  if(s.p[id].crashed||s.reason==='空中相撞')return
  const hits=s.contacts.filter(m=>m.owner!==id&&['body','wing','tail'].includes(m.surface))
  return hits.find(m=>m.kind==='chaser'&&!m.splash)??hits.find(m=>!m.splash)??hits[0]
}

// Show both blows in a simultaneous knockout without giving either side
// victory. Require the contact and the fatal record to agree.
export function confirmedLoss(s:Match,id:Slot){
  if(s.reason!=='战机被击毁'||s.winner===null||s.winner===id||s.p[id].life>0)return
  if(s.winner===2&&s.p[1-id].life>0)return
  const owner=id===1?0:1,receipt=s.strikes?.[owner]
  if(!receipt?.fatal||receipt.tick!==s.tick)return
  const hit=lastContact(s,id)
  if(hit&&!!hit.splash===receipt.graze)return {receipt,hit}
}

// Interpret an already-scored result. Never use remaining life alone as
// evidence of a violent impact: a scrape can remove the final point.
export function fate(s:Match,id:Slot):Fate{
  const a=s.p[id]
  if(a.life>0)return 'pass'
  if(a.crashed)return 'ground'
  const wing=Math.max(a.port,a.starboard)
  if(s.reason==='空中相撞'){
    const c=s.collision?.tick===s.tick?s.collision:undefined
    if(!c)return s.winner===2?'breakup':'glide'
    if(c.loss[id]>=72&&c.parts.every(k=>k==='engine'||k==='hull'))return 'breakup'
    const part=c.parts[id]
    if(part==='port'||part==='starboard'){
      if(a[part]>=.8&&c.loss[id]>=12)return 'wing'
      return c.loss[id]>=15?'spiral':'glide'
    }
    return part==='tail'&&c.loss[id]>=12?'spiral':'glide'
  }
  const hit=lastContact(s,id)
  const major=hit?.kind==='chaser'&&!hit.splash
  if(wing>=.84||hit?.surface==='wing'&&wing>=.68)return 'wing'
  if(major&&(a.hitPart==='hull'||a.hull>.72))return 'breakup'
  if(a.engine>=.88||a.engine>.55&&a.hitPart==='engine')return 'burn'
  if(a.hitPart==='tail'||a.tail>=.55||wing>.58)return 'spiral'
  if(major)return 'burn'
  return 'glide'
}

export function breaks(kind:Fate){return kind==='breakup'||kind==='ground'}

// A few seconds of presentation-only motion. Keep the exact starting pose
// and velocity. Coasting, yaw drift, roll and a downward arc are deterministic.
// Stop at the first landscape obstruction; the simulation has already ended.
function path(s:Match,id:Slot):FlightPath{
  const a=s.p[id],kind=fate(s,id),q=orientation(a),p=position(a)
  const strike=s.reason==='空中相撞'&&s.collision?.tick===s.tick?s.collision.parts[id]:undefined
  const part=strike??a.hitPart
  const side=kind==='wing'&&!strike&&a.port!==a.starboard?(a.port>a.starboard?-1:1):
    part==='port'?-1:part==='starboard'?1:-Math.sign(a.rollVelocity||a.bank||id-.5)
  const result:FlightPath={kind,side,origin:a,samples:[{p,q}],limit:Infinity}
  if(breaks(kind))return result
  const clean=kind==='pass',spin=kind==='spiral',torn=kind==='wing',burn=kind==='burn'
  const loss=confirmedLoss(s,id),fired=loss&&!loss.hit.splash
  // A weakened spar gives way after the breach. Leave a glancing contact
  // and the survivor intact, even if either carries serious previous wear.
  if(fired&&kind==='glide'&&a.hull>=.68)result.sever=.19
  if(fired&&spin&&a.tail>=.78)result.sever=.265
  const dive=!!loss&&kind==='glide'
  const vx=new V(a.vx,a.vy,a.vz)
  const right=new V(Math.cos(a.yaw),0,-Math.sin(a.yaw))
  const pitchRate=spin?.46:torn?.38:burn?.27:dive?(result.sever?.55:.33):.115
  const rate=spin?4.8:torn?3.75:burn?1.37:dive?(result.sever?2.32:1.51):.48
  const yaw=spin?.34:torn?.19:burn?.11:.062
  const speed=Math.max(1,vx.length())
  const startRoll=clamp(a.rollVelocity,-2.2,2.2)
  let prev=p
  for(let i=1;i<=5*Hz;i++){
    const t=i/Hz,ease=t-(1-Math.exp(-3*t))/3
    const slide=clean?0:-side*yaw*ease
    const drop=clean?0:Math.min(1.28,pitchRate*ease)
    const roll=clean?startRoll*(1-Math.exp(-2*t))*.34:
      startRoll*(1-Math.exp(-5*t))*.2-side*rate*ease
    const drift=new Quaternion().setFromAxisAngle(up,slide)
      .multiply(new Quaternion().setFromAxisAngle(right,-drop))
    const attitude=drift.clone().multiply(q).multiply(new Quaternion().setFromAxisAngle(new V(0,0,1),roll))
    const v=vx.clone().applyQuaternion(drift)
    if(!clean){
      v.multiplyScalar(Math.exp(-(spin||torn?.29:burn?.17:.085)*t))
      v.y-=Math.min(speed*.65,9.8*t+speed*.07*ease)
    }
    const point=prev.clone().addScaledVector(v,1/Hz)
    if(point.y<ground(point.x,point.z,a.map)+4||obstacle(point.x,point.y,point.z,a.map)){
      result.limit=(i-1)/Hz
      break
    }
    result.samples.push({p:point,q:attitude})
    prev=point
  }
  if(result.sever!==undefined&&result.sever>=result.limit)delete result.sever
  return result
}
export function aftermath(last:Match):FatePair{return [path(last,0),path(last,1)]}
export function pathPose(track:FlightPath,t:number,p:V,q:Quaternion){
  const frames=track.samples,u=clamp(t*Hz,0,frames.length-1)
  const i=Math.floor(u),a=frames[i],b=frames[Math.min(i+1,frames.length-1)]
  p.copy(a.p).lerp(b.p,u-i)
  q.copy(a.q).slerp(b.q,u-i)
}
export function screenPlane(track:FlightPath,t:number):Plane{
  const a=track.origin
  if(t<=0||breaks(track.kind))return a
  const p=new V(),q=new Quaternion()
  pathPose(track,t,p,q)
  const r=new Euler().setFromQuaternion(q,'YXZ')
  return {...a,x:p.x,y:p.y,z:p.z,yaw:r.y,pitch:r.x,bank:r.z,spin:0,flash:0,
    surge:a.life>0?a.surge:0,throttle:a.life>0?a.throttle:0}
}
export function screenMatch(last:Match,paths:FatePair,t:number):Match{
  return {...last,p:[screenPlane(paths[0],t),screenPlane(paths[1],t)]}
}

// A torn panel inherits the last pose of its hinge, then separates. The
// camera, mesh and the trailing wisps all read this same anchor.
export function tornPosition(p:V,q:Quaternion,track:FlightPath,t:number){
  const {origin:a,side}=track
  const dt=Math.max(0,t-wingRelease),span=fleet[a.jet].distance
  pathPose(track,Math.min(t,wingRelease),p,q)
  p.add(new V(4.1*side,0,1.6).multiplyScalar(span).applyQuaternion(q))
  const travel=(1-Math.exp(-1.35*dt))/1.35
  p.addScaledVector(new V(a.vx,a.vy,a.vz),travel)
    .add(new V(side*22,5,7).multiplyScalar(Math.min(dt,.68)).applyQuaternion(q))
  p.y-=9*dt*dt
  q.multiply(new Quaternion().setFromEuler(new Euler(2.7*dt,.75*side*dt,side*5.7*dt)))
}

// A delayed tail loss follows the recorded airframe until release. Sample
// the current direction of travel, including the developing roll. The
// detached mass tumbles and loses forward speed faster than the nose.
export const aftPivot=new V(0,.5,5.8)
export function tailPosition(p:V,q:Quaternion,track:FlightPath,t:number){
  const at=track.sever??Infinity,h=Math.max(0,t-at),size=fleet[track.origin.jet].distance
  pathPose(track,Math.min(at,t),p,q)
  const offset=aftPivot.clone().multiplyScalar(size)
  p.add(offset.applyQuaternion(q))
  if(!h)return
  const previous=new V(),prevQ=new Quaternion()
  pathPose(track,at-1/Hz,previous,prevQ)
  previous.add(offset.copy(aftPivot).multiplyScalar(size).applyQuaternion(prevQ))
  const drag=(1-Math.exp(-1.74*h))/1.74
  p.addScaledVector(previous.sub(p),-Hz*drag)
    .addScaledVector(offset.set(track.side*8,15,19).applyQuaternion(q),drag)
  p.y-=10.5*h*h
  q.multiply(new Quaternion().setFromEuler(new Euler(-4.6*h,track.side*1.73*h,track.side*3.24*h)))
}
