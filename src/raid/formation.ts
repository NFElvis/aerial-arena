// Physical slots are stable for an entire recording. Blue is [1..N].
// Red is [0,N+1,N+2]. A pilot on either side sees its own seat as
// 1..3, and enemy contacts as 0,4,5. A destroyed seat is never recycled.
import {sharedTrack} from './sharedTrack15b.ts'
import {relative,type Match} from '../core.ts'
import {recordSight,type Sighting} from '../sight.ts'
import {inbound} from '../e6/inbound.ts'
import {sense} from '../e6/observe.ts'
import {missiles} from '../e8/weapons.ts'
import type {Raid,RaidConfig,RaidSense,RaidInput,EnemyView} from './types.ts'

import {captain14,teamView14} from './team14.ts'
export type Line={sight:Sighting|null,clarity:number,clouded:boolean}
export type Network={lines:Line[][],orders:[Raid['order'],Raid['order']],hold:number[]}
export function wingSlot(c:RaidConfig,i:number){
  return !i?1:i<=c.team.length?i:i-c.team.length+1
}
export function benchIndex(c:RaidConfig,i:number){
  return (i>0&&i<=c.team.length?0:3)+wingSlot(c,i)-1
}
export function worldIndex(c:RaidConfig,bench:number){
  return bench<3?bench+1:bench===3?0:c.team.length+bench-3
}
export function contactId(c:RaidConfig,i:number){
  const seat=wingSlot(c,i)
  return seat===1?0:seat+2
}
export function tag(s:Raid,i:number){
  return s.config.rivals?(s.sides![i]?'蓝 ':'红 ')+wingSlot(s.config,i):i===0?'余烬':i===1?'长机':i===2?'僚机':'三号机'
}
export function linkTeam(s:Raid){
  s.sides=s.p.map((_,i)=>Number(i>0&&i<=s.config.team.length))
  s.network={lines:s.p.map(()=>s.p.map(()=>({sight:null,clarity:1,clouded:false}))),orders:['attack','attack'],hold:s.p.map(()=>0)}
  s.target=s.sides.map(side=>side?0:1)
}
export function foe(s:Raid,i:number,j:number){
  return s.sides![i]!==s.sides![j]
}
function duel(s:Raid,i:number,j:number):Match{
  const link=s.network!.lines[i][j]
  return {p:[s.p[i],s.p[j]],free:false,tick:s.tick,sight:link.sight,clarity:link.clarity,
    winner:null,reason:'',seed:s.config.seed,projectiles:[],contacts:[]}
}
export function refreshLinks(s:Raid){
  const links=s.network!.lines
  for(let i=1;i<=s.config.team.length;i++)for(let j=0;j<s.p.length;j++){
    if(!foe(s,i,j)||!s.p[i].life||!s.p[j].life)continue
    const v=duel(s,i,j)
    v.p[0].clouded=links[i][j].clouded
    recordSight(v)
    links[i][j]=links[j][i]={sight:v.sight,clarity:v.clarity,clouded:!!v.p[0].clouded}
  }
  for(let i=0;i<s.p.length;i++)s.p[i].clouded=links[i][s.target[i]].clouded
}

export function switchContact(s:Raid,i:number,request?:number,eventTick=s.tick+1){
  const net=s.network!,a=s.p[i],old=s.target[i]
  if(!a.life)return
  let chosen=old,score=-Infinity
  const keep=s.p[old].life&&net.hold[i]>s.tick
  for(let j=0;j<s.p.length;j++){
    const b=s.p[j]
    if(!b.life||!foe(s,i,j))continue
    if(request===contactId(s.config,j)){
      chosen=j;net.hold[i]=s.requests?Math.max(net.hold[i],s.tick+6):s.tick+6;break
    }
    if(keep)continue
    const tr=net.lines[i][j]
    let value=j===old?.3:0
    if(tr.sight?.tick===s.tick){
      const r=relative(a,b),off=Math.hypot(r.right*Math.cos(a.pitch),r.up)
      value+=10-Math.min(3,r.range/1220)-Math.min(3,off)*.94+(b.life<=28?.4:0)
      if(j===old&&a.lock>0&&off<.53)value+=1
    }else if(tr.sight)value+=1-(s.tick-tr.sight.tick)/240
    if(value>score){score=value;chosen=j}
  }
  if(chosen===old)return
  // Don't let an automatic rescore immediately undo an intercept or a
  // brief loss of sight. Explicit pilot selections always win above.
  if(s.requests)net.hold[i]=s.tick+54
  s.target[i]=chosen;a.lock=0;a.track=undefined;a.clouded=net.lines[i][chosen].clouded
  s.events.push({type:'switch',tick:eventTick,actor:i,target:chosen})
}

