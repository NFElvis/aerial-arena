import type {Spotlight} from './cupMoments.ts'
import {arenaIds,type Arena} from './catalog.ts'
import type {Slot} from './core.ts'
import {randomDraw,type Card,type Decision} from './contest.ts'
import {sides,type Pair} from './contestRules.ts'
import {standings,type Leg} from './contestSeries.ts'

export const fieldLimit=16
export type Format='league'|'knockout'
export type Flight=Leg&{aborts:string[],decision?:Decision,pick?:Spotlight}
export type Tie={round:number,index:number,seats:Pair<number|null>,map:Arena,games:Flight[],lot:Slot}
export type Cup={
  id:string,created:number,build:string,format:Format,venue:Arena|'rotation',players:Card[],
  rounds:Tie[][],revision:number,pilotTools?:'aa06'
}
export const ties=(cup:Cup)=>cup.rounds.flat()
const airborne=(t:Tie)=>t.seats[0]!==null&&t.seats[1]!==null
export const tally=(t:Tie)=>standings(t.games)
export const complete=(t:Tie)=>!airborne(t)||t.games.every(g=>!!g.decision)
export const upcoming=(cup:Cup)=>ties(cup).find(t=>!complete(t))
export const tapeId=(cup:Cup,t:Tie,g:Flight)=>[cup.id,t.round,t.index,g.draw,g.swap].join('.')
export const roundName=(cup:Cup,r:number)=>{
  if(cup.format==='league')return '第 '+(r+1)+' 轮'
  const n=cup.rounds[r].length
  return n===1?'决赛':n===2?'半决赛':n*2+' 强'
}
export function fieldError(cards:Card[],next:Card){
  if(cards.some(c=>c.sha256===next.sha256))return '文件已经参赛'
  if(cards.some(c=>c.identity===next.identity))return '选手身份重复'
  if(cards.some(c=>c.callsign.normalize()===next.callsign.normalize()))return '呼号重复，请先改名'
  return cards.length>=fieldLimit?'本届最多 '+fieldLimit+' 人':''
}

// Draw before play. A coin for an unresolved knockout belongs to the fixture,
// so pausing, a worker failure or reopening the page never rerolls it.
function shuffled<T>(items:T[]){
  const a=items.slice()
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1))
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
function addPair(t:Tie){
  const draw=randomDraw()
  for(const swap of sides)t.games.push({map:t.map,draw,swap,aborts:[]})
}
function appendRound(cup:Cup,pairs:Pair<number|null>[]){
  const round=cup.rounds.length
  const map=cup.venue==='rotation'?arenaIds[round%arenaIds.length]:cup.venue
  cup.rounds.push(pairs.map((seats,index)=>{
    const lot=(crypto.getRandomValues(new Uint8Array(1))[0]&1) as Slot
    const t:Tie={seats,round,index,map,games:[],lot}
    if(airborne(t))addPair(t)
    return t
  }))
}
export function createCup(cards:Card[],format:Format,venue:Cup['venue'],build:string):Cup{
  if(cards.length<2)throw Error('至少需要两位选手')
  cards.forEach((card,i)=>{
    const error=fieldError(cards.slice(0,i),card)
    if(error)throw Error(card.callsign+' · '+error)
  })
  const cup:Cup={id:randomDraw(),created:Date.now(),build,format,venue,players:cards,rounds:[],revision:0,pilotTools:'aa06'}
  const draw=shuffled(cards.map((_,i)=>i))
  if(format==='league'){
    // Keep one slot fixed and rotate the rest. Null is a rest, not a win.
    const ring:(number|null)[]=[...draw]
    if(ring.length%2)ring.push(null)
    for(let r=0;r<ring.length-1;r++){
      const pairs:Pair<number|null>[]=[]
      for(let i=0;i<ring.length/2;i++){
        const a=ring[i],b=ring[ring.length-1-i]
        if(a!==null&&b!==null)pairs.push([a,b])
      }
      appendRound(cup,pairs)
      ring.splice(1,0,ring.pop()!)
    }
  }else{
    const size=2**Math.ceil(Math.log2(draw.length))
    const pairs:Pair<number|null>[]=[]
    for(let i=0;i<size/2;i++)pairs.push([draw[i],draw[size-1-i]??null])
    appendRound(cup,shuffled(pairs))
  }
  return cup
}

