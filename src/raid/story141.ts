import {wargame15} from '../missionHost.ts'
import type {Bearings141} from './bearings141.ts'
import type {Raid,RaidEvent} from './types.ts'
import {blue13,ending13,seat13,verdict13,type Beat13} from './show13Plan.ts'

export type StoryBeat141=Beat13&{fact:string}
export type Moment141={
  kind:'first'|'joint'|'after'|'command'|'turn'|'solo'|'finish'
  title:string,fact:string,tick:number,actor:number,target:number,score:number
  first:number,last:number,orphan?:boolean,beats:StoryBeat141[]
}
export type Story141={title:string,fact:string,moments:Moment141[],beats:StoryBeat141[]}
type Note=Pick<Moment141,'kind'|'title'|'fact'|'tick'|'actor'|'target'|'score'>&{since?:number}
type Loss=RaidEvent&{type:'kill'|'crash'}
type Group={tick:number,lost:Loss[],before:number[],after:number[]}
const loss=(e:RaidEvent):e is Loss=>e.type==='kill'||e.type==='crash'
const side=(blue:boolean)=>blue?'蓝队':'红队'
const strength=(a:number,b:number)=>a+' 对 '+b
const distinct=(a:string[])=>Array.from(new Set(a)).join('，')

// The side of a round and its owner never change. A fireball in the
// same step as the shooter's loss does not prove a posthumous hit.
function casualty(s:Raid,e:Loss,dead:Map<number,number>){
  const who=seat13(s,e.actor),target=seat13(s,e.target)
  if(e.type==='crash')return target+(e.detail==='相撞'?'相撞出局':e.detail==='触地'?'触地出局':'坠毁')
  if(blue13(s,e.actor)===blue13(s,e.target))return who+'误击友机，'+target+'出局'
  return (dead.get(e.actor)??Infinity)<e.tick?who+'出局后，先前的火力击落'+target:who+'击落'+target
}

// No aim, targeting or radio message is evidence of a successful hit.
// A short window proves joint damage, not the directions of the attacks.
function joint(s:Raid,events:RaidEvent[],bearings?:Bearings141){
  const queues=s.p.map(()=>[] as RaidEvent[])
  const best=new Map<number,{e:RaidEvent,start:number,actors:number[],total:number,angle:number}>()
  for(const e of events){
    if(e.type!=='hit'||!Number.isFinite(e.value)||(e.value??0)<=0||blue13(s,e.actor)===blue13(s,e.target))continue
    const q=queues[e.target]
    while(q.length&&e.tick-q[0].tick>240)q.shift()
    q.push(e)
    const actors=Array.from(new Set(q.map(h=>h.actor)))
    if(actors.length<2)continue
    const total=q.reduce((n,h)=>n+h.value!,0)
    if(total>(best.get(e.target)?.total??0))best.set(e.target,{e,start:q[0].tick,actors,total,angle:bearings?.crossing(q)??0})
  }
  return [...best.values()].sort((a,b)=>b.total-a.total).slice(0,2)
}

// One cut can cover adjacent losses. Preserve both facts and their impact
// times, never use a future knockout as a cut point in an ongoing match.
function compose(shots:StoryBeat141[]){
  const beats:StoryBeat141[]=[]
  for(const next of shots.sort((a,b)=>a.tick-b.tick||a.score-b.score)){
    const last=beats.at(-1)
    if(last&&next.tick-last.tick<=60&&(next.tick-last.tick<=1||next.last-last.first<=360)){
      const both=(last.kind==='kill'||last.kind==='crash')&&(next.kind==='kill'||next.kind==='crash')
      // A verified terminal camera must survive a merge regardless of
      // the previous clip's weight, including a timeout with a late hit.
      const main=next.terminal||!last.terminal&&next.score>=last.score?next:last
      beats[beats.length-1]={...main,first:Math.min(last.first,next.first),last:Math.max(last.last,next.last),
        name:both?'接连出局':main.name,fact:distinct([last.fact,next.fact])}
      continue
    }
    if(last&&last.last>=next.first){
      last.last=Math.min(last.last,Math.floor((last.tick+next.tick)/2))
      next.first=Math.max(next.first,last.last+1)
    }
    beats.push(next)
  }
  return beats
}

