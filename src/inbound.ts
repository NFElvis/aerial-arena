import type {Match,Plane,Slot} from './core.ts'
import type {Piece} from './projectiles.ts'
import {isSpecial} from './payload.ts'

// World units per game tick, wind-up length, curve and afterimage life.
export const runs={
  standard:{pace:16,wind:29,turn:.0117,hold:36,ticks:263},
  swift:   {pace:14,wind:16,turn:.014, hold:30,ticks:217},
  horizon: {pace:22,wind:52,turn:.0098,hold:24,ticks:301},
  nova:    {pace:12,wind:27,turn:.009, hold:42,ticks:315},
  twin:    {pace:15,wind:26,turn:.0113,hold:32,ticks:251},
  comet:   {pace:18,wind:43,turn:.0108,hold:39,ticks:262}
} as const
export const blend=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
export function runPace(item:Piece,age:number){
  if(!item.card||!isSpecial(item.card))return item.pace
  const spec=runs[item.card]
  return item.pace+(spec.pace-item.pace)*blend((age-5)/spec.wind)
}

// Approximate closing time. No future inputs, enemy data or hit prediction.
export function urgency(a:Plane,p:Piece,tick:number){
  const x=p.x-a.x,y=p.y-a.y,z=p.z-a.z
  const range=Math.hypot(x,y,z),age=tick-p.born
  let time=0
  if(p.card&&isSpecial(p.card)){
    const {pace,wind}=runs[p.card]
    const along=-(x*p.dx+y*p.dy+z*p.dz)/Math.max(.01,range)
    const own=(x*a.vx+y*a.vy+z*a.vz)/Math.max(.01,range)/60
    const ramp=Math.max(0,wind+5-age)
    const rate=Math.max(3,pace*Math.max(.55,along)+own)
    time=(range+Math.min(range*.8,ramp*(pace-runPace(p,age))*.46))/rate/60
  }
  return {piece:p,range,time}
}
export function inbound(s:Match,id:Slot){
  if(s.free||s.winner!==null)return
  let first:ReturnType<typeof urgency>|undefined,count=0
  for(const p of s.projectiles){
    if(p.kind!=='chaser'||p.owner===id||!p.modern||p.passed)continue
    const v=urgency(s.p[id],p,s.tick)
    if(!first||v.time<first.time)first=v
    count++
  }
  if(first)return {...first,count}
}
