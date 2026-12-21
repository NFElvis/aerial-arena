// A local organizer may compensate verified service downtime. The participant
// never chooses an interval. Keep the original time, kit, session and signature.
import {checkText} from './seal.mjs'
import {need} from './files.mjs'
export function adjustedLimits(base,grant,who,publicKey){
  if(!grant)return base
  need(typeof grant==='string'&&grant.length<=180000,'补时证明不合规')
  const v=checkText(grant,publicKey),{phase,id,start}=who
  const known=v.kind==='workbuddy-gateway-v1'||v.kind==='organizer-interruption-v1'&&
    v.reason==='windows-tool-update'
  need(known&&v.session===who.session&&v.kitHash===who.kitHash&&
    v.id===id&&v.phase===phase&&v.start===start&&Number.isSafeInteger(start)&&start>0&&
    Array.isArray(v.intervals)&&v.intervals.length>0&&['first','final'].includes(phase),'补时证明与本场或本轮不符')
  const rule=base[phase]
  let end=start,bonus=0
  for(const range of v.intervals){
    need(Array.isArray(range)&&range.length===2,'补时区间格式不符')
    const [a,b]=range
    need(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a>=end&&b>a&&
      a<start+rule.minutes*60000+bonus&&b<=v.issued,'补时区间重叠、越界或超时')
    end=b;bonus+=b-a
  }
  need(Number.isSafeInteger(v.issued)&&v.issued<=Date.now()+1000&&Number.isSafeInteger(bonus),'补时签发时刻错误')
  return {...base,[phase]:{...rule,minutes:rule.minutes+bonus/60000,finishAfterMinutes:rule.finishAfterMinutes+bonus/60000}}
}
export function applyGrant(station,grant){
  const p=station.current,phase=station.phase
  if(!grant&&!p.serviceGrant)return
  const proof=grant||p.serviceGrant
  const rules=adjustedLimits(station.config.limits,proof,{...station.config,phase,start:p.start},station.config.organizer)
  const deadline=p.start+rules[phase].minutes*60000
  need(deadline>=p.deadline&&(!p.closed||p.deadline===deadline),'不可缩短已登记时限或改动封卷')
  station.limits=rules
  if(!p.closed){p.serviceGrant=proof;p.deadline=deadline}
}
