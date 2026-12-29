import {inbound as original} from '../inbound.ts'
import type {Plane,Match,Slot} from '../core.ts'
import {isSpecial} from '../payload.ts'
import type {Piece} from '../projectiles.ts'
import {densityRatio} from '../airdata.ts'
import {nextSpeed} from './guidance.ts'
import {isE6,runs} from './weapons.ts'

// Coarse closing estimate for both the pilot and the alert. Account for
// the remaining motor delay. No future positions or pilot input are read.
function estimate(a:Plane,p:Piece,tick:number){
  const x=p.x-a.x,y=p.y-a.y,z=p.z-a.z
  const range=Math.hypot(x,y,z),d=Math.max(.01,range)
  const along=Math.max(.42,-(x*p.dx+y*p.dy+z*p.dz)/d)
  const own=(a.vx*x+a.vy*y+a.vz*z)/d/60
  const id=p.card,age=tick-p.born
  let v=p.pace,left=range,frames=0
  if(id&&isSpecial(id)){
    const r=runs[id],density=densityRatio(p.y)
    while(left>0&&frames<r.ignition+r.rise-age){
      v=nextSpeed(id,age+frames+1,v,0,density)
      const closing=Math.max(.1,v*along+own)
      frames+=Math.min(1,left/closing)
      left-=closing
    }
  }
  return {piece:p,range,time:(frames+Math.max(0,left)/Math.max(.1,v*along+own))/60}
}
export function inbound(s:Match,id:Slot){
  if(!isE6(s.p[id]))return original(s,id)
  if(s.free||s.winner!==null)return
  let first:ReturnType<typeof estimate>|undefined,count=0
  for(const p of s.projectiles){
    if(p.kind!=='chaser'||p.owner===id||p.passed)continue
    const t=estimate(s.p[id],p,s.tick)
    if(!first||t.time<first.time)first=t
    count++
  }
  if(first)return {...first,count}
}
