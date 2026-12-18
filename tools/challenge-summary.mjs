// Count each flight once and both seats of the league. Reject duplicates,
// half an opening, a changed pilot or a mixture of modes before averaging.
import {readFile} from 'node:fs/promises'
import {HZ} from '../src/core.ts'
import {crew} from '../src/challengers.ts'
import {isDeepStrictEqual} from 'node:util'

const files=process.argv.slice(2)
if(!files.length)throw Error('请提供 challenge-review 导出的 JSON 文件')
const reports=await Promise.all(files.map(async f=>JSON.parse((await readFile(f,'utf8')).replace(/^\uFEFF/,''))))
const {mode}=reports[0]
const cards={},rows=[],seen=new Set(),pair=new Map()
for(const sheet of reports){
  if(!['league','bench','return','showcase'].includes(mode)||sheet.mode!==mode||!sheet.cards||!sheet.rows?.length)
    throw Error('只能汇总同一种非空评测，请检查文件')
  for(const [id,kit] of Object.entries(sheet.cards)){
    if(Object.hasOwn(cards,id)&&!isDeepStrictEqual(cards[id],kit))throw Error('程序或整备不同 '+id)
    cards[id]=kit
  }
  for(const row of sheet.rows){
    const {map,seed,id,opponent,side}=row
    if(![0,1].includes(side)||!Object.hasOwn(sheet.cards,id)||!Object.hasOwn(sheet.cards,opponent)||
        !['W','D','L'].includes(row.result))throw Error('座位、程序或赛果缺失')
    const seats=side?[opponent,id]:[id,opponent]
    const key=JSON.stringify([map,seed,...seats])
    if(seen.has(key))throw Error('重复的对局 '+key)
    seen.add(key)
    const opening=JSON.stringify([map,seed,...seats.sort()])
    pair.set(opening,(pair.get(opening)??0)+1)
    rows.push(row)
  }
}
if(mode!=='showcase')for(const [k,n] of pair)if(n!==2)throw Error('缺少换边对局 '+k)

const count=(r,test)=>r.reduce((n,x)=>n+Number(test(x)),0)
const pct=(a,b)=>b?Math.round(a*1000/b)/10:0
const time=r=>Math.round(count(r,x=>x.tick)/r.length/HZ*10)/10
const keys=(a,b)=>{for(const [k,n] of Object.entries(b))a[k]=(a[k]??0)+n}
const pilots={}
function collect(id,game,result,stats){
  const row=pilots[id]??={games:0,W:0,D:0,L:0,seconds:0,near:0,fast:0,flaps:0,calls:0,limit:0,quiet:0,
    noLaunch:0,high:0,range:0,fired:{},landed:{},damage:{},decoys:{},versus:{}}
  const rival=game.id===id?game.opponent:game.id
  const line=row.versus[rival]??={W:0,D:0,L:0}
  line[result]++
  row.games++
  row[result]++
  row.seconds+=game.tick/HZ
  row.near+=stats.near
  row.fast+=stats.fast
  row.flaps+=stats.flap
  row.calls+=stats.calls
  row.high+=stats.high
  row.range+=stats.range
  row.limit+=Number(game.limit)
  row.quiet+=Number(game.quiet)
  row.noLaunch+=Number(!Object.keys(stats.fired).length)
  keys(row.fired,stats.fired)
  keys(row.landed,stats.landed)
  keys(row.damage,stats.damage)
  if(stats.decoys)keys(row.decoys,stats.decoys)
  if(stats.tactics){
    row.measured=(row.measured??0)+1
    keys(row.tactics??={},stats.tactics)
  }
}
for(const row of rows){
  collect(row.id,row,row.result,row.home)
  if(mode==='league')collect(row.opponent,row,({W:'L',D:'D',L:'W'})[row.result],row.away)
}
function score(list){
  return {
    games:list.length,meanSeconds:time(list),timeLimit:count(list,r=>r.limit),quietEnd:count(list,r=>r.quiet),
    noLoss:count(list,r=>!r.last),contact:count(list,r=>!!r.touch),
    collisionEnd:count(list,r=>r.reason==='空中相撞'),terrain:count(list,r=>r.crash||r.opponentCrash),
    leadChanged:count(list,r=>r.flips>0),longGap:count(list,r=>r.drought>=30*HZ),
    draws:count(list,r=>r.result==='D'),noLaunchSeats:count(list,r=>
      Number(!Object.keys(r.home.fired).length)+Number(mode==='league'&&!Object.keys(r.away.fired).length))
  }
}
const byMap=Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.map)).map(([k,v])=>[k,score(v)]))
const main=stats=>['classic','heavy','stream','laser','pod'].reduce((s,k)=>s+(stats[k]??0),0)
const detail=Object.entries(pilots).map(([id,r])=>{
  const shots=main(r.fired),damage=Object.values(r.damage).reduce((a,b)=>a+b,0)
  const m=r.tactics,mean=x=>Math.round(x*100/r.games)/100
  const tactics=r.measured===r.games?{
    effectiveBy20:mean(m.early),effectiveAfter20:mean(m.late),
    idleTurnSec:mean(m.circling/HZ),tailSec:mean(m.tail/HZ),
    readySamples:m.clear,heldFireSamples:m.withheld,
    warningsEnded:m.episodes,regained:m.regained,withinFive:m.withinFive,
    meanRegainSec:m.regained?Math.round(m.reaction*100/HZ/m.regained)/100:null
  }:undefined
  return {
    id,name:crew[id]?.callsign??id,games:r.games,wins:r.W,draws:r.D,losses:r.L,winPct:pct(r.W,r.games),
    meanSeconds:Math.round(r.seconds/r.games*10)/10,timeLimit:r.limit,quietEnd:r.quiet,noLaunch:r.noLaunch,
    closePct:pct(r.near,r.calls),fastPct:pct(r.fast,r.calls),flapsPct:pct(r.flaps,r.calls),highPct:pct(r.high,r.calls),
    meanGunRange:shots?Math.round(r.range/shots):null,gunPct:pct(main(r.damage),damage),
    fired:r.fired,landed:r.landed,damage:r.damage,decoys:r.decoys,versus:r.versus,tactics
  }
})
console.log(JSON.stringify({mode,summary:score(rows),byMap,cards,pilots:detail},null,2))
