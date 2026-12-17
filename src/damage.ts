import type {Plane} from './core.ts'

// Arcade component pools. A point also costs one point of overall condition,
// including overflow to a section that has already failed. There is no
// global "low health" multiplier, and no second deduction for component loss.
export const components=['port','starboard','tail','engine','hull'] as const
export type Component=typeof components[number]
export const durability={port:44,starboard:44,tail:50,engine:58,hull:74}
export const partName={port:'左翼',starboard:'右翼',tail:'尾翼',engine:'动力舱',hull:'机身'}
export const damageNotice=.22, severeWear=.6
// Retained dry thrust at the same altitude and throttle, before drag.
// The engine damage pool and the boost reservoir are separate readouts.
export const thrustFraction=(damage:number)=>1-.6*damage-.1*damage**3
export const availableThrust=(a:Pick<Plane,'engine'>)=>Math.round(thrustFraction(a.engine)*100)
const consequence={
  port:['向左偏滚','左副翼失效'],starboard:['向右偏滚','右副翼失效'],
  tail:['俯仰偏航变慢','俯仰偏航受限'],hull:['阻力增大','过载受限']
}
type Wear=Pick<Plane,Component>
export function remaining(a:Wear,part:Component){
  return Math.round((1-a[part])*100)
}
export function worstPart(a:Wear):Component{
  return components.reduce((old,id)=>a[id]>a[old]?id:old)
}
export function damageEffect(a:Wear,part:Component){
  if(part==='engine')return (a.engine>=1?'应急推力 ':'可用推力 ')+availableThrust(a)+'%'
  const wing=part==='port'||part==='starboard'
  const other=part==='port'?a.starboard:a.port
  return wing&&a[part]<=other&&a[part]<1?'滚转变慢':consequence[part][a[part]>=1?1:0]
}
export function statusLine(a:Wear,part:Component){
  const name=part==='engine'?'动力舱耐久':partName[part]
  return name+' '+remaining(a,part)+'% · '+damageEffect(a,part)
}
// The silhouette always shows every section. Use scarce space for the
// latest change and the most serious remaining faults, never healthy rows.
export function damageFocus(a:Wear&Pick<Plane,'hitPart'|'hitAge'>){
  const recent=a.hitAge<1.6?a.hitPart:null
  return components.filter(id=>a[id]>0).sort((i,j)=>
    i===recent?-1:j===recent?1:a[j]-a[i])
}
export function applyWear(a:Plane,points:Partial<Record<Component,number>>){
  let total=0,largest=0
  for(const part of components){
    const n=points[part]??0
    if(n<=0)continue
    total+=n
    const next=Math.min(1,a[part]+n/durability[part])
    // A newly broken part takes precedence over a larger cosmetic hit.
    const rank=n+(next>=1-1e-9&&a[part]<1?100:0)
    if(rank>largest){largest=rank;a.hitPart=part}
    a[part]=next>=1-1e-9?1:next
  }
  a.life=Math.max(0,a.life-total)
  a.wing=(a.port+a.starboard)*.5
  if(a.engine===1){a.surge=0;a.boosting=false}
}

export const wingBias=(a:Wear)=>a.starboard-a.port
