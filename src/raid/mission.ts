import {since} from './rules.ts'
import type {Raid} from './types.ts'
import {skyDist,openView,clamp} from '../core.ts'
import {ground} from '../terrain.ts'
import {maxLife} from './ace.ts'
import {freshZones} from './zones.ts'

export const aceZones={vector:{capacity:32},control:{capacity:36},radar:{capacity:28}}
export const relicZones={...aceZones,radar:{capacity:46}}

export type PhaseClock={index:number,since:number,merge?:number,six?:import('./rearGuard.ts').TailContact,pursuit?:import('./pursuit.ts').Pursuit}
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
export const emberPhase=['高速交会','近距缠斗','迎头截击']
export const relicPhase=['示范飞行','离群值','最后一架']
const chapters:ReadonlyArray<PhaseRule<Raid>>=[
  {name:relicPhase[0],minTicks:0,enter:()=>true},
  {name:relicPhase[1],minTicks:750,enter:s=>s.tick>=1200||s.tick-(s.phase?.merge??Infinity)>=214||
    s.p[0].life<=.72*maxLife(s.config,0)},
  {name:relicPhase[2],minTicks:525,enter:s=>s.tick>=(since(s.config.rules,5)?2190:2650)||s.p[0].life<=(since(s.config.rules,5)?.58:.44)*maxLife(s.config,0)||
    s.p.slice(1).some(p=>p.life<30)}
]
const lastLesson:ReadonlyArray<PhaseRule<Raid>>=[
  chapters[0],
  {name:emberPhase[1],minTicks:810,enter:s=>s.tick>=1380||s.tick-(s.phase?.merge??Infinity)>=258||
    s.p[0].life<=.72*maxLife(s.config,0)},
  {name:emberPhase[2],minTicks:840,enter:s=>{
    const a=s.p[0],clock=s.phase!,m=clock.pursuit,age=s.tick-clock.since
    // Let the salvo already leaving its rails finish before changing sweep.
    if(a.arsenal)return false
    if(a.life<=.51*maxLife(s.config,0)||a.modules?.vector.disabled||a.modules?.control.disabled||
        a.modules?.radar.disabled||s.p.slice(1).some(p=>!p.life))return true
    if(age>=2040||s.config.limit-s.tick<1840)return true
    if(age<1150||a.tactics?.mode)return false
    // A completed reversal or a new head-on opportunity ends the knife fight.
    // The clock is a fallback when neither pilot gives away a firing angle.
    return !!m?.reversal||s.tick-(m?.opening??-300)<61||
      age>=1410&&(a.life<=.71*maxLife(s.config,0)||m?.damaged!==undefined)
  }}
]
// R9: reaching the merge and leaving it are separate beats. Losing a
// wingman or a single subsystem is no longer a shortcut to the last act.
// The damage path is always live, including before any phase change.
export function transitionReason(s:Raid,stage:number){
  const p=s.phase!,a=s.p[0],age=s.tick-p.since
  if(stage===2){
    if(s.tick-(p.merge??Infinity)>=7*60)return '首次交会完成'
    if(a.life<=.65*maxLife(s.config,0))return '机况降至 65% 以下'
    if(s.tick>=30*60)return '开场时间已到'
  }
  if(stage===3){
    if(a.arsenal||a.shoulder?.locking||a.tactics?.mode===13)return
    const fraction=a.life/maxLife(s.config,0)
    if(fraction<=.40)return '机况降至 40% 以下'
    if(age>=65*60)return '缠斗到时'
    if(age<42*60)return
    if(fraction<=.65)return '机况降至 65% 以下'
    if((p.pursuit?.reversal??-1)>p.since)return '完成反咬'
    if(s.tick-(p.pursuit?.opening??-500)<60)return '出现迎头机会'
  }
}
export const duelSequence:ReadonlyArray<PhaseRule<Raid>>=[
  chapters[0],
  {name:emberPhase[1],minTicks:18*60,enter:s=>!!transitionReason(s,2)},
  {name:emberPhase[2],minTicks:30*60,enter:s=>!!transitionReason(s,3)}
]
function approach(s:Raid){
  const [a,b]=s.p
  const dx=a.x-b.x,dz=a.z-b.z,len=Math.hypot(dx,dz)
  for(let distance=4740;distance<len;distance+=280){
    const x=b.x+dx*distance/len,z=b.z+dz*distance/len
    let y=Math.max(b.y+65,a.y*.68+b.y*.32)
    for(let dt=0;dt<7;dt+=.25)y=Math.max(y,ground(x+a.vx*dt,z+a.vz*dt,a.map)+450)
    if(y<3450&&openView({...a,x,y,z},b)){Object.assign(a,{x,y,z});break}
  }
}
export function initMission(s:Raid){
  if(!since(s.config.rules,2))return
  s.sides=s.p.map((_,i)=>i?1:0)
  s.objectives=[0]
  if(s.config.boss!=='spar'){
    if(since(s.config.rules,4)){
      approach(s)
      Object.assign(s.p[0],{relic:true,duel:true,sweep:0,powerUnit:{ready:0,salvo:1,lance:4,sun:0,fence:3}})
      if(since(s.config.rules,5)){
        s.p[0].interceptor=true
        // Against a formation carry an extra canister for each wingman.
        s.p[0].powerUnit!.fence=4+s.config.team.length
        const extra=since(s.config.rules,9)&&s.config.boss==='elite'&&s.config.team.length>1?1:0
        s.p[0].powerUnit!.salvo=since(s.config.rules,6)?s.config.team.length+extra:s.p.length>2?2:1
      }
    }else if(s.config.rules==='R3'){
      s.p[0].duel=true
      s.p[0].powerUnit={ready:140,salvo:1,lance:4,sun:3}
    }
    s.p[0].aceMark=2;s.p[0].stage=1
    s.p[0].modules=freshZones(s.p[0].relic?relicZones:aceZones)
    s.phase={index:0,since:0}
  }
}
export function transition(s:Raid){
  if(!s.phase)return
  const boss=s.p[0]
  if(boss.relic&&s.phase.merge===undefined&&s.p.slice(1).some(p=>p.life>0&&skyDist(p,boss)<610))s.phase.merge=s.tick
  const reason=since(s.config.rules,9)&&s.tick-s.phase.since>=(s.phase.index===0?18:30)*60?
    transitionReason(s,s.phase.index+2):undefined
  const name=advancePhase(s.phase,since(s.config.rules,9)?duelSequence:since(s.config.rules,7)?lastLesson:boss.relic?chapters:profiles,s.tick,s)
  if(boss.relic){
    const k=clamp((s.tick-s.phase.since)/111,0,1),blend=k*k*(3-2*k)
    if(boss.interceptor&&s.phase.index===2&&k===1){
      const current=boss.sweep??1
      const goal=boss.run?.leg==='extend'?.17:1
      boss.sweep=current+clamp(goal-current,-.009,.011)
    }else boss.sweep=s.phase.index===0?0:s.phase.index===1?.55*blend:.55+.45*blend
  }
  if(name){
    const a=s.p[0]
    a.stage=(s.phase.index+1) as 2|3
    if(a.relic&&a.powerUnit){
      a.powerUnit.ready=s.tick+(since(s.config.rules,9)&&a.stage===3?54:103)
      delete a.arsenal
    }
    s.events.push({type:'phase',tick:s.tick+1,actor:0,target:s.target[0],...(reason?{reason}:{}),detail:since(s.config.rules,6)?emberPhase[s.phase.index]:a.duel&&!a.relic?duelPhase[s.phase.index]:name,value:a.stage})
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
