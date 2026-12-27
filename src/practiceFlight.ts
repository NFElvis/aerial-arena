import {step as energyStep} from 'arena:energy'
import {step} from './core.ts'

// Choose once for a whole sortie. A takeover keeps the same function even
// if the pilot changing seats removes a cup entrant from the visible lineup.
export const practiceStep:typeof step=(s,inputs)=>{
  if(s.court||!s.p[0].realistic)return step(s,inputs)
  energyStep(s,inputs)
}

export function flightFor(realistic:boolean,scored:boolean,preview?:string){
  const authored=preview!==undefined&&preview!=='trial'&&preview!=='energy'
  return realistic&&!scored&&!authored?practiceStep:step
}
