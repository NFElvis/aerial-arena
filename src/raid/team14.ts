import type {Raid,RaidSense} from './types.ts'
import {contactId,wingSlot} from './formation.ts'
import {HZ} from '../contestRules.ts'

export const requestLife14=6*HZ
const friendly=(s:Raid,i:number,j:number)=>s.sides?s.sides[i]===s.sides[j]:(i>0)===(j>0)
const live=(s:Raid,i:number)=>s.p[i].life>0
// Physical indices in this array preserve the order of each formation,
// including red leader 0. Keep public seat and contact numbers unchanged.
export function captain14(s:Raid,i:number){
  return s.p.findIndex((p,k)=>p.life>0&&friendly(s,i,k))
}
function foeFor(s:Raid,i:number,targetId:number){
  return s.p.findIndex((p,k)=>p.life>0&&!friendly(s,i,k)&&contactId(s.config,k)===targetId)
}
export function teamView14(s:Raid,i:number){
  const leader=captain14(s,i)
  const requests:NonNullable<RaidSense['requests']>=[]
  for(let k=0;k<s.p.length;k++){
    const q=s.requests?.[k]
    if(!q||k===i||!friendly(s,i,k)||!live(s,k)||s.tick-q.tick>=requestLife14)continue
    if(q.kind==='focus'&&foeFor(s,i,q.targetId)<0)continue
    requests.push({from:wingSlot(s.config,k),kind:q.kind,targetId:q.targetId,age:(s.tick-q.tick)/HZ})
  }
  return {ownRadio:s.comms?.[i],leaderId:leader<0?0:wingSlot(s.config,leader),requests,timeLimit:s.config.limit/HZ,remainingTime:Math.max(0,s.config.limit-s.tick)/HZ}
}
// Commit only after every pilot has decided. Requests and optional free-form
// radio are distinct. Next decision sees the same prior frame on both teams.
export function transmit14(s:Raid){
  const boxes=s.requests!,tick=s.tick+1
  for(let i=0;i<s.p.length;i++){
    const prev=boxes[i]
    if(prev&&tick-prev.tick>=requestLife14)boxes[i]=undefined
    const kind=s.actions[i]?.request
    if(!kind||!live(s,i)||!s.p.some((p,k)=>p.life>0&&k!==i&&friendly(s,i,k)))continue
    const target=s.target[i],targetId=contactId(s.config,target)
    if(prev&&prev.kind===kind&&(kind==='help'||prev.targetId===targetId)&&tick-prev.tick<4*HZ)continue
    boxes[i]={kind,tick,targetId}
    s.events.push({type:'request',tick,actor:i,target,detail:kind})
  }
}
export function transfer14(s:Raid,active:number[]){
  const boxes=s.requests!
  for(const i of active){
    const q=boxes[i]
    if(!live(s,i)||q?.kind==='focus'&&foeFor(s,i,q.targetId)<0)boxes[i]=undefined
    if(live(s,i)||active.find(j=>friendly(s,i,j))!==i)continue
    const next=captain14(s,i)
    if(next>=0)s.events.push({type:'command',tick:s.tick,actor:next,target:i})
  }
}
