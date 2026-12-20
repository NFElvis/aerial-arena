import {ruleBuild} from './rule-build.mjs'
import {frozen} from './invite/version.mjs'
import {edition,rulesId} from '../src/contestRules.ts'

// Lock the transitive inputs of the simulation, pilot runtime, judge & tape
// reader plus package-lock.json. UI, textures and event tooling can evolve.
export {frozen}
export function guard(build,engine=edition,rules=rulesId){
  if(engine!==frozen.engine||rules!==frozen.rules||build.fingerprint!==frozen.fingerprint)
    throw Error('比赛内核与 v'+frozen.engine+' 冻结版不同。请恢复匹配的内核和依赖，或另建赛季，不能沿用本届结果。')
  return build
}
export const frozenBuild=async()=>guard(await ruleBuild())
