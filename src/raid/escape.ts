import {Vector3 as V} from 'three'
import type {Aim,Arsenal,Raid,RaidSense} from './types.ts'

// The first alert is a commitment. The player can act while the doors
// open, and the flight computer cannot walk the volley onto a new path.
export const burstFlight=131
export const burstRadius=35
const spacing=145

export function fixFence(s:Raid,r:Arsenal,lanes:number[]){
  const time=(r.charge+burstFlight)/60
  const tubes=r.spread??lanes.map(offset=>({id:r.target,offset,aim:r.aim}))
  const centers:V[]=[]
  r.spread=tubes.map(({id,offset})=>{
    const p=s.p[id],v=new V(p.vx,p.vy,p.vz)
    const origin=new V(p.x,p.y,p.z).addScaledVector(v,time)
    // Rows sit across the victim's velocity, even if the shooter is
    // crossing at right angles. Never project a wall along the chase.
    const right=new V(-p.vz,0,p.vx)
    if(right.lengthSq()<.01)right.set(Math.cos(p.yaw),0,-Math.sin(p.yaw))
    right.normalize()
    const top=right.clone().cross(v).normalize()
    // Level out the outermost tubes near sea level. Terrain in the
    // actual path can still intercept a canister.
    const tilt=Math.min(.27,Math.max(0,origin.y-5)/spacing)
    const row=right.clone().addScaledVector(top,tilt*r.side).normalize()
    const along=(lane:number)=>{
      const point=origin.clone().addScaledVector(row,lane*spacing)
      if(Math.abs(lane)<=1||point.y>=5)return point
      return point.copy(origin).addScaledVector(row,Math.sign(lane)*spacing)
        .addScaledVector(right,(lane-Math.sign(lane))*spacing)
    }
    let point=along(offset)
    // When formation tracks converge, separate their fuses at the time
    // of commitment. Do not stack several hits onto one corridor.
    for(let i=1;centers.some(c=>c.distanceToSquared(point)<(spacing-.01)**2);i++){
      const lane=offset+(i%2===1?1:-1)*Math.ceil(i/2)
      point=along(lane)
    }
    centers.push(point)
    const aim:Aim=[point.x,point.y,point.z]
    return {id,offset,aim}
  })
  r.aim=r.spread[0].aim
}

export function fenceMarks(s:Raid,id:number):NonNullable<RaidSense['bursts']>{
  const p=s.p[id],r=s.p[0].arsenal
  const marks:NonNullable<RaidSense['bursts']>=[]
  if(!id||!p?.life)return marks
  function add(target:number,[x,y,z]:Aim,radius:number,ticks:number){
    const t=ticks/60
    // Also show a teammate's charge if the current path crosses it.
    if(id!==target&&Math.hypot(x-p.x-p.vx*t,y-p.y-p.vy*t,z-p.z-p.vz*t)>radius+70)return
    marks.push({x,y,z,radius,ticks})
  }
  for(const q of s.projectiles)if(q.special==='fence'&&q.burst&&q.pop&&q.pop>s.tick)
    add(q.target,q.burst,q.radius??burstRadius,q.pop-s.tick)
  if(r?.kind==='fence'&&r.spread){
    for(let i=r.fired;i<r.spread.length;i++){
      const {id:target,aim}=r.spread[i]
      add(target,aim,burstRadius,r.charge-r.age+burstFlight)
    }
  }
  return marks
}
