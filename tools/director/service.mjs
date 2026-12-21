import {existsSync,unlinkSync,writeFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {join} from 'node:path'
import {readJSON,inRoot,need} from '../duet/files.mjs'
import {signText,objectHash} from '../duet/seal.mjs'
import {persist} from '../duet/persist.mjs'
import {readLog} from './record.mjs'
import {observe} from './meet.mjs'

// One waiting interval owns one marker. An early, duplicate or stale request
// can never create a second agent or skip a later interval.
const wakeFile=(home,key)=>inRoot(home,'wake-'+key+'.request')
export function wakeSeat(meet,state,id){
  need(meet.seats.includes(id),'请选择本场的一席')
  const s=state.seats[id],w=s?.gatewayWait
  need(state.status==='运行中'&&s?.status==='等待网关恢复'&&w?.until>Date.now()&&
    /^[a-f0-9]{24}$/.test(w.key)&&s.thread&&w.phase===s.phase,'本席当前没有可提前结束的网关等待')
  try{writeFileSync(wakeFile(meet.home,w.key),'wake',{flag:'wx',mode:0o600})}
  catch(e){if(e.code!=='EEXIST')throw e}
}
export async function waitForGateway(seat,ms){
  const key=randomBytes(12).toString('hex'),until=Date.now()+ms
  const file=wakeFile(seat.meet.home,key)
  seat.set({status:'等待网关恢复',problem:'网关拒绝请求，保留原会话',gatewayWait:{key,until,phase:seat.phase}})
  seat.host.persist()
  try{
    while(Date.now()<until){
      seat.host.guard()
      if(existsSync(file)){
        seat.record.add('warning',{text:'主办人要求提前重连本次网关中断，沿用原会话'})
        return
      }
      await delay(Math.min(500,Math.max(1,until-Date.now())))
    }
  }finally{
    delete seat.s.gatewayWait
    seat.host.persist()
    if(existsSync(file))unlinkSync(file)
  }
}

// Opt in per event and provider. This file is private to the host.
export function authorizedService(seat){
  if(seat.player.tool!=='dsh'||seat.player.provider!=='workbuddy')return false
  const file=inRoot(seat.meet.home,'outage-policy.json')
  if(!existsSync(file))return false
  const policy=readJSON(file)
  return policy.event===seat.meet.meta.name&&policy.binding===objectHash(seat.plan)&&
    policy.kind==='workbuddy-gateway-v1'&&policy.seats[seat.id]===seat.player.model
}
export function interruptionHistory(rows,phase,start,until){
  // Repeated empty refusals form a single gap. Do not count pre-clock waits,
  // a model's own work or a normal early return as lost time.
  const intervals=[],reconnects=[]
  let attempt=null,down=0,starting=false
  function resume(at){
    if(down&&start&&at>down)intervals.push([down,at])
    down=0
  }
  for(const row of rows){
    if(row.phase!==phase||!Number.isSafeInteger(row.at)||row.at>until)continue
    if(row.type==='call'){
      attempt={at:row.at,n:row.attempt,empty:true,restoring:starting}
      continue
    }
    if(!attempt)continue
    if(['tool-begin','tool','request','message'].includes(row.type))attempt.empty=false
    if(row.type!=='exit')continue
    const rejected=row.result==='网关拒绝请求'
    if(!(rejected&&attempt.empty)){
      if(attempt.restoring)reconnects.push(attempt.n)
      resume(attempt.at)
      starting=false
    }
    if(rejected&&start&&row.at>=start){
      if(!down)down=row.at
      starting=true
    }
    attempt=null
  }
  if(attempt?.restoring){
    reconnects.push(attempt.n)
    resume(attempt.at)
  }
  const open=down
  if(down)resume(until)
  return {intervals,open,reconnects}
}
export function issueServiceGrant(seat){
  const {meet,id,phase}=seat
  const state=observe(meet,id),p=state[phase]
  if(phase==='final'&&state.phase==='first'&&state.first.closed&&state.first.serviceGrant){
    // A signed first round must remain readable until the new clock starts.
    const file=join(seat.home,'approved-first-window.json')
    persist(file,state.first.serviceGrant)
    return file
  }
  if(!seat.serviceRecovery||!p?.start||state.phase!==phase||p.closed)return
  const at=Date.now()
  const {intervals}=interruptionHistory(readLog(seat.record.log),phase,p.start,at)
  if(!intervals.length)return
  const bonus=intervals.reduce((n,[a,b])=>n+b-a,0)
  need(p.start+meet.meta.config.limits[phase].minutes*60000+bonus>=p.deadline,'补时记录与已签发时限冲突')
  const {session,kitHash,signer}=meet.meta
  const note={kind:'workbuddy-gateway-v1',session,kitHash,id,phase,start:p.start,issued:at,intervals}
  const file=join(seat.home,'downtime-'+phase+'-'+at+'.json')
  persist(file,signText(note,signer.priv))
  seat.s[phase+'CompensationMs']=bonus
  seat.record.add('service',{ms:bonus,from:intervals.at(-1)[0],to:intervals.at(-1)[1]})
  seat.host.touch()
  return file
}
