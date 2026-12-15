// Opt-in table overlays. Install once, before creating any match in this
// page or CLI process. A replay and a takeover keep the same tables.
import {fleet,type Airframe} from './fleet.ts'
import {airframes,type AirframePhysics} from './airdata.ts'

export const trialSets=['original','A','B'] as const
export type TrialSet=typeof trialSets[number]
type Variant=Exclude<Airframe,'falcon'>
type Changes={
  handling:Partial<Pick<typeof fleet.falcon,'roll'|'pitch'|'drag'>>
  body?:Partial<Pick<AirframePhysics,'area'|'thrust'|'pullDrag'|'moments'>>
}

const trials:Record<Exclude<TrialSet,'original'>,Record<Variant,Changes>>={
  A:{
    volt:{handling:{drag:1.4,roll:1.12},body:{pullDrag:.085}},
    wisp:{handling:{roll:1.29,pitch:1.14,drag:1.72},body:{area:40}},
    orca:{handling:{roll:.70,drag:.47}},
    raven:{handling:{roll:1.96},body:{moments:[1120000,1610000,1530000]}}
  },
  B:{
    volt:{handling:{drag:1.6,roll:1.12},body:{pullDrag:.11,thrust:176000}},
    wisp:{handling:{roll:1.37,pitch:1.24,drag:2.3},body:{area:43}},
    orca:{handling:{roll:.64,drag:.37}},
    raven:{handling:{roll:3.2,drag:1.75},body:{moments:[1600000,1610000,1530000]}}
  }
}

export function trialSet(value?:string|null):TrialSet{
  const key=value?.toUpperCase()
  return key==='A'||key==='B'?key:'original'
}

// The lab may compare several sets in one process between independent runs.
const stock=(Object.keys(trials.A) as Variant[]).map(jet=>({
  jet,handling:{...fleet[jet]},body:{...airframes[jet]}
}))
let active:TrialSet='original'
export function installTrial(set:TrialSet){
  if(active===set)return
  for(const {jet,handling,body} of stock){
    const change=set==='original'?undefined:trials[set][jet]
    Object.assign(fleet[jet],handling,change?.handling)
    Object.assign(airframes[jet],body,change?.body)
  }
  active=set
}
