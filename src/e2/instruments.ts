import type {Plane} from '../core.ts'
import {liftLimit as originalLimit,lowSpeed as originalLow} from '../flight.ts'
import {revision,stallSpeed,designs} from './model.ts'
import {revision as entryRevision} from '../e3/revision.ts'
import {usesE5Flight} from '../e5/revision.ts'
import {isE4} from '../e4/limits.ts'

// Physical trim marks the frame, including on automatic respawn. A first-cup
// frame has no marker, even while a turn comparison is open in another tab.
export function physical(a:Plane){
  const id=(a as Plane & {flightModel?:string}).flightModel
  return id===revision||id===entryRevision||isE4(a)||usesE5Flight(a)
}
export function liftLimit(a:Plane){
  if(!physical(a))return originalLimit(a)
  return stallSpeed(a)*Math.sqrt(Math.max(1,Math.abs(a.normalG)))
}
export function lowSpeed(a:Plane){
  if(!physical(a))return originalLow(a)
  return a.stalled||a.speed<stallSpeed(a)*1.23||
    Math.abs(a.alpha)>designs[a.jet].critical*.93&&a.speedRate<0
}
