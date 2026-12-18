// Host-side diagnostic, adapted from NFElvis/aerial-arena#17 by renellis-dev (claude/yaozi).
// Uses the current referee. No archives, player files or private draws are written.
// node tools/sweep.mjs examples/challengers/yaozi.pilot.js [ace:post ...] --seeds=2
import {basename} from 'node:path'
import {arenaIds} from '../src/catalog.ts'
import {roster} from '../src/challengers.ts'
import {digest,runContest} from '../src/contest.ts'
import {edition,rulesId} from '../src/contestRules.ts'
import {entrant} from './referee.mjs'

const usage='node tools/sweep.mjs 飞行员.pilot.js [ace:post 其他.pilot.js] [--maps=all] [--seeds=2] [--base=公开编号]'
function parse(args){
  const flags=new Map(), names=[]
  for(const a of args){
    if(!a.startsWith('--')){names.push(a);continue}
    const opt=/^--(maps|seeds|base)=(.+)$/.exec(a)
    if(!opt||flags.has(opt[1]))throw Error(usage)
    flags.set(opt[1],opt[2])
  }
  const [mine,...rivals]=names
  if(!mine)throw Error(usage)
  if(!rivals.length)rivals.push(...roster.map(id=>'ace:'+id))
  const seeds=Number(flags.get('seeds')??2), base=flags.get('base')??'open-review-325a'
  const list=flags.get('maps')??'all', maps=list==='all'?arenaIds:list.split(',')
  if(!Number.isSafeInteger(seeds)||seeds<1||seeds*maps.length>5000)throw Error('每位对手须有 1 到 5000 组换座开局')
  if(!maps.every(m=>arenaIds.includes(m))||new Set(maps).size!==maps.length)throw Error('地图无效或重复')
  return {mine,rivals,seeds,base,maps}
}

const stats=()=>({w:0,d:0,l:0,points:0,penalties:0,rivalPenalties:0})
function count(out,result,seat){
  const {score,failures}=result
  const outcome=score.verdict==='doubleFault'?'l':score.winner===2?'d':score.winner===seat?'w':'l'
  out[outcome]++
  out.points+=score.points[seat]
  for(const f of failures){
    if(f.seat===seat)out.penalties++
    else out.rivalPenalties++
  }
}
export async function sweep(args){
  const {mine,rivals,seeds,base,maps}=parse(args)
  const [me,...others]=await Promise.all([mine,...rivals].map(entrant))
  const results=[]
  for(const [index,them] of others.entries()){
    const all=stats(),perMap={}
    for(const map of maps){
      const local=perMap[map]=stats()
      for(let k=0;k<seeds;k++){
        const draw=(await digest(base+'/'+k+'/'+map)).slice(0,32)
        for(const seat of [0,1]){
          const result=await runContest(seat?[them,me]:[me,them],map,draw)
          count(all,result,seat);count(local,result,seat)
        }
      }
    }
    results.push({rival:basename(rivals[index]),callsign:them.card.callsign,sha256:them.card.sha256,...all,perMap})
  }
  return {edition,rulesId,pilot:me.card.callsign,sha256:me.card.sha256,seeds,base,maps,
    games:results.map(r=>r.w+r.d+r.l),results}
}

if(import.meta.main)sweep(process.argv.slice(2)).then(report=>console.log(JSON.stringify(report,null,2)))
  .catch(e=>{console.error(e.message);process.exitCode=1})
