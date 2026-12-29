import {isE8,runs} from './e8/weapons.ts'
import {missiles,type Missile} from './catalog.ts'
import {inbound} from './e6/inbound.ts'
import {isE6,missiles as trialMissiles} from './e6/weapons.ts'
import type {Match,Slot} from './core.ts'

// Allow time to read the cue. A shorter afterimage needs a later signal.
// The bar, sight and cockpit audio all use the same clock and current card.
export function warningBand(seconds:number,id?:Missile,plane?:object,ageTicks=Infinity){
  const signal=id==='horizon'?.64:id==='twin'?.68:id==='swift'?.74:.82
  // Give a human time to roll in before the AI's defensive turn.
  // The later flare signal stays tied to the existing release window.
  const turn=plane&&isE8(plane)?(id==='horizon'?2.75:id==='standard'?2.5:2):id==='nova'?1.72:id==='horizon'?1.55:1.35
  // Before a long-delay round can steer, an early flare may expire.
  // Give the turn cue until the seeker can actually respond.
  if(plane&&isE8(plane)&&id==='horizon'&&ageTicks<runs.horizon.guide&&seconds<=signal)return 'turn'
  return seconds>turn?'far':seconds>signal?'turn':seconds>signal*.36?'break':'close'
}

// Presentation only. Reconstruct from the displayed frame so changing the
// viewing seat or seeking backwards cannot carry a warning into another clip.
export type WarningStage='clear'|'building'|'locked'|'incoming'
export function warning(s:Match,id:Slot):{stage:WarningStage,amount:number,threat?:ReturnType<typeof inbound>}{
  const other=s.p[1-id]
  if(s.free||s.winner!==null)return {stage:'clear',amount:0}
  const trial=isE6(other)
  // A spent or diverted missile must not mask another active threat,
  // or the lock on the launcher's newly selected group. Keep the same
  // estimated arrival for the warning, the bearing and the cockpit lamp.
  const legacyFlight=!trial&&other.flight&&!other.diverted
  const threat=trial||legacyFlight?inbound(s,id):undefined
  if(threat)return {stage:'incoming',amount:1-Math.min(1,threat.time/(isE8(other)?2.2:1.65)),threat}
  if(legacyFlight){
    if(s.projectiles.some(p=>p.modern&&p.owner!==id&&p.passed))return {stage:'clear',amount:0}
    const near=other.nearest<0?0:1-Math.min(1,other.nearest/1400)
    return {stage:'incoming',amount:near}
  }
  const progress=other.lock/(trial?trialMissiles:missiles)[other.missile].lock
  if(progress>=1)return {stage:'locked',amount:1}
  // Ignore a few isolated frames. A passing glance should stay quiet.
  if(progress>=.2)return {stage:'building',amount:progress}
  return {stage:'clear',amount:0}
}
