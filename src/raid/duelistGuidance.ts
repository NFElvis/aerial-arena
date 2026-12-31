import type {Vector3} from 'three'
import type {RaidRound} from './types.ts'

// Bias only the missile's steering request, never its position or current
// heading. The generic integrator still spends fin authority and kinetic
// energy, checks decoys and tests every hull and terrain segment.
export function forkAim(q:RaidRound,aim:Vector3,from:Vector3,age:number,grip:number){
  if(q.overShoulder)return
  const distance=aim.distanceTo(from)
  const width=Math.min(165,.21*distance)
  const converge=Math.max(0,Math.min(1,(distance-350)/480,(57-age)/33))
  const offset=(q.beat===2?1:-1)*width*converge*grip
  const horiz=Math.max(.25,Math.hypot(q.dx,q.dz))
  aim.x+=offset*(-q.dz)/horiz
  aim.z+=offset*q.dx/horiz
  aim.y+=offset*.18
}

// Game units are metres per tick. The engine spends the first part of
// its impulse on turning while the projectile is still slow. There is no
// instant reversal and decoy loss applies throughout the powered arc.
export function shoulderTurn(age:number,speed:number,grip:number,active:number,normal:number){
  // The divert impulse is spent as the main motor lights. At full speed
  // little authority remains to follow a pursuer's hard break.
  const fins=normal*.17
  if(age>=73)return fins
  const blend=Math.min(1,(73-age)/13)
  const pulse=Math.min(.078,61*9.80665/(3600*Math.max(.5,speed)))*grip*active
  return fins+(pulse-fins)*blend
}
export const shoulderMotorDelay=58

// The attitude jets run out soon after ignition. Speed then trades
// against available lateral acceleration and the fins take over alone.
export function tideAuthority(age:number,hard:boolean){
  const t=Math.max(0,Math.min(1,(age-20)/32))
  const late=hard?.33:.235
  return .65+(late-.65)*t*t*(3-2*t)
}

// At slow launch speed a short tail-chase lead keeps unwinding a good
// initial solution. Aim through the expected motor run, using current
// velocity only. Sustained changes of course outrun this estimate.
export function tideLook(aim:Vector3,from:Vector3,b:{vx:number,vy:number,vz:number},age:number,grip:number){
  const spool=.23*Math.max(0,1-age/43)**2
  let time=aim.distanceTo(from)/950
  for(let i=0;i<3;i++){
    time=spool+Math.hypot(aim.x-from.x+b.vx*time,aim.y-from.y+b.vy*time,aim.z-from.z+b.vz*time)/950
  }
  return Math.min(3.7,time)*grip
}
