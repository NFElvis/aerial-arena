// Head-to-head gun balance. Both seats fly the same jet with the same missile
// and pilot skill; only the gun differs. Each pair plays every map, both skills,
// `games` per map with sides swapped every second game (tools/duel.mjs).
// Win rate counts a draw as half. Deterministic: same flags, same table.
// Usage: node tools/gun-matrix.mjs [--guns=classic,stream,heavy,laser]
//        [--missile=standard] [--games=24] [--skills=hunter,ace] [--maps=all]
//        [--mode=bot|human|steady|loose] [--jobs=N] [--out=file.json]
import {aimModes} from './gun-aim.mjs'
import {execFile} from 'node:child_process'
import {promisify,parseArgs} from 'node:util'
import {availableParallelism} from 'node:os'
import {writeFile} from 'node:fs/promises'
import {arenaIds,gunIds,guns,missileIds} from '../src/catalog.ts'

const {values:o}=parseArgs({options:{
  mode:{type:'string',default:'bot'},
  guns:{type:'string',default:gunIds.join(',')},
  missile:{type:'string',default:missileIds[0]},
  games:{type:'string',default:'24'},
  skills:{type:'string',default:'hunter,ace'},
  maps:{type:'string',default:'all'},
  jobs:{type:'string',default:String(Math.max(1,availableParallelism()-2))},
  out:{type:'string'}
}})
if(!aimModes.includes(o.mode))throw Error('Unknown mode '+o.mode)
const gs=o.guns.split(','),skills=o.skills.split(','),maps=o.maps==='all'?arenaIds:o.maps.split(',')
for(const g of gs)if(!gunIds.includes(g))throw Error('Unknown gun '+g)
if(!missileIds.includes(o.missile))throw Error('Unknown missile '+o.missile)
const pairs=gs.flatMap((a,i)=>gs.slice(i+1).map(b=>[a,b]))
const jobs=pairs.flatMap(([a,b])=>skills.flatMap(s=>maps.map(m=>({a,b,s,m}))))
const run=promisify(execFile),res=[]
let next=0
await Promise.all(Array.from({length:Math.min(+o.jobs,jobs.length)},async()=>{
  while(next<jobs.length){
    const index=next++,j=jobs[index]
    const {stdout}=await run(process.execPath,['tools/duel.mjs',j.s,j.s,o.games,'--physics=realistic',
      '--aim='+o.mode,'--map='+j.m,'--gun='+j.a,'--red_gun='+j.b,'--missile='+o.missile,'--red_missile='+o.missile],{maxBuffer:1<<24})
    const r=JSON.parse(stdout)
    res[index]={...j,gunStats:r.gunStats,wins:r.wins,draws:r.draws,crashes:r.crashes??0}
  }
}))
const rate={}
for(const g of gs)rate[g]={}
for(const [a,b] of pairs){
  const rows=res.filter(r=>r.a===a&&r.b===b)
  const [x,y,d]=[rows.reduce((s,r)=>s+r.wins[0],0),rows.reduce((s,r)=>s+r.wins[1],0),rows.reduce((s,r)=>s+r.draws,0)]
  rate[a][b]=(x+d/2)/(x+y+d);rate[b][a]=(y+d/2)/(x+y+d)
}
const name=g=>guns[g].name
console.log(`机炮对位胜率（行对列）· ${o.mode} · ${skills.join('/')} · 导弹 ${o.missile} · ${maps.length} 图 × ${o.games} 局 · 平局计半`)
console.log('      '+gs.map(name).join('   ')+'   总胜率')
let worst=0
for(const g of gs){
  const v=gs.filter(x=>x!==g).map(x=>rate[g][x])
  worst=Math.max(worst,...v.map(x=>Math.abs(x-.5)))
  console.log(name(g)+'  '+gs.map(x=>x===g?'  -  ':(100*rate[g][x]).toFixed(0).padStart(4)+'%').join(' ')+
    (100*v.reduce((s,x)=>s+x,0)/v.length).toFixed(1).padStart(8)+'%')
}
console.log(`最偏对位离 50% 差 ${(100*worst).toFixed(1)} 个百分点`)
console.log('机炮    命中率   每局伤害   整局零命中')
for(const g of gs){
  const stats=res.filter(r=>r.a===g||r.b===g).map(r=>r.gunStats[r.a===g?0:1])
  const n=stats.length*Number(o.games),sum=k=>stats.reduce((t,r)=>t+r[k],0)
  console.log(name(g),(100*sum('hits')/Math.max(1,sum('shots'))).toFixed(2)+'%',
    (sum('dmg')/n).toFixed(2),(100*sum('blank')/n).toFixed(1)+'%')
}
if(o.out)await writeFile(o.out,JSON.stringify({mode:o.mode,guns:gs,missile:o.missile,skills,maps,games:+o.games,rate,results:res},null,1)+'\n')
