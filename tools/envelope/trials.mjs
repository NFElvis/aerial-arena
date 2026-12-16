// Research scripts only. Never import this module from the web build.
// Each process installs a set before measuring. Always restore the full
// production table first so the previous run cannot leak into the next.
import {airframes} from '../../src/airdata.ts'

export const trialSets=['original','A','B','B1']
export function trialSet(value){
  if(value==null)return 'B1'
  if(!trialSets.includes(value))throw Error('Unknown fleet '+value)
  return value
}
const current=structuredClone(airframes)
const original={
  wisp:{area:35,roll:1.19,pitch:1,drag:1.54},
  volt:{thrust:164400,pullDrag:.034,roll:.94,drag:.84},
  orca:{roll:.75,drag:.54},
  raven:{roll:1.52,pitch:1.25,drag:1.52,quickReversal:false,moments:[977000,1610000,1530000]}
}
const A={
  wisp:{area:40,roll:1.29,pitch:1.14,drag:1.72},
  volt:{pullDrag:.085,roll:1.12,drag:1.4},
  orca:{roll:.70,drag:.47},
  raven:{roll:1.96,moments:[1120000,1610000,1530000]}
}
const B={orca:{roll:.64},raven:{roll:3.2,pitch:1.25,quickReversal:false}}
export function installTrial(set='B1'){
  trialSet(set)
  for(const id of Object.keys(original)){
    const values=set==='B1'?current[id]:set==='B'?{...current[id],...B[id]}
      :{...current[id],...original[id],...(set==='A'?A[id]:{})}
    Object.assign(airframes[id],structuredClone(values))
  }
}
