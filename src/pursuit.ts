import {hasBeam} from './e6/telemetry.ts'
import {HZ,type Match,type Slot} from './core.ts'
import {guns,missiles} from './catalog.ts'

// Measured from a recorded, visible pair. The firing aircraft must be looking
// down the other aircraft's wake. A close head-on pass does not qualify.
export function behindTarget(s:Match):Slot|undefined{
  if(!s.p[0].realistic||s.free||s.sight?.tick!==s.tick)return
  const [a,b]=s.p
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.hypot(dx,dy,dz)
  if(d<55||d>1450)return
  for(const i of [0,1] as const){
    const p=s.p[i],q=s.p[1-i],toward=i?-d:d
    const along=(dx*q.vx+dy*q.vy+dz*q.vz)/toward
    if(along<.58*q.speed)continue
    const forward=dy*Math.sin(p.pitch)-Math.cos(p.pitch)*(dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))
    if(forward/toward>.94)return i
  }
}

export type Pursuit={seat:Slot,tick:number,launch:number,at:number,reversed:boolean,weapon:string,range:number}

// A replay may be cropped at takeover. Attribute only a successful shot
// launched in this part of the film, after a sustained positional advantage.
// A turn of the tables needs a previous, opposite hold in the same encounter.
export function pursuitMoment(frames:Match[],from:number):Pursuit|undefined{
  const last=frames.at(-1)
  if(!last||last.free||!last.p[0].realistic)return
  type Release=Omit<Pursuit,'tick'>
  const releases=new Map<number,Release>()
  let following:Slot|undefined,held=0,view=-1
  const tail=[-Infinity,-Infinity]
  let first:Pursuit|undefined
  for(let t=from;t<frames.length;t++){
    const s=frames[t]
    if(!s||s.tick!==t){
      releases.clear()
      following=undefined
      tail.fill(-Infinity)
      continue
    }
    const seat=behindTarget(s)
    if(s.sight?.tick===t)view=t
    if(t-view>HZ)tail.fill(-Infinity)
    if(seat!==following){held=t;following=seat}
    if(seat!==undefined&&t-held>=HZ*.5){
      tail[seat]=t
      const reversed=t-tail[1-seat]<=10*HZ
      if(hasBeam(s.p[seat])&&t>from){
        const contact=s.contacts.find(c=>c.owner===seat&&c.gun==='laser'&&c.part&&c.power)
        if(contact){
          const [a,b]=s.p
          const range=Math.round(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z))
          const at=Math.max(from,reversed?tail[1-seat]-HZ:held-2*HZ,t-12*HZ)
          releases.set(contact.id,{at,launch:t,seat,reversed,weapon:guns.laser.name,range})
        }
      }
      for(const p of s.projectiles){
        if(p.born!==t||p.owner!==seat||!p.gun&&!p.card)continue
        const [a,b]=s.p
        const range=Math.round(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z))
        const at=Math.max(from,reversed?tail[1-seat]-HZ:held-2*HZ)
        const weapon=p.gun?guns[p.gun].name:missiles[p.card!].name
        releases.set(p.id,{at:Math.max(at,t-12*HZ),launch:t,seat,reversed,weapon,range})
      }
    }
    for(const c of s.contacts){
      if(!c.part||!c.power)continue
      const p=releases.get(c.id),hit=s.strikes?.[c.owner]
      if(!p||p.seat!==c.owner||hit?.tick!==t||hit.loss<=0)continue
      if(p.reversed)return {...p,tick:t}
      first??={...p,tick:t}
    }
  }
  return first
}
