import type {Action,Observation,Plane} from '../core.ts'
import {HZ} from '../contestRules.ts'
import {fleet} from '../fleet.ts'
import {packReserve} from '../payload.ts'

// A per-aircraft simulation clock. Snapshots carry the wait across a handoff.
// Keep the first-cup Plane and its serialized state unchanged.
type Powered=Plane&{boostWait?:number}
const recoveryTicks=2*HZ

export function reserveRate(a:Powered,held:boolean,spec:{drain:number,charge:number}){
  if(a.boosting){
    a.boostWait=recoveryTicks
    return -spec.drain
  }
  if(a.boostWait){
    a.boostWait--
    return 0
  }
  return held?0:spec.charge
}

export function recoveryCountdown(a:Powered){
  if(!a.boostWait||a.boosting||a.drain||a.engine>=1)return ''
  return (Math.ceil(a.boostWait*10/HZ)/10).toFixed(1)+'s'
}

// A bot at zero must release the request. Save enough for a useful
// burst before relighting in routine flight, but allow escape on fumes.
export function paceBoost(o:Observation,action:Action):Action{
  const a=o.self
  if(!action.boost)return action
  const escape=a.stalled||a.lowAssist||o.obstacleAhead||o.incomingTime!=null&&o.incomingTime<2
  const ready=a.boost*packReserve(a.pack)>=.8*fleet[a.jet].drain
  return a.boost>0&&(a.boosting||escape||ready)?action:{...action,boost:false}
}
