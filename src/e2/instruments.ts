import type {Plane} from '../core.ts'
import {liftLimit as originalLimit,lowSpeed as originalLow} from '../flight.ts'
import {revision,stallSpeed,designs} from './model.ts'

// This marker is added by E2 trim, including on an automatic respawn.
// No marker is present on a first-cup frame.
export const physical=(a:Plane)=>(a as Plane & {flightModel?:string}).flightModel===revision
export function liftLimit(a:Plane){
  if(!physical(a))return originalLimit(a)
  return stallSpeed(a)*Math.sqrt(Math.max(1,Math.abs(a.normalG)))
}
export function lowSpeed(a:Plane){
  if(!physical(a))return originalLow(a)
  return a.stalled||a.speed<stallSpeed(a)*1.23||
    Math.abs(a.alpha)>designs[a.jet].critical*.93&&a.speedRate<0
}
