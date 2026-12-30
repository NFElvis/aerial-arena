import type {Raid} from './types.ts'
import {skyDist} from '../core.ts'
import {maxLife} from './ace.ts'
import {freshZones} from './zones.ts'

export const aceZones={vector:{capacity:32},control:{capacity:36},radar:{capacity:28}}

export type PhaseClock={index:number,since:number}
export type PhaseRule<Context>={name:string,minTicks:number,enter:(context:Context)=>boolean}
export function advancePhase<T>(clock:PhaseClock,rules:ReadonlyArray<PhaseRule<T>>,tick:number,context:T){
  const next=rules[clock.index+1]
  if(!next||tick-clock.since<next.minTicks||!next.enter(context))return
  clock.index++;clock.since=tick
  return next.name
}
export const profiles:ReadonlyArray<PhaseRule<Raid>>=[
  {name:'迎击',minTicks:0,enter:()=>true},
  {name:'双轨猎杀',minTicks:0,enter:s=>s.tick>=1320||s.p[0].life<=.8*maxLife(s.config,0)||
    s.p.some((b,i)=>i&&b.life>0&&skyDist(s.p[0],b)<1450)},
  {name:'决胜缠斗',minTicks:150,enter:s=>s.tick>=3480||s.p[0].life<=.45*maxLife(s.config,0)||
    s.p.some((p,i)=>i>0&&!p.life)}
]
export const duelPhase=['破阵','猎杀','黑日']
export function initMission(s:Raid){
  if(s.config.rules!=='R2'&&s.config.rules!=='R3')return
  s.sides=s.p.map((_,i)=>i?1:0)
  s.objectives=[0]
  if(s.config.boss!=='spar'){
    if(s.config.rules==='R3'){
      s.p[0].duel=true
      s.p[0].powerUnit={ready:140,salvo:1,lance:4,sun:3}
    }
    s.p[0].aceMark=2;s.p[0].stage=1
    s.p[0].modules=freshZones(aceZones)
    s.phase={index:0,since:0}
  }
}
export function transition(s:Raid){
  if(!s.phase)return
  const name=advancePhase(s.phase,profiles,s.tick,s)
  if(name){
    const a=s.p[0]
    a.stage=(s.phase.index+1) as 2|3
    s.events.push({type:'phase',tick:s.tick+1,actor:0,target:s.target[0],detail:a.duel?duelPhase[s.phase.index]:name,value:a.stage})
  }
}
export function friendly(s:Raid,i:number,j:number){
  return s.sides?s.sides[i]===s.sides[j]:i>0&&j>0
}
export function objectives(living:Set<number>,attacker:number,defender:number,expired:boolean){
  const holding=living.has(defender),attacking=living.has(attacker)
  if(holding&&attacking&&!expired)return null
  return holding?defender:attacking?attacker:-1
}

// Seats are stable even when their aircraft are destroyed. Escorts count as
// hostile for fire and targeting, but do not keep a lost objective alive.
export function outcome(s:Pick<Raid,'p'|'sides'|'objectives'>,expired:boolean){
  let holding=false,attacking=false
  for(let i=0;i<s.p.length;i++){
    if(s.p[i].life<=0)continue
    const side=s.sides?.[i]??(i===0?0:1)
    if(side===1)attacking=true
    if(side===0&&(!s.objectives||s.objectives.includes(i)))holding=true
    if(holding&&attacking&&!expired)return null
  }
  const live=new Set<number>()
  if(holding)live.add(0)
  if(attacking)live.add(1)
  const result=objectives(live,1,0,expired)
  if(result===null)return null
  const winner=result===0?'boss':result===1?'team':'draw'
  return {winner,reason:!holding?attacking?'目标已击落':'双方全灭':attacking?'时间耗尽':'编队全灭'} as const
}
