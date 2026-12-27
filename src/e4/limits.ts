import type {Plane} from '../core.ts'

export const revision='E4'
export function isE4(a:Plane){
  return (a as Plane & {flightModel?:string}).flightModel===revision
}

// Rated normal load at standard stores, in g. These are design choices for
// the two fictional airframes. Dynamic pressure gates the request only.
export function rating(a:Plane){
  if(!isE4(a))return 0
  return a.jet==='falcon'?9.9:a.jet==='volt'?10:0
}

export function smooth(value:number,low:number,high:number){
  const t=Math.min(1,Math.max(0,(value-low)/(high-low)))
  return t*t*(3-2*t)
}

// A fixed normal force budget at design mass. Heavy stores eat into the
// margin. Empty pylons cannot exceed the rated command. Only ask for more
// when there is lift in reserve well below the break in the clean polar.
export function commandLimit(base:number,rated:number,available:number,mass:number,basic:number){
  const designMass=basic+750 // standard MMMMSSLB, kg of stores
  const structure=rated*Math.min(1,designMass/mass)
  const margin=smooth(available/base,1.14,1.60)
  return base+margin*(structure-base)
}
