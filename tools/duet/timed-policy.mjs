// Issued open-duet hosts still import policy.mjs, including on the second
// double click. The new rules have their own version and schedule commitments.
import {policy as previous} from './policy.mjs'
export {ids,opposite,sample,envelope,phaseName,commitment,plan} from './policy.mjs'

export const mode='timed-duet-v3'
export const limits=Object.freeze({
  first:Object.freeze({minutes:60,finishAfterMinutes:50,practice:null}),
  final:Object.freeze({minutes:30,finishAfterMinutes:27,practice:null})
})
export function policy(count=2,edition=mode){
  if(count!==2||edition!==mode)throw Error('请使用该场比赛随附的主办台和核验工具。')
  return {...previous(count),mode,limits}
}
// Older timed-duet seats keep their issued defaults. A signed cup passes its own rules.
export function windowFor(phase,start,rules=limits){
  const rule=rules[phase]
  if(!rule||!Number.isSafeInteger(start))throw Error('本轮尚未开始')
  return {opensAt:start+rule.finishAfterMinutes*60000,deadline:start+rule.minutes*60000}
}
export function finishState(phase,round,now,rules=limits){
  if(round.start===null)return {finishOpensAt:null,finishInSeconds:null,canFinish:false}
  const {opensAt,deadline}=windowFor(phase,round.start,rules)
  if(round.deadline!==deadline)throw Error('本轮时限与已登记的赛制不一致')
  return {
    finishOpensAt:opensAt,
    finishInSeconds:Math.max(0,Math.ceil((opensAt-now)/1000)),
    canFinish:!round.closed&&now>=opensAt&&now<deadline
  }
}
export function notice(phase,rules=limits){
  const {minutes,finishAfterMinutes:after}=rules[phase]
  return (phase==='first'?'首轮':'第二轮')+' '+minutes+' 分钟，满 '+after+' 分钟后可封卷（最后 '+(minutes-after)+' 分钟）'
}
