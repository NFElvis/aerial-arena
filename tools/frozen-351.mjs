import {ruleBuild} from './rule-build.mjs'
import {edition,rulesId} from '../src/contestRules.ts'

// Lock the transitive inputs of the simulation, pilot runtime, judge & tape
// reader plus package-lock.json. UI, textures and event tooling can evolve.
export const frozen=Object.freeze({
  engine:'0.35.1',rules:'arena-1v1-r3',
  fingerprint:'fb94b5f40d17caba9764236a73bee0553c5f101b895412d0d21477e2f805ba21'
})
export function guard(build,engine=edition,rules=rulesId){
  if(engine!==frozen.engine||rules!==frozen.rules||build.fingerprint!==frozen.fingerprint)
    throw Error('比赛内核与 v0.35.1 冻结版不同。请恢复匹配的内核和依赖，或另建赛季，不能沿用本届结果。')
  return build
}
export const frozenBuild=async()=>guard(await ruleBuild())
