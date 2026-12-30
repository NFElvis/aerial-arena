import type {Vector3} from 'three'
import type {RaidRound} from './types.ts'

// Bias only the missile's steering request, never its position or current
// heading. The generic integrator still spends fin authority and kinetic
// energy, checks decoys and tests every hull and terrain segment.
export function forkAim(q:RaidRound,aim:Vector3,from:Vector3,age:number,grip:number){
  const distance=aim.distanceTo(from)
  const width=Math.min(165,.21*distance)
  const converge=Math.max(0,Math.min(1,(distance-350)/480,(57-age)/33))
  const offset=(q.beat===2?1:-1)*width*converge*grip
  const horiz=Math.max(.25,Math.hypot(q.dx,q.dz))
  aim.x+=offset*(-q.dz)/horiz
  aim.z+=offset*q.dx/horiz
  aim.y+=offset*.18
}
