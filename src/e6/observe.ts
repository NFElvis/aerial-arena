import {sense as original,type Match,type Slot} from '../core.ts'
import {inbound} from './inbound.ts'
import {isE6,missiles} from './weapons.ts'

// Keep the judge and its data layout frozen. Adjust only the public
// observations affected by a new launch schedule or overlapping tracks.
export function sense(s:Match,i:Slot):ReturnType<typeof original>{
  const o=original(s,i)
  if(!isE6(s.p[i]))return o
  const risk=inbound(s,i)
  o.loadout.minRange=0
  o.loadout.maxRange=missiles[o.self.missile].range
  o.locked=o.visible&&o.self.lock>=missiles[o.self.missile].lock
  o.incoming=!!risk
  // Public API: nearest distance, but earliest arrival type and time.
  if(!risk)o.incomingRange=null
  else if(risk.count===1)o.incomingRange=risk.range
  else{
    let near=risk.range
    for(const p of s.projectiles)if(p.kind==='chaser'&&p.owner!==i&&!p.passed)
      near=Math.min(near,Math.hypot(p.x-o.self.x,p.y-o.self.y,p.z-o.self.z))
    o.incomingRange=near
  }
  o.incomingTime=risk?Math.round(risk.time*20)/20:null
  o.incomingType=risk?.piece.card??null
  o.incomingCount=risk?.count??0
  return o
}
