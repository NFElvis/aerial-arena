// Fire discipline for the two experienced pilots. Input is exactly the
// visible snapshot delivered to a custom pilot at the same decision tick.
import type {Action,VisibleObservation} from './core.ts'
import {relative,HZ} from './core.ts'
import {guns,CHARGE_TICKS,missiles,rangeStatus} from './catalog.ts'
import {activeCount,hasPod,isSpecial,grazePoints,pointsByCard,type Special} from './payload.ts'
import {travel} from './projectiles.ts'
import {fastTrack,fastWeight} from './fastTrack.ts'

type Level='hunter'|'ace'
type Commands=Pick<Action,'select'|'pod'|'fire'|'missile'|'reload'>

function choose(o:VisibleObservation,angle:number,closing:number){
  const {self:a,other:b,target:{range:d}}=o
  if(!a.stock||!a.rockets||a.flight||a.salvo||a.lock||a.followUp)return
  const usable=(id:Special)=>activeCount(a.stock!,id)>0&&rangeStatus(id,d)===0&&
    !(id==='horizon'&&(a.warming||a.longRest))
  // Honour the initial choice while it is actually usable. Do not get
  // stranded on a long-range card after the first merge.
  if(a.departure===undefined&&a.initialType&&isSpecial(a.initialType)){
    const first=a.initialType
    // Keep a short-range opening while closing into range. Still switch
    // if the selected card cannot be used on this leg.
    if(usable(first)||first!=='horizon'&&closing>160&&d>missiles[first].range&&
      d-missiles[first].range<closing*.65)return first
  }
  if(usable('nova')&&b.life<=grazePoints)return 'nova'
  if(usable('horizon')&&d-Math.max(0,closing)*missiles.horizon.lock/HZ>1600&&
    (a.departure!==undefined||a.initialType==='horizon'||!activeCount(a.stock,'standard')))return 'horizon'
  if(d<1150&&angle<.25&&usable('twin'))return 'twin'
  if((d<1150||angle>.29)&&usable('swift'))return 'swift'
  if(d>1130&&usable('comet'))return 'comet'
  if(d>850&&usable('twin'))return 'twin'
  if(usable('nova')&&(d<1550||b.life<=pointsByCard.nova))return 'nova'
  if(isSpecial(a.missile)&&usable(a.missile))return a.missile
  return (['standard','swift','nova','twin','comet','horizon'] as const).find(usable)
}

export function combatPilot(o:VisibleObservation,skill:Level):Commands{
  const {self:a,other:b,target:r}=o
  const d=r.range,axis=Math.cos(a.pitch)
  const error=Math.hypot(r.right*axis,r.up)
  const closing=((a.vx-b.vx)*(b.x-a.x)+(a.vy-b.vy)*(b.y-a.y)+(a.vz-b.vz)*(b.z-a.z))/Math.max(d,1)
  const next=choose(o,error,closing)
  const card=next??a.missile
  const select=next===a.missile?undefined:next
  const allowed=card==='swift'?.39:card==='nova'?.32:card==='comet'?.18:card==='twin'?.26:.24
  const missile=!!a.rockets&&error<allowed&&d>135&&rangeStatus(card,d)===0
  const g=guns[a.gun],pod=hasPod(a.pack)&&d<guns.pod.range&&error<.14
  const reload=d>g.range+520&&a.ammo<g.clip*.35&&a.gun!=='laser'&&!pod
  if(d>Math.max(g.range,pod?guns.pod.range:0)+15||error>.42)
    return {select,missile,pod,fire:false,reload}

  // Check both the current nose and a short projection of the visible
  // track. This is a trigger decision, never a change to shot direction.
  const dt=d/(travel[a.gun]*HZ)
  const predicted=fastWeight(o)?fastTrack(o,0):relative(a,{x:b.x+b.vx*dt,y:b.y+b.vy*dt,z:b.z+b.vz*dt})
  const lead=Math.hypot(predicted.right*axis,predicted.up)
  const near=Math.min(.06,7/Math.max(1,d))
  const tight=skill==='ace'?.82:1
  const hot=a.heat>=78
  let fire=false
  switch(a.gun){
    case 'heavy':
      fire=(a.charge>=CHARGE_TICKS||b.life<=guns.heavy.base||lead<.014&&d<500)&&lead<.055*tight+near
      break
    case 'laser':
      fire=lead<(hot?.024:.076*tight)+near
      break
    case 'stream':
      fire=lead<(hot?.042:.134*tight)+near
      break
    default:
      fire=Math.min(error,lead)<.11*tight+near
  }
  const auxiliary=pod&&!a.spareReload&&(a.reload||a.overheat||a.gun!=='heavy'&&error<.065)
  return {select,missile,pod,fire:!!auxiliary||fire&&!a.overheat&&!a.reload,reload}
}
