import {policy as shared} from '../invite/schedule.mjs'
import * as timed from './timed-policy.mjs'
export {phaseName,sample,envelope} from './timed-policy.mjs'

// Times are part of the signed kit. Existing paper trails must remain verifiable.
export const limits=Object.freeze({
  first:timed.limits.first,
  final:Object.freeze({minutes:40,finishAfterMinutes:30,practice:null})
})
export const windowFor=(phase,start)=>timed.windowFor(phase,start,limits)
export const finishState=(phase,round,now)=>timed.finishState(phase,round,now,limits)
export const notice=phase=>timed.notice(phase,limits)
export function issuedLimits(rules){
  const text=JSON.stringify(rules)
  if(text===JSON.stringify(limits))return limits
  if(text===JSON.stringify(timed.limits))return timed.limits
  throw Error('未识别的文件赛计时规则')
}
export {plan,commitment,names,phases} from '../invite/schedule.mjs'

// Public kit revision is independent of the signed file format and frozen engine.
export const kitVersion='06.5'
export const weights=Object.freeze({first:30,final:70})
export const mode='file-cup-6'
export function policy(count=2,kind=mode){
  if(kind!==mode)throw Error('请使用本场原始版本的工具')
  const config={...shared(count),mode:kind,limits,weights}
  // Match the two official sample sizes. Keep the separate four-way comparison.
  config.draws.first=config.draws.final
  return config
}
export function totals(n){
  const {seats,maps,lanes,draws}=policy(n)
  const pairs=seats.length*(n-1)/2,swap=maps.length*lanes.length*2
  const perPair=swap*draws.first
  return {n,pairs,first:pairs*perPair,personal:(n-1)*perPair,final:pairs*swap*draws.final,
    finalPerSeat:(n-1)*swap*draws.final,compare:pairs*swap*4*draws.compare}
}
