import {missiles} from './catalog.ts'
import type {Match,Slot} from './core.ts'

// Presentation only. Reconstruct from the displayed frame so changing the
// viewing seat or seeking backwards cannot carry a warning into another clip.
export type WarningStage='clear'|'building'|'locked'|'incoming'
export function warning(s:Match,id:Slot):{stage:WarningStage,amount:number}{
  const other=s.p[1-id]
  if(s.free||s.winner!==null)return {stage:'clear',amount:0}
  if(other.flight&&!other.diverted){
    const near=other.nearest<0?0:1-Math.min(1,other.nearest/1400)
    return {stage:'incoming',amount:near}
  }
  const progress=other.lock/missiles[other.missile].lock
  if(progress>=1)return {stage:'locked',amount:1}
  // Ignore a few isolated frames. A passing glance should stay quiet.
  if(progress>=.2)return {stage:'building',amount:progress}
  return {stage:'clear',amount:0}
}
