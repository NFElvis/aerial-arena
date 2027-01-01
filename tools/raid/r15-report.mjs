// Build the offline comparison from completed schedules, or a saved summary.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {table15} from './r15-table.mjs'
const [source='.cache/lead15',dest='.cache/lead15/report']=process.argv.slice(2)
const data=async id=>JSON.parse(await readFile(join(source,id+'.json'),'utf8'))
const expected={survey:600,hold0:600,formation:300,other0:252,a1:600,hold15:600,pairs15:300,a2:252}
async function collect(){
 const series=[]
 for(const [key,n] of Object.entries(expected)){
   const rows=await data(key)
   if(rows.length!==n)throw Error(key+' incomplete')
   for(let i=0;i<n;i+=2){
     const a=rows[i],b=rows[i+1]
     if(a.flip!==0||b.flip!==1||a.map!==b.map||a.seed!==b.seed||a.a!==b.a||a.b!==b.b||a.n!==b.n)throw Error('Missing side swap')
   }
   const stage=key.startsWith('hold')?'hold':rows[0].n===2?'team':'train'
   // Keep individual outcomes and denominators. A score is one point
   // for a win and half a point for a draw.
   for(const row of rows){
     const {rules,n,group,a,b,seed,map,winner,tick,first,teams}=row
     series.push([rules,n,stage,group,map,a,b,seed,row.flip,winner,tick,...teams.map((t,i)=>[+(first[0]===i),Math.round(t.damage*10)/10,t.crash])])
   }
   for(const t of table15(rows))if(!Number.isFinite(t.rate))throw Error('Missing results')
 }
 const battles=[]
 for(const key of ['refreeze','teams15','counter','rivals']){
   const {options,engine,summary,rows}=await data(key)
   if(battles.length&&engine!==battles[0].engine)throw Error('Mixed engine versions')
   if(rows.length!==Object.values(summary).reduce((n,v)=>n+v.n,0))throw Error('Program schedule incomplete')
   battles.push({options,engine,summary})
 }
 return {series,probe:await data('probe'),battles}
}
const report=source.endsWith('.json')?JSON.parse(await readFile(source,'utf8')):await collect()
await mkdir(dest,{recursive:true})
await writeFile(join(dest,'r15-balance.json'),JSON.stringify(report))
const page=await readFile(new URL('./r15-report.html',import.meta.url),'utf8')
await writeFile(join(dest,'空战兵棋实测.html'),page.replace('/*DATA*/null',()=>JSON.stringify(report).replaceAll('<','\\u003c')))
console.log('paired matches',report.series.length,'strategy trials',report.battles.map(x=>Object.values(x.summary).reduce((n,v)=>n+v.n,0)))
