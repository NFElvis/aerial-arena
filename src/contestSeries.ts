import {digest,randomDraw,validDraw,type Entry,type Decision} from './contest.ts'
import {sides,LIMIT,HZ,type Pair} from './contestRules.ts'
import {type Arena} from './catalog.ts'
import type {Slot} from './core.ts'
import type {Sortie} from './sortie.ts'

export type Leg={map:Arena,draw:string,swap:Slot}
export type Row=Leg&{aborts:string[],decision?:Decision}
export type Played<T=Sortie>=Leg&{aborts:string[],record?:T}
export const seats=(pair:Pair<Entry>,swap:Slot):Pair<Entry>=>swap?[pair[1],pair[0]]:pair

// Generate fresh paired fixtures by default. A private key lets an organiser
// compare new versions on the very same schedule without publishing it early.
export async function schedule(maps:readonly Arena[],pairs:number,key=randomDraw()){
  if(!validDraw(key)||pairs<=0||!Number.isSafeInteger(pairs)||!maps.length)throw Error('赛程参数不完整')
  const legs:Leg[]=[]
  for(const map of maps)for(let n=0;n<pairs;n++){
    const draw=(await digest('arena/'+key+'/'+map+'/'+n)).slice(0,32)
    for(const swap of sides)legs.push({map,draw,swap})
  }
  return legs
}
export async function playLeg<T>(leg:Leg,judge:()=>Promise<T>,signal?:AbortSignal):Promise<Played<T>>{
  const aborts:string[]=[]
  // A host timeout is never a pilot forfeit. One retry, new VMs, same draw.
  for(let i=0;i<2;i++){
    signal?.throwIfAborted()
    try{return {...leg,aborts,record:await judge()}}
    catch(e){
      signal?.throwIfAborted()
      aborts.push(e instanceof Error?e.message.slice(0,180):'裁判环境中止')
    }
  }
  return {...leg,aborts}
}

const totals=()=>({points:0,wins:0,draws:0,losses:0,penalties:0})
export function standings(rows:Row[]){
  const players:Pair<ReturnType<typeof totals>>=[totals(),totals()]
  let scored=0,pending=0,aborts=0,contact=0,timed=0,quiet=0,untouched=0,extra=0
  // Do not award half a pair when only the favourable seat completed.
  const pairs=new Map<string,Row[]>()
  for(const row of rows){
    aborts+=row.aborts.length
    if(!row.decision)pending++
    const id=row.map+'-'+row.draw
    if(!pairs.has(id))pairs.set(id,[])
    pairs.get(id)!.push(row)
  }
  for(const pair of pairs.values()){
    if(pair.length!==2||pair[0].swap===pair[1].swap||pair.some(r=>!r.decision))continue
    for(const row of pair){
      const d=row.decision!,r=d.score
      scored++
      if(d.contact)contact++
      if(r.tick>=LIMIT)timed++
      if(r.tick-d.lastDamage>=30*HZ)quiet++
      if(r.end>LIMIT)extra++
      if(r.verdict==='untouched')untouched++
      for(const seat of sides){
        const p=players[seat^row.swap]
        p.points+=r.points[seat]
        if(d.failures.some(f=>f.seat===seat))p.penalties++
        if(r.verdict==='doubleFault')p.losses++
        else if(r.winner===2)p.draws++
        else if(r.winner===seat)p.wins++
        else p.losses++
      }
    }
  }
  return {players,scored,pending,aborts,contact,timed,quiet,untouched,extra}
}
