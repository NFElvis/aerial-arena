// Research scripts only. Never import this module from the web build.
// Each process installs a set before measuring. Always restore the full
// production table first so the previous run cannot leak into the next.
import {airframes} from '../../src/airdata.ts'
import {pointerFilter} from '../../src/aero.ts'

// Offline calibration only. This does not change the match edition or
// load an older pilot, engine, or weapon table.
const livePointer={...pointerFilter}
const input350={skyOnly:false,smoothing:.046,tracking:.12,pan:.12}
export function installPointer(id='live'){
  if(id!=='live'&&id!=='input350')throw Error('未知的指向试案 '+id)
  Object.assign(pointerFilter,id==='live'?livePointer:input350)
}

export const trialSets=['original','A','B','B1','C1']
export function trialSet(value){
  if(value==null)return 'C1'
  if(!trialSets.includes(value))throw Error('Unknown fleet '+value)
  return value
}
const current=structuredClone(airframes)
const prior={
  wisp:{area:43,roll:1.37,pitch:1.24,drag:2.3},
  volt:{pullDrag:.11},
  orca:{area:60,roll:.71},
  raven:{area:38,roll:1.58,pitch:1.16,extraLoad:0}
}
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
export function installTrial(set='C1'){
  trialSet(set)
  for(const [id,live] of Object.entries(current)){
    const previous={...live,baseLoad:9.3,loadFade:.17,...prior[id]}
    const values=set==='C1'?live:set==='B1'?previous:set==='B'?{...previous,...B[id]}
      :{...previous,...original[id],...(set==='A'?A[id]:{})}
    Object.assign(airframes[id],structuredClone(values))
  }
}
