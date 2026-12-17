import type {Plane} from './core.ts'
import {severeWear,type Component} from './damage.ts'
import {jetIds,type Airframe} from './fleet.ts'
import {noses,ends,tails,wings,ravenForeplane} from './planform.ts'

type Point=[number,number]
type Shape={part:Component,points:Point[]}
type Wear=Pick<Plane,Component|'realistic'>

export function damageLevel(a:Wear,key:Component){
  if(!a.realistic&&(key==='engine'||key==='hull'))return a.engine
  return a[key]
}
export const conditionInk=(damage:number,ok='#f6f7ff')=>
  damage>=severeWear?'#ff745b':damage>0?'#ffc169':ok

// The five silhouettes use their actual wing and tail stations. One set of
// polygons drives the selection screen, pause inspection and live display.
function outline(jet:Airframe){
  const parts:Shape[]=[]
  const add=(part:Component,points:Point[])=>parts.push({part,points})
  const front=noses[jet],end=ends[jet],dual=jet!=='wisp'
  const center=(front+end)/2
  const span=wings[jet].at(-1)![0]
  const size=Math.max(2*span,end-front)
  const width=jet==='wisp'?1.02:jet==='orca'?2.08:1.68
  const wing=wings[jet]
  for(const side of [-1,1]){
    const wingPart=side<0?'port':'starboard'
    add(wingPart,[...wing.map(([x,z]):Point=>[side*x,z]),
      ...wing.slice().reverse().map(([x,,z]):Point=>[side*x,z])])
    add('tail',tails[jet].map(([x,z])=>[side*x,z]))
    if(jet==='raven')add('tail',ravenForeplane.map(([x,z])=>[side*x,z]))
    if(jet==='orca')add('tail',[[side*2.6,.2],[side*3.36,.5],[side*3.25,7.37],[side*2.8,7.37]])
  }
  const half:Point[]=[[0,front],[.51,front+1.5],[.81,front+(end-front)*.29],
    [width*.72,-3],[width,-1.7],[width,3.8],[width*.85,end-.92],[.55,end-.22]]
  add('hull',[...half,...half.slice(1).reverse().map(([x,y]):Point=>[-x,y])])
  const engine=(x:number,w:number)=>add('engine',[[x-w*.78,1.7],[x+w*.78,1.7],
    [x+w,3.7],[x+w*.8,end],[x-w*.8,end],[x-w,3.7]])
  if(dual){engine(-width*.51,width*.46);engine(width*.51,width*.46)}
  else engine(0,.91)
  const canopy:Point[]=[[0,front+2.26],[.45,front+3.66],[.38,front+5.03],[0,front+5.62],
    [-.38,front+5.03],[-.45,front+3.66]]
  return {parts,canopy,center,size}
}
const planes=new Map(jetIds.map(id=>[id,outline(id)]))
export const diagram=(id:Airframe)=>planes.get(id)!
export function diagramSvg(id:Airframe,a?:Wear){
  const {parts,canopy,center,size}=diagram(id)
  const path=(pts:Point[])=>'M'+pts.map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join('L')+'Z'
  const radius=size*.56
  return '<svg class="planView" aria-hidden="true" viewBox="'+[-radius,center-radius,2*radius,2*radius].join(' ')+'">'+
    parts.map(({part,points})=>{
      const loss=a?damageLevel(a,part):0
      const ink=conditionInk(loss,'currentColor')
      return '<path fill="'+ink+'" fill-opacity="'+(loss?.92:.43)+'" stroke="'+ink+'" d="'+path(points)+'"/>'
    }).join('')+'<path class="canopy" d="'+path(canopy)+'"/></svg>'
}
