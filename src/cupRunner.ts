import type {Entry} from './contest.ts'
import {playLeg,seats,type Leg} from './contestSeries.ts'
import type {Pair} from './contestRules.ts'
import type {Sortie} from './sortie.ts'
import {ties,upcoming,tapeId,settle,type Cup,type Tie,type Flight} from './tournament.ts'
import {prepareFilm,type CupFilm,type CupArchive} from './cupArchive.ts'

type Progress=(tick:number)=>void
type Referee=(players:Pair<Entry>,leg:Leg,signal:AbortSignal,progress:Progress)=>Promise<Sortie|CupFilm>

export function cupWorkers(cores:number,memoryGB=4){
  // Leave space for rendering and compression. Each in-flight game owns
  // an isolated Worker and two QuickJS contexts, even on a rematch.
  return Math.max(1,Math.min(12,cores-1,Math.floor(memoryGB*2)))
}

async function prepare(cup:Cup,match:Tie,g:Flight,pilots:Map<string,Entry>,referee:Referee,
  signal:AbortSignal,progress:Progress){
  const pair=match.seats.map(index=>{
    const card=cup.players[index!],pilot=pilots.get(card.sha256)
    if(!pilot||pilot.card.sha256!==card.sha256)throw Error('请重新导入 '+card.callsign+' 的原文件')
    return pilot
  }) as Pair<Entry>
  const order=seats(pair,g.swap)
  const attempt=await playLeg(g,()=>referee(order,g,signal,progress),signal)
  signal.throwIfAborted()
  const r=attempt.record
  if(!r)throw Error('裁判已重试一次，仍未完成。原开局保留，可继续比赛。'+attempt.aborts.at(-1))
  if(r.fixture.draw!==g.draw||r.fixture.map!==g.map||order.some((p,i)=>p.card.sha256!==r.fixture.players[i].sha256))
    throw Error('录像与当前座次不符，已暂停')
  const {film,pick,decision}='film' in r?r:await prepareFilm(r)
  return {film,aborts:attempt.aborts,pick,decision}
}

type Prepared=Awaited<ReturnType<typeof prepare>>
type Job={tick:number,show?:Progress,result:Promise<Prepared|{error:unknown}>}

// Only launch already drawn legs. In a knockout, settle() can insert an
// extra pair ahead of work in flight. Re-read the head after every commit.
// Completed records are compressed immediately and never score out of order.
export function flightQueue(archive:CupArchive,pilots:Map<string,Entry>,referee:Referee,
  signal:AbortSignal,width:number,one=false){
  const pending=new Map<string,Job>()
  const event=archive.current!.id
  if(!Number.isInteger(width)||width<1||width>12)throw Error('赛程并行数无效')
  let writing=false,active=0
  function fill(source:Cup){
    const head=upcoming(source)
    if(!head||signal.aborted||source.id!==event)return
    // Keep a short queue of finished films behind a long-running game.
    // Never prefetch another pairing when the user requested just one.
    const limit=one||width===1||source.format==='knockout'?width:2*width
    for(const match of one?[head]:ties(source)){
      for(const g of match.games){
        if(active>=width||pending.size>=limit)return
        if(g.decision)continue
        const id=tapeId(source,match,g)
        if(pending.has(id))continue
        active++
        const notify=(tick:number)=>{job.tick=tick;job.show?.(tick)}
        const job:Job={tick:0,result:Promise.resolve().then(()=>
          prepare(source,match,g,pilots,referee,signal,notify)).catch(error=>({error})).finally(()=>{
            active--
            if(archive.current)fill(archive.current)
          })}
        pending.set(id,job)
      }
    }
  }
  return async function next(progress:Progress){
    signal.throwIfAborted()
    const source=archive.current!,head=upcoming(source)
    if(!head)throw Error('赛事已结束')
    if(source.id!==event||writing)throw Error('赛程已变更，请重新开始计算')
    writing=true
    try{
      fill(source)
      const id=tapeId(source,head,head.games.find(g=>!g.decision)!)
      const job=pending.get(id)!
      job.show=progress
      if(job.tick)progress(job.tick)
      const data=await job.result
      signal.throwIfAborted()
      if('error' in data)throw data.error
      if(archive.current!==source)throw Error('赛程已变更，请重新开始计算')

      // Save the film and score as one transaction. Failure leaves this
      // exact draw and seat at the head of the public bracket.
      const cup=structuredClone(source)
      const match=upcoming(cup)!,g=match.games.find(row=>!row.decision)!
      g.aborts=data.aborts
      g.pick=data.pick
      settle(cup,match,g,data.decision)
      await archive.save(cup,{id,film:data.film})
      pending.delete(id)
      return match
    }finally{writing=false}
  }
}

export function nextFlight(archive:CupArchive,pilots:Map<string,Entry>,referee:Referee,
  signal:AbortSignal,progress:Progress){
  return flightQueue(archive,pilots,referee,signal,1)(progress)
}
