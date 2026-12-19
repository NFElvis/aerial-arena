import {policy as standard} from '../invite/schedule.mjs'
export {plan,commitment} from '../invite/schedule.mjs'
// null means unrestricted practice within the round's wall clock.
export const limits={first:{minutes:60,practice:null},final:{minutes:30,practice:null}}
const previous={first:{minutes:60,practice:900},final:{minutes:30,practice:450}}
export const mode='open-duet'
export const ids=['A','B']
export const opposite=id=>id==='A'?'B':'A'
export const phaseName=phase=>phase==='first'?'首版':'终版'
export const sample=(id,phase)=>id+'-'+phase+'.aaresult'
export const envelope=id=>id+'-mid.aamid'
export function policy(n=2,edition=mode){
  if(n!==2||![mode,'duet'].includes(edition))throw Error('该工具仅用于两席文件试赛')
  return {...standard(2,'demo'),mode:edition,limits:edition==='duet'?previous:limits}
}