// s is the verified final frame, not the current replay cursor. Rebuild
// two simultaneous losses as one transition, even if their event order differs.
export function story141(s:Raid,events:readonly RaidEvent[],bearings?:Bearings141):Story141|undefined{
  if(!s.config.rivals)return
  const sorted=events.filter(e=>Number.isInteger(e.tick)&&e.tick>0&&e.tick<=s.tick&&
    Number.isInteger(e.actor)&&Number.isInteger(e.target)&&s.p[e.actor]&&s.p[e.target])
    .sort((a,b)=>a.tick-b.tick)
  const final=ending13(s,sorted)
  if(!final)return
  const name=(id:number)=>seat13(s,id)
  const blue=(id:number)=>blue13(s,id)
  const team=(ids:number[],b:boolean)=>ids.filter(i=>blue(i)===b)
  const seats=s.p.map((_,i)=>i)
  const dead=new Map<number,number>(),groups:Group[]=[]
  let live=seats
  for(const e of sorted){
    if(!loss(e)||dead.has(e.target)||s.p[e.target].life>0)continue
    dead.set(e.target,e.tick)
    if(groups.at(-1)?.tick!==e.tick)groups.push({tick:e.tick,lost:[],before:live,after:live})
    const g=groups.at(-1)!
    g.lost.push(e)
    g.after=live=live.filter(i=>i!==e.target)
  }
  // Incomplete logs may still have a legitimate verdict, but cannot
  // establish historical force ratios or a claim of recovery.
  const complete=live.every(i=>s.p[i].life>0)
  const notes:Note[]=[],shots:StoryBeat141[]=[]
  const note=(kind:Note['kind'],title:string,fact:string,e:Pick<RaidEvent,'actor'|'target'|'tick'>,score:number,since?:number)=>
    notes.push({kind,title,fact,actor:e.actor,target:e.target,tick:e.tick,score,since})
  const add=(e:RaidEvent,title:string,fact:string,score:number,first=e.tick-152)=>{
    const orphan=(dead.get(e.actor)??Infinity)<e.tick
    shots.push({tick:e.tick,first:Math.max(0,first),last:Math.min(s.tick,e.tick+(wargame15?(e.type==='kill'||e.type==='crash'?40:48):38)),actor:e.actor,target:e.target,
      kind:e.type,name:title,fact,score,...orphan?{orphan:true}:{}})
  }
  let title=verdict13(s),fact=title
  const winner=s.winner==='team'
  const won=s.winner!=='draw'
  const force=(ids:number[])=>[team(ids,winner).length,team(ids,!winner).length] as const
  let worst=seats,lowTick=0
  const lossText=(g:Group)=>g.lost.map(e=>casualty(s,e,dead)).join(g.lost.length>1?'，同时':'')
  for(const [index,g] of groups.entries()){
    const first=g.lost[0],what=lossText(g)
    const multi=g.lost.length>1
    const [n,m]=force(g.after),[p,q]=force(worst)
    if(n&&m&&(m-n>q-p||m>n&&m-n===q-p&&n<p)){worst=g.after;lowTick=g.tick}
    let label=multi?'同时出局':index===0?'首架出局':first.type==='crash'?'坠毁':'击落'
    let description=what
    if(g.tick!==s.tick){
      if(!index&&complete)note('first',label,what,first,91)
      if(complete&&n&&m){
        const [a,b]=force(g.before)
        const trailing=a<b?winner:a>b?!winner:undefined
        if(trailing!==undefined){
          const [before,other,now,remaining]=trailing===winner?[a,b,n,m]:[b,a,m,n]
          if(now-remaining>before-other){
            label=now===remaining?'人数追平':now>remaining?'人数反超':'缩小差距'
            const text=side(trailing)+'从 '+strength(before,other)+' 追至 '+strength(now,remaining)
            note('turn',label,what+'，'+text,first,now>=remaining?99:92)
            if(now===remaining)description+='，双方各剩 '+now+' 架'
          }
        }
      }
    }
    if(complete&&(s.config.rules==='R14'||s.config.rules==='R15'||s.config.rules==='R15B'||s.config.rules==='R15C')){
      for(const x of sorted)if(x.tick===g.tick&&x.type==='command'&&blue(x.actor)===blue(x.target)&&
        team(g.before,blue(x.target))[0]===x.target&&team(g.after,blue(x.actor))[0]===x.actor){
        note('command','指挥交接',name(x.target)+'出局，'+name(x.actor)+'接任长机',x,95)
        description+='，'+name(x.actor)+'接任长机'
        if(label==='击落'||label==='坠毁')label='指挥交接'
      }
    }
    if(g.tick!==s.tick){
      add(first,label,description,100)
      if(multi)shots.at(-1)!.kind='decision'
    }
  }

  // A duel has no formation losses before the finish. Retain both
  // pilots' first effective hits instead of offering the kill twice.
  if(seats.length===2){
    const seen=new Set<number>()
    for(const hit of sorted){
      if(hit.type!=='hit'||!(hit.value!>0)||hit.actor===hit.target||seen.has(hit.actor))continue
      seen.add(hit.actor)
      if(hit.tick>=final.first)continue
      const label=seen.size===1?'首次命中':'还击命中'
      const text=name(hit.actor)+'命中'+name(hit.target)+'，造成 '+Number(hit.value!.toFixed(1))+' 点伤害'
      add(hit,label,text,70)
      note('first',label,text,hit,70)
    }
  }
  const end=groups.find(g=>g.tick===s.tick)
  const result=verdict13(s)
  const timed=s.tick>=s.config.limit&&team(live,true).length&&team(live,false).length
  const close=(end?lossText(end)+'，':'')+(timed?'时限已到，':'')+result
  const finalKill=blue(final.actor)===blue(final.target)?'终场误击':'最后击落'
  shots.push({...final,fact:close})
  note('finish',final.kind==='decision'?'终场判定':final.kind==='kill'?finalKill:'终场出局',close,final,120)

  // Attach short evidence to an existing impact if it fits. Otherwise
  // keep a separate shot; never stretch a clip across a quiet minute.
  function impact(e:RaidEvent,label:string,text:string,score:number,start:number){
    const shot=shots.find(b=>(b.target===e.target||b.terminal&&b.tick===e.tick)&&b.tick>=e.tick&&b.tick-start<=280)
    if(shot){
      shot.first=Math.min(shot.first,Math.max(0,start-24))
      if(!shot.fact.includes(text))shot.fact=distinct([text,shot.fact])
    }else add(e,label,text,score,Math.max(0,Math.min(start-24,e.tick-90)))
  }
  for(const {e,actors,total,start,angle} of joint(s,sorted,bearings)){
    const label=angle?'交叉火力':'多机合击'
    const text=actors.map(name).join('、')+'在 4 秒内命中'+name(e.target)+'，合计造成 '+Number(total.toFixed(1))+' 点伤害'+
      (angle?'，交叉火力夹角 '+angle+'°':'')
    note('joint',label,text,e,84)
    impact(e,label,text,84,start)
  }
  const used=new Set<string>()
  for(const e of sorted){
    if(!(e.type==='hit'&&(e.value??0)>0||e.type==='kill')||(dead.get(e.actor)??Infinity)>=e.tick)continue
    const key=e.actor+'-'+e.target
    if(used.has(key))continue
    used.add(key)
    const killed=dead.get(e.target)===e.tick&&sorted.some(x=>x.tick===e.tick&&x.type==='kill'&&x.actor===e.actor&&x.target===e.target)
    const verb=blue(e.actor)===blue(e.target)?'误中友机':killed?'击落':'命中'
    const text=name(e.actor)+'出局后，先前的火力'+verb+name(e.target)
    note('after','出局后命中',text,e,98)
    impact(e,'出局后命中',text,105,e.tick)
  }

  const [own,other]=force(worst)
  const survivors=team(live,winner)
  if(complete&&won&&survivors.length&&own<other){
    const solo=own===1
    const id=survivors[0],who=solo?name(id):side(winner)
    title=solo&&lowTick?'孤机逆转':lowTick?'逆转取胜':'以少胜多'
    const victims=groups.filter(g=>g.tick>lowTick).flatMap(g=>g.lost)
      .filter(x=>x.type==='kill'&&x.actor===id&&blue(x.target)!==winner)
    const streak=solo&&victims.length>1?'，先后击落'+victims.map(x=>name(x.target)).join('、'):''
    fact=who+'一度 '+strength(own,other)+streak+'，'+result
    const start=lowTick||groups[0]?.tick||s.tick
    note(solo?'solo':'turn',title,fact,{tick:start,actor:id,target:team(worst,!winner)[0]},110,start)
  }else if(end)fact=lossText(end)
  const beats=compose(shots)
  const moments:Moment141[]=[]
  for(const {since,...x} of notes.sort((a,b)=>a.tick-b.tick||b.score-a.score)){
    const parts=beats.filter(b=>since!==undefined?b.last>=since:b.first<=x.tick&&x.tick<=b.last)
    if(!parts.length)continue
    moments.push({...x,first:parts[0].first,last:parts.at(-1)!.last,beats:parts,
      ...((dead.get(x.actor)??Infinity)<x.tick?{orphan:true as const}:{})})
  }
  return {title,fact,moments,beats}
}
