// Consume JSON from aces-review.mjs. Keep the two seats together when
// bootstrapping, and use the same openings for both sides of a comparison.
import {readFileSync} from 'node:fs'
import {jetIds} from '../src/fleet.ts'
import {arenaIds} from '../src/catalog.ts'

const sum = xs => xs.reduce((total,x)=>total+x,0)
const mean = xs => sum(xs)/xs.length
const round = x => +x.toFixed(2)
const won = r => +(r.result==='W')
const pct = xs => (100*mean(xs)).toFixed(1)
const onHome = r => r.test==='matrix' && r.id===r.jet
const byPair = rows => Object.values(Object.groupBy(rows,r=>r.seed))
function interval(pairs) {
  let state=17393
  const draw = () => (state=Math.imul(1664525,state)+1013904223>>>0)/2**32
  const estimates=Array.from({length:10000},()=>{
    let value=0
    for (let i=0;i<pairs.length;i++) value+=pairs[Math.floor(draw()*pairs.length)]
    return value/pairs.length
  }).sort((a,b)=>a-b)
  return [estimates[249],estimates[9749]].map(x=>(100*x).toFixed(1)).join(' … ')
}
function describe(rows) {
  const count = check=>rows.filter(check).length
  const average = fn=>round(mean(rows.map(fn)))
  return {
    n:rows.length,w:count(won),d:count(r=>r.result==='D'),l:count(r=>r.result==='L'),win:pct(rows.map(won)),
    blue:count(r=>!r.side && won(r)),red:count(r=>r.side && won(r)),sec:average(r=>r.tick/60),
    limit:count(r=>r.limit),lossBeforeLimit:count(r=>!r.limit && r.result==='L'),
    quiet:count(r=>r.quiet),contact:count(r=>r.touch),
    crash:count(r=>r.crash),otherCrash:count(r=>r.opponentCrash),early:average(r=>r.early),
    hits:average(r=>r.hits),special:average(r=>r.specialHits),received:average(r=>r.received),
    close:average(r=>r.near/10),flaps:average(r=>r.flap/10),fast:average(r=>r.fast/10)
  }
}
const sets=process.argv.slice(2).map(file=>JSON.parse(readFileSync(file,'utf8')))
const homeGames=new Map(sets.find(q=>q.mode==='matrix')?.rows.filter(onHome)
  .map(r=>[[r.id,r.map,r.seed,r.side].join('/'),r]))
for (const {mode,count,rows,timings} of sets) {
  console.log(mode,rows.length)
  if (mode==='bench') {
    console.table(timings)
    continue
  }
  if (mode==='clips') {
    console.table(rows.map(({id,map,seed,side,tick,hp,other})=>({id,map,seed,side,tick,hp,other})))
    continue
  }
  for (const [key,group] of Object.entries(Object.groupBy(rows,r=>[r.id,r.test,r.jet,r.opponent].join('/')))) {
    const pairs=byPair(group)
    if (pairs.length!==count*arenaIds.length || pairs.some(p=>p.length!==2 || p[0].side===p[1].side))
      throw Error('缺少换边 '+key)
    const result=describe(group)
    if (onHome(group[0])) {
      result.ci=interval(pairs.map(p=>mean(p.map(won))))
      result.maps=arenaIds.map(map=>sum(group.filter(r=>r.map===map).map(won)))
    }
    if (homeGames.size && (mode==='kit'||mode==='plans')) {
      const home=r=>homeGames.get([r.id,r.map,r.seed,r.side].join('/'))
      if (group.every(home)) {
        const delta=byPair(group).map(p=>mean(p.map(r=>won(home(r))-won(r))))
        result.matchedHomeWins=sum(group.map(r=>won(home(r))))
        result.homeMinusTestPP=[pct(delta),interval(delta)]
      }
    }
    console.log(key,JSON.stringify(result))
  }
  for (const id of jetIds) {
    if (mode==='matrix') {
      const index=new Map(rows.filter(r=>r.id===id).map(r=>[[r.jet,r.seed,r.side].join('/'),won(r)]))
      const home=rows.filter(r=>r.id===id && onHome(r))
      for (const jet of jetIds.filter(j=>j!==id)) {
        const delta=byPair(home).map(p=>mean(p.map(r=>won(r)-index.get([jet,r.seed,r.side].join('/')))))
        console.log(id,jet,'difference (pp)',pct(delta),interval(delta))
      }
    }
    if (mode==='league') {
      const games=rows.filter(r=>r.id===id || r.opponent===id)
      const w=games.filter(r=>r.id===id ? won(r) : r.result==='L').length
      const d=games.filter(r=>r.result==='D').length
      console.log(id,'W D L',w,d,games.length-w-d)
    }
  }
}