// The health margin only includes games completed under flight rules.
// Disqualification must not reward an aircraft which never even took off.
function margin(t:Tie){
  let delta=0
  for(const {decision:d,swap} of t.games)if(d&&!d.failures.length)
    delta+=d.score.life[swap]-d.score.life[1-swap]
  return delta
}
export function resolution(t:Tie):{winner:number|null,reason:string}{
  if(!airborne(t))return {winner:t.seats[0]??t.seats[1],reason:t.seats.some(s=>s!==null)?'轮空晋级':'空位'}
  if(!complete(t))return {winner:null,reason:'待决'}
  const {players:[a,b],scored}=tally(t)
  if(a.penalties===scored&&b.penalties===scored)return {winner:null,reason:'双方均违规出局'}
  for(const [difference,reason] of [[a.points-b.points,'积分胜出'],[b.penalties-a.penalties,'违规较少'],[margin(t),'净机况领先']] as const)
    if(difference)return {winner:t.seats[difference>0?0:1],reason}
  return {winner:t.seats[t.lot],reason:'同分同机况 · 赛前抽签'}
}

// One decision is the smallest durable unit. Standings, however, only count
// BOTH seats together. A technical abort never enters this function.
export function settle(cup:Cup,t:Tie,g:Flight,decision:Decision){
  if(upcoming(cup)!==t||t.games.find(x=>!x.decision)!==g)throw Error('对阵已变更，无法重复计分')
  g.decision=decision
  cup.revision++
  if(cup.format!=='knockout'||!complete(t))return
  const {players:[a,b]}=tally(t)
  if(t.games.length===2&&a.points===b.points&&!(a.penalties===2&&b.penalties===2)){
    addPair(t)
    return
  }
  // Double faults can leave an entire later round empty.
  let round=cup.rounds.at(-1)!
  while(round.length>1&&round.every(complete)){
    const pairs:Pair<number|null>[]=[]
    for(let i=0;i<round.length;i+=2)pairs.push([resolution(round[i]).winner,resolution(round[i+1]).winner])
    appendRound(cup,pairs)
    round=cup.rounds.at(-1)!
  }
}
export function table(cup:Cup){
  const rows=cup.players.map((_,id)=>({id,rank:0,played:0,points:0,wins:0,draws:0,losses:0,penalties:0,delta:0}))
  for(const t of ties(cup)){
    if(!airborne(t)||!complete(t))continue
    const result=tally(t),difference=margin(t)
    for(const s of sides){
      const row=rows[t.seats[s]!],p=result.players[s]
      row.played+=result.scored
      row.delta+=s?-difference:difference
      for(const k of ['points','wins','draws','losses','penalties'] as const)row[k]+=p[k]
    }
  }
  type Rank=typeof rows[number]
  const compare=(a:Rank,b:Rank)=>b.points-a.points||a.penalties-b.penalties||b.wins-a.wins||b.delta-a.delta
  rows.sort(compare)
  for(let i=0;i<rows.length;i++)rows[i].rank=i&&compare(rows[i-1],rows[i])===0?rows[i-1].rank:i+1
  return rows
}
export function champions(cup:Cup){
  if(upcoming(cup))return []
  if(cup.format==='league')return table(cup).filter(r=>r.rank===1&&r.penalties<r.played).map(r=>r.id)
  const winner=resolution(cup.rounds.at(-1)![0]).winner
  return winner===null?[]:[winner]
}
export function titleReason(cup:Cup){
  if(upcoming(cup))return ''
  if(cup.format==='knockout')return resolution(cup.rounds.at(-1)![0]).reason
  const [a,b]=table(cup)
  if(a.penalties===a.played)return '无有效成绩'
  if(a.points!==b.points)return '积分第一 · '+a.points+' 分'
  const tie='同积 '+a.points+' 分 · '
  if(a.penalties!==b.penalties)return tie+'违规更少'
  if(a.wins!==b.wins)return tie+'胜场更多'
  if(a.delta!==b.delta)return tie+'净机况领先 '+(a.delta-b.delta)+' 点'
  return tie+'全部指标相同'
}
export function progress(cup:Cup){
  const list=ties(cup)
  const done=list.filter(t=>airborne(t)&&complete(t)).length
  const total=cup.format==='league'?list.length:upcoming(cup)?cup.players.length-1:done
  const games=list.flatMap(t=>t.games).filter(g=>g.decision).length
  return {total,done,games}
}
export function report(cup:Cup){
  return {event:cup,ranking:table(cup),titleReason:titleReason(cup),champions:champions(cup).map(id=>cup.players[id].callsign),
    fixtures:ties(cup).map(t=>({round:t.round+1,match:t.index+1,map:t.map,
      names:t.seats.map(s=>s===null?null:cup.players[s].callsign),points:tally(t).players.map(p=>p.points),
      ...(cup.format==='knockout'&&complete(t)?resolution(t):{})}))}
}
