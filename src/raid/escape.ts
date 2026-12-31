import {since} from './rules.ts'
import {Vector3 as V} from 'three'
import type {Aim,Arsenal,Raid,RaidSense} from './types.ts'

// The first alert is a commitment. The player can act while the doors
// open, and the flight computer cannot walk the volley onto a new path.
export const burstFlight=131
export const burstRadius=35
const spacing=145

export function fixFence(s:Raid,r:Arsenal,lanes:number[]){
  const aggressive=since(s.config.rules,8)
  if(aggressive){
    const elite=s.config.boss==='elite'
    // Give the slowest assigned contact time to build lateral acceleration.
    // Use one fuse for the entire pattern even when planes cross.
    const speed=Math.min(s.p[r.target].speed,...(r.spread??[]).map(p=>s.p[p.id].speed))
    r.fuse=Math.min(190,Math.max(elite?126:136,Math.round(187-(speed-110)*.91)))-r.charge
    r.radius=elite?44:41
  }
  const separation=aggressive?108:spacing
  const time=(r.charge+(r.fuse??burstFlight))/60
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
      if(aggressive){
        // Block one horizontal escape with a staggered fan. Near the sea
        // leave the climb clear. Never update these points after warning.
        const side=Math.abs(p.bank)>.51?-Math.sign(p.bank):r.side
        const high=origin.y>265
        // A climbing target or a shooter below the track can be cut off
        // vertically. A low target always has room to pull up.
        const climb=high&&(p.vy>17||s.p[0].y<p.y-75||Math.abs(p.bank)<.48&&side>0)
        const slot=lane===0?[0,0]:lane===-1?[1,0]:lane===1?[2,0]:
          lane===-2?[.58,high?.89:-.89]:lane===2?[high?.58:1.72,-.89]:[Math.abs(lane),Math.sign(lane)*.3]
        return origin.clone().addScaledVector(right,slot[climb?1:0]*side*separation).addScaledVector(top,slot[climb?0:1]*separation)
      }
      const point=origin.clone().addScaledVector(row,lane*spacing)
      if(Math.abs(lane)<=1||point.y>=5)return point
      return point.copy(origin).addScaledVector(row,Math.sign(lane)*spacing)
        .addScaledVector(right,(lane-Math.sign(lane))*spacing)
    }
    let point=along(offset)
    // When formation tracks converge, separate their fuses at the time
    // of commitment. Do not stack several hits onto one corridor.
    for(let i=1;centers.some(c=>c.distanceToSquared(point)<(separation-.01)**2);i++){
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
      add(target,aim,r.radius??burstRadius,r.charge-r.age+(r.fuse??burstFlight))
    }
  }
  return marks
}
