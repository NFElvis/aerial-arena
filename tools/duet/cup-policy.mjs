import {policy as shared} from '../invite/schedule.mjs'
import {limits} from './timed-policy.mjs'
export {limits,windowFor,finishState,phaseName,sample,envelope,notice} from './timed-policy.mjs'
export {plan,commitment,names,phases} from '../invite/schedule.mjs'

export const mode='file-cup-6'
export function policy(count=2,kind=mode){
  if(kind!==mode)throw Error('请使用本场原始版本的工具')
  return {...shared(count),mode:kind,limits}
}
export function totals(n){
  const {seats,maps,lanes,draws}=policy(n)
  const pairs=seats.length*(n-1)/2,swap=maps.length*lanes.length*2
  const perPair=swap*draws.first
  return {n,pairs,first:pairs*perPair,personal:(n-1)*perPair,final:pairs*swap*draws.final,
    finalPerSeat:(n-1)*swap*draws.final,compare:pairs*swap*4*draws.compare}
}