function viewPair(s:Raid,i:number,j:number){
  const blue=!!s.sides![i],v=blue?duel(s,i,j):duel(s,j,i),slot=blue?0:1
  const cloud=s.network!.lines[i][j].clouded
  if(v.p[1-slot].clouded!==cloud)v.p[1-slot]={...v.p[1-slot],clouded:cloud}
  for(const q of s.projectiles)if(q.kind==='chaser'&&q.target===i&&!q.passed)v.projectiles.push({...q,owner:blue?1:0})
  return {v,slot} as const
}
export function formationSense(s:Raid,i:number):RaidSense{
  const net=s.network!,c=s.config,side=s.sides![i],self=s.p[i],j=s.target[i]
  const {v,slot}=viewPair(s,i,j),base=sense(v,slot)
  const allies:RaidSense['allies']=[],states:NonNullable<RaidSense['allyStates']>=[],enemies:EnemyView[]=[]
  let allySight:RaidSense['allySight']
  for(let k=0;k<s.p.length;k++){
    const p=s.p[k]
    if(k===i||!p.life)continue
    if(foe(s,i,k)){
      const visible=net.lines[i][k].sight?.tick===s.tick,id=contactId(c,k)
      const from=s.p.findIndex((mate,m)=>m!==i&&mate.life>0&&s.sides![m]===side&&net.lines[m][k].sight?.tick===s.tick)
      const data={x:p.x,y:p.y,z:p.z,vx:p.vx,vy:p.vy,vz:p.vz,speed:p.speed}
      const shared=!visible&&from>=0?{...data,from:wingSlot(c,from),age:0}:undefined
      if(k===j)allySight=shared
      enemies.push({id,kind:'fighter',visible,life:p.life,maxLife:100,
        ...(visible?{...data,...relative(self,p)}:{}),...(shared?{shared}:{})})
    }else{
      const id=wingSlot(c,k),selected=s.target[k],{v:v2,slot:slot2}=viewPair(s,k,selected)
      const risk=inbound(v2,slot2),visible=net.lines[k][selected].sight?.tick===s.tick
      allies.push({...p,id})
      states.push({id,visible,targetId:contactId(c,selected),flares:p.flares,boost:Math.round(p.boost),
        incomingTime:risk?Math.round(risk.time*20)/20:null,underThreat:!!risk&&risk.time<2.2,
        locked:visible&&p.rockets>0&&p.lock>=missiles[p.missile].lock,radio:s.comms?.[k]})
    }
  }
  return {...base,id:wingSlot(c,i),targetId:contactId(c,j),order:net.orders[side],allies,allyStates:states,enemies,allySight,
    ...(s.requests?teamView14(s,i):c.rules==='R13'?{timeLimit:c.limit/60,remainingTime:Math.max(0,c.limit-s.tick)/60}:{}),
    ...(self.tactical15?{sharedTrack:sharedTrack(s,i)}:{}),
    mode:'battle',side:side?'blue':'red',teamSize:side?c.team.length:c.rivals!.length}
}

export function formationOrder(s:Raid,i:number,cmd:RaidInput){
  const net=s.network!,side=s.sides![i]
  if((s.requests?captain14(s,i)===i:wingSlot(s.config,i)===1)&&cmd.order&&cmd.order!==net.orders[side]){
    net.orders[side]=cmd.order
    if(side)s.order=cmd.order
    s.events.push({type:'order',actor:i,target:i,tick:s.tick+1,detail:cmd.order})
  }
}

export function teamResult(s:Raid,expired:boolean){
  const totals=[0,0]
  for(let i=0;i<s.p.length;i++)totals[s.sides![i]]+=Math.max(0,s.p[i].life)
  if(!expired&&totals.every(v=>v>0))return
  // At time, compare the surviving fraction of each side's starting strength.
  const blue=totals[1]*s.config.rivals!.length,red=totals[0]*s.config.team.length
  const winner=blue===red?'draw':blue>red?'team':'boss'
  const reason=(!blue&&!red?'双方全灭':blue&&red?'时限 · 按全队剩余机况比例':'空域肃清')+' · '+
    (winner==='team'?'蓝队胜':winner==='boss'?'红队胜':'平局')
  return {winner,reason} as const
}
