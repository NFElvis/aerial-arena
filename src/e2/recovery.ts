import type {Plane} from '../core.ts'
import {ground,skyline,aboveSkyline,crossing,obstructionAhead} from '../terrain.ts'
import {usesE5Flight} from '../e5/revision.ts'
import {isE4,smooth} from '../e4/limits.ts'
import {roof} from '../regions.ts'
import {g,pressure,loading,maxLift,loadEnvelope,designFor,rating} from './model.ts'

const clip=(v:number,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v))

// Project the current ground track, including its curvature. A straight
// ray can both miss a ridge on the inside of a turn and unnecessarily
// seize the controls when the path already bends away from it.
function prediction(a:Plane,roll:number){
  const v=Math.hypot(a.vx,a.vz)
  if(v<45)return -1
  const look=clip(1.82+v*.014,2.8,6.4)
  const cells=skyline(a.map),urban=a.map==='city'
  const delay=.26+Math.abs(a.bank)/Math.max(1.6,roll)
  const {limit}=loadEnvelope(a)
  const attainable=Math.min(limit,maxLift(a)*pressure(a.y,a.speed)/loading(a)/g)
  const accel=g*Math.max(1,attainable-1)
  const turn=clip(-g*a.normalG*Math.sin(a.bank)/v,-.65,.65)
  // With extra lift available the turn can cross a ridge between two
  // old probe positions. Tighten spacing, keeping the same lookahead
  // and the same authority. Leave the original sampling intact at zero.
  const base=designFor(a).positive,extra=rating(a)-base
  const resolution=extra>0?smooth((limit-base)/extra,0,1):0
  const step=clip((urban?32:69)/v,.12,.42)/(1+resolution)
  let force=0
  for(let t=step;t<=look;t+=step){
    const target=a.y+a.vy*t-29
    const along=Math.abs(turn)<.0001?t:Math.sin(turn*t)/turn
    const across=Math.abs(turn)<.0001?0:(1-Math.cos(turn*t))/turn
    const x=a.x+a.vx*along-a.vz*across,z=a.z+a.vz*along+a.vx*across
    if(aboveSkyline(cells,x,target,z))continue
    const floor=Math.max(ground(x,z,a.map),urban?roof(x,z,5):0)
    const shortfall=floor-target
    if(shortfall<=0)continue
    // Estimate how much vertical acceleration is needed AFTER roll-out
    // and pitch response. A late warning may still be unrecoverable.
    const available=Math.max(.24,t-delay)
    force=Math.max(force,2*shortfall/(available*available*accel))
    if(force>1)break
  }
  return force<.075?-1:clip(1.18*force)
}

// Releasing a dive no longer pitches back up. On neutral assist, a
// predicted deck strike needs altitude above the deck, not above sea level.
// Query the actual solid volume so a clear underpass stays open.
function deckClearance(a:Plane,roll:number){
  if(a.map!=='coast'||a.mouseAim||(!isE4(a)&&!usesE5Flight(a)))return -1
  const hit=obstructionAhead(a)
  if(hit?.name!=='跨海桥')return -1
  const delay=.26+Math.abs(a.bank)/Math.max(1.6,roll)
  const time=Math.max(.24,hit.seconds-delay)
  const rise=crossing.deck+18-(a.y+a.vy*hit.seconds)
  const accel=g*Math.max(1,loadEnvelope(a).limit-1)
  return clip(2*rise/(time*time*accel))
}

// Called only inside the existing low-altitude assist path. No position correction,
// immunity or added energy. The same limited surfaces must still fly it.
export function recovery(a:Plane,roll:number,right:number,up:number,near:number){
  const deck=!right&&!up?deckClearance(a,roll):-1
  const escape=Math.max(prediction(a,roll),deck)
  const straighten=.7*clip((escape-.28)/.72)
  const protect=Math.max(escape,near)
  const active=protect>up+.025&&protect>-.2||straighten>0&&Math.abs(right)>.02
  return {right:right*(1-straighten),up:Math.max(up,protect),active}
}
