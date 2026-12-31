import {step as run,create,bot} from 'arena:e8'
import {trimStart} from 'arena:e8-aero'
import {practiceStep as previous} from '../e6/session.ts'
import {step} from '../core.ts'
// Identical airframes to E7. Retain E6 as the historical handling reference.
import {revision} from './revision.ts'
import {paceBoost} from './afterburner.ts'
import {chooseStores} from './storesPilot.ts'
import {gunnery} from './gunnery.ts'
import type {FlightStep} from '../flightStep.ts'

// UI practice and unscored bot duels. A court always flies the frozen
// model, even if a replay is handed to this entry by mistake.
const simulate:typeof step=(s,inputs)=>{
  if(s.court||!s.p[0].realistic)return step(s,inputs)
  run(s,inputs)
}
export function practicePilot(o:Parameters<typeof bot>[0],skill:Parameters<typeof bot>[1],limit?:number):ReturnType<typeof bot>{
  const action=paceBoost(o,bot(o,skill))
  if(!o.visible||!o.self.pack||!o.self.realistic||skill!=='hunter'&&skill!=='ace')return action
  return {...gunnery(o,skill,action),...chooseStores(o,limit)}
}
export const practiceStep=Object.assign(simulate,{create,bot:practicePilot,trim:trimStart,comparison:previous,revision})
export function flightFor(realistic:boolean,official:boolean,preview?:string):FlightStep{
  const ordinary=!preview||preview==='trial'||preview==='energy'
  return realistic&&!official&&ordinary?practiceStep:step
}
