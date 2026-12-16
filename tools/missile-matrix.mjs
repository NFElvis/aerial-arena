// Head-to-head missile balance. Both seats fly the same jet with the same pilot
// skill; only the missile differs. Each pair plays every map, both skills,
// `games` per map with sides swapped every second game (tools/duel.mjs).
// Win rate counts a draw as half. Deterministic: same flags, same table.
// Usage: node tools/missile-matrix.mjs [--missiles=standard,swift,horizon,comet]
//        [--games=24] [--skills=hunter,ace] [--maps=all] [--jobs=N] [--out=file.json]
import {execFile} from 'node:child_process'
import {promisify,parseArgs} from 'node:util'
import {availableParallelism} from 'node:os'
import {writeFile} from 'node:fs/promises'
import {arenaIds,missileIds,missiles} from '../src/catalog.ts'

const {values:o}=parseArgs({options:{
  missiles:{type:'string',default:missileIds.join(',')},games:{type:'string',default:'24'},
  skills:{type:'string',default:'hunter,ace'},maps:{type:'string',default:'all'},
  jobs:{type:'string',default:String(Math.max(1,availableParallelism()-2))},out:{type:'string'}
}})
const ms=o.missiles.split(','),skills=o.skills.split(','),maps=o.maps==='all'?arenaIds:o.maps.split(',')
for(const m of ms)if(!missileIds.includes(m))throw Error('Unknown missile '+m)
const pairs=ms.flatMap((a,i)=>ms.slice(i+1).map(b=>[a,b]))
const jobs=pairs.flatMap(([a,b])=>skills.flatMap(s=>maps.map(m=>({a,b,s,m}))))
const run=promisify(execFile),res=[]
let next=0
await Promise.all(Array.from({length:Math.min(+o.jobs,jobs.length)},async()=>{
  while(next<jobs.length){
    const j=jobs[next++]
    const {stdout}=await run(process.execPath,['tools/duel.mjs',j.s,j.s,o.games,'--physics=realistic',
      '--map='+j.m,'--missile='+j.a,'--red_missile='+j.b],{maxBuffer:1<<24})
    const r=JSON.parse(stdout)
    res.push({...j,wins:r.wins,draws:r.draws,missileStats:r.missileStats??null})
  }
}))
const rate={}
for(const m of ms)rate[m]={}
for(const [a,b] of pairs){
  const g=res.filter(r=>r.a===a&&r.b===b)
  const [x,y,d]=[g.reduce((s,r)=>s+r.wins[0],0),g.reduce((s,r)=>s+r.wins[1],0),g.reduce((s,r)=>s+r.draws,0)]
  rate[a][b]=(x+d/2)/(x+y+d);rate[b][a]=(y+d/2)/(x+y+d)
}
const name=m=>missiles[m].name
console.log(`对位胜率（行对列）· ${skills.join('/')} · ${maps.length} 图 × ${o.games} 局 · 平局计半`)
console.log('      '+ms.map(name).join('   ')+'   总胜率')
let worst=0
for(const m of ms){
  const v=ms.filter(x=>x!==m).map(x=>rate[m][x])
  worst=Math.max(worst,...v.map(x=>Math.abs(x-.5)))
  console.log(name(m)+'  '+ms.map(x=>x===m?'  -  ':(100*rate[m][x]).toFixed(0).padStart(4)+'%').join(' ')+
    (100*v.reduce((s,x)=>s+x,0)/v.length).toFixed(1).padStart(8)+'%')
}
console.log(`最偏对位离 50% 差 ${(100*worst).toFixed(1)} 个百分点`)
if(o.out)await writeFile(o.out,JSON.stringify({missiles:ms,skills,maps,games:+o.games,rate,results:res},null,1)+'\n')
