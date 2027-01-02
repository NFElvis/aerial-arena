import {Worker,workerData,parentPort} from 'node:worker_threads'
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {observe} from './observe.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
if(parentPort){
 const {rows,root,late}=workerData
 const api=await import(pathToFileURL(resolve(process.env.PRACTICE_KIT??'dist/raid-practice-r15b','tools/raid/train.mjs')))
 const sim=await api.loadEngine(await api.buildEngine())
 for(const r of rows){
   const bytes=readFileSync(join(root,'results',r.replay.path))
   assert.equal(createHash('sha256').update(bytes).digest('hex'),r.replay.sha256)
   const tape=JSON.parse(bytes.toString()),p=new sim.Projection(tape),o=observe()
   o.frame(p.state)
   const delay={two:0,three:0,four:0,empty:0,stores:0,trigger:0,underFire:0}
   for(let i=0;i<tape.ticks;i++){
     const prev=o.m.stall
     p.index(1);o.frame(p.state)
     if(late&&o.m.stall>prev){
       const live=p.state.p.map((a,i)=>({a,i})).filter(x=>x.a.life)
       if(live.length<2)continue
       delay[['zero','one','two','three','four'][live.length]]+=.25
       if(live.every(({a})=>!a.rockets))delay.empty+=.25
       if(live.some(({a})=>a.gun==='laser'?!a.overheat:a.ammo>0&&!a.reload))delay.stores+=.25
       if(live.some(({i})=>p.state.actions[i]?.fire))delay.trigger+=.25
       if(o.m.first&&i/60-o.m.last<3)delay.underFire+=.25
     }
   }
   if(late)o.m.delay=delay
   assert.equal(p.state.winner,r.run.winner)
   assert.equal(o.m.damage,r.tactics.damage)
   assert.equal(o.m.circle,r.tactics.longestTurn)
   assert.equal(o.m.front,r.tactics.firstHeadOn)
   parentPort.postMessage({id:r.id,red:r.red,blue:r.blue,map:r.map,seed:r.seed,...o.m})
 }
}else{
 const root=process.argv[2]
 const r=JSON.parse(readFileSync(join(root,'results/results.json'),'utf8'))
 const late=process.argv[3]==='late'
 if(late)r.rows=r.rows.filter(g=>'ABCD'.includes(g.blue)&&'ABCD'.includes(g.red))
 const rows=[],workers=process.env.PRACTICE_KIT?4:late?5:12
 await Promise.all(Array.from({length:workers},(_,i)=>new Promise((res,rej)=>{
   const w=new Worker(new URL(import.meta.url),{workerData:{root,late,rows:r.rows.filter((g,j)=>j%workers===i)}})
   w.on('message',g=>rows.push(g));w.on('error',rej);w.on('exit',c=>c?rej(Error('worker')):res())
 })))
 assert.equal(rows.length,late?72:252)
 writeFileSync(late?'.cache/study/late.json':'.cache/study/archive.json',JSON.stringify(rows.sort((a,b)=>a.id-b.id)))
 console.log('verified',rows.length)
}
