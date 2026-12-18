import {spotlight} from './cupMoments.ts'
import type {Entry} from './contest.ts'
import {playLeg,seats,type Leg} from './contestSeries.ts'
import type {Pair} from './contestRules.ts'
import type {Sortie} from './sortie.ts'
import {upcoming,tapeId,settle,type Cup} from './tournament.ts'
import {packFilm,type CupArchive} from './cupArchive.ts'

type Referee=(players:Pair<Entry>,leg:Leg,signal:AbortSignal,progress:(tick:number)=>void)=>Promise<Sortie>

// Work on a copy. If the archive is full or a worker is interrupted, the
// public bracket still points to the very same unscored draw and seat.
export async function nextFlight(archive:CupArchive,pilots:Map<string,Entry>,referee:Referee,
  signal:AbortSignal,progress:(tick:number)=>void){
  const cup:Cup=structuredClone(archive.current!)
  const match=upcoming(cup)
  if(!match)throw Error('赛事已结束')
  const g=match.games.find(row=>!row.decision)!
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
  const id=tapeId(cup,match,g),film=await packFilm(r)
  signal.throwIfAborted()
  g.aborts=attempt.aborts
  g.pick=spotlight(r)
  settle(cup,match,g,r.decision)
  await archive.save(cup,{id,film})
  return match
}
