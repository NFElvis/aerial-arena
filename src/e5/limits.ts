import type {Airframe} from '../fleet.ts'
import {smooth} from '../e4/limits.ts'

// Fictional design loads at 750 kg of stores. No extra thrust or angular
// impulse. Only ease the command limiter where a clean wing has headroom.
export const ratings:Record<Airframe,number>={
  falcon:10.35,wisp:9.0,volt:10.55,orca:9.1,raven:10.25
}
export function highSpeedLimit(base:number,rated:number,available:number,mass:number,basic:number,q:number){
  const structure=rated*Math.min(1,(basic+750)/mass)
  const reserve=smooth(available/base,1.05,1.49)
  return base+smooth(q,14000,28500)*reserve*(structure-base)
}
