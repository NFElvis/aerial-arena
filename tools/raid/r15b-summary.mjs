// Read deterministic lab results. Store one row per match; exclude operating-system retries from scoring.
import {readFile,writeFile} from 'node:fs/promises'
import {basename} from 'node:path'
import assert from 'node:assert/strict'
const out=process.argv[2]
const groups={}
for(const file of process.argv.slice(3)){
 const key=basename(file,'.json')
 assert(!groups[key])
 groups[key]=JSON.parse(await readFile(file,'utf8'))
}
function summarize(g){
 const n=g.length,sum=f=>g.reduce((v,r)=>v+Number(f(r)),0)
 const pct=k=>+(sum(r=>r[k])*100/sum(r=>r.damage)).toFixed(1)
 const median=k=>{const a=g.map(r=>r[k]).filter(v=>v!=null).sort((a,b)=>a-b);return +((a[(a.length-1)>>1]+a[a.length>>1])/2).toFixed(3)}
 return {n,points:sum(r=>r.score),wins:sum(r=>r.score===1),draws:sum(r=>r.score===.5),limitsWon:sum(r=>r.timeout&&r.score===1),
    front:sum(r=>r.front),withDamage:sum(r=>r.damage>0),headPct:pct('head'),missilePct:pct('missile'),
    first:median('first'),end:median('duration'),earlyPct:pct('early'),cross:sum(r=>r.cross>0),cover:sum(r=>r.cover>0),
    dive:sum(r=>r.dive>0),mask:sum(r=>r.mask>0),spin:sum(r=>r.turn>=15),dry:sum(r=>r.dry>=35),
    timed:sum(r=>r.timeout),terrain:sum(r=>r.terrain),crash:sum(r=>r.crash>0),hostRetries:sum(r=>r.retry)}
}
for(const [key,g] of Object.entries(groups)){
 const rows=g.rows
 for(const r of rows){
  assert.ok(rows.some(t=>t.a===r.a&&t.b===r.b&&t.map===r.map&&t.seed===r.seed&&t.flip!==r.flip))
 }
 const pairs=[...new Set(rows.map(r=>r.a+':'+r.b))]
 g.total=summarize(rows)
 g.pairs=Object.fromEntries(pairs.map(p=>[p,summarize(rows.filter(r=>r.a+':'+r.b===p))]))
 console.log(key,JSON.stringify(g.total))
}
if(!out||!Object.keys(groups).length)throw Error('指定输出文件和各组实验数据')
await writeFile(out,JSON.stringify(groups)+'\n')
