import {step as run,create,bot} from 'arena:e7'
import {trimStart} from 'arena:e7-aero'
import {practiceStep as previous} from '../e6/session.ts'
import {step} from '../core.ts'
// The same E6 armament in both flights isolates the change in airframes.
import {revision} from './revision.ts'
import type {FlightStep} from '../flightStep.ts'

// UI practice and unscored bot duels. A court always flies the frozen
// model, even if a replay is handed to this entry by mistake.
const simulate:typeof step=(s,inputs)=>{
  if(s.court||!s.p[0].realistic)return step(s,inputs)
  run(s,inputs)
}
export const practiceStep=Object.assign(simulate,{create,bot,trim:trimStart,comparison:previous,revision})
export function flightFor(realistic:boolean,official:boolean,preview?:string):FlightStep{
  const ordinary=!preview||preview==='trial'||preview==='energy'
  return realistic&&!official&&ordinary?practiceStep:step
}
