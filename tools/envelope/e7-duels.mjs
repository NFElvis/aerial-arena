// A paired round robin. Every opponent uses the same equipment, opening,
// decision clock and pilot tier. No files in the first cup are involved.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {isMainThread,Worker,parentPort,workerData} from 'node:worker_threads'
import {parseArgs} from 'node:util'
import {BRAIN,HZ,LIMIT} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {arenaIds} from '../../src/catalog.ts'
import {sense} from '../../src/e6/observe.ts'
const kits={
  balanced:{pack:'MMMMSSLB',gun:'classic',missile:'standard'},
  gun:{pack:'PPFF----',gun:'stream',missile:'standard'}
}
const {values:{edition,workers,repeat,out,report}}=parseArgs({options:{
  edition:{type:'string',default:'E7'},workers:{type:'string',default:'7'},
  repeat:{type:'string',default:'1'},out:{type:'string'},report:{type:'boolean'}}})
const jobs=[]
const pairs=jetIds.flatMap((a,i)=>jetIds.slice(i+1).map(b=>[a,b]))
if(isMainThread)for(let i=0;i<+repeat;i++)for(const [m,map] of arenaIds.entries())for(const skill of ['hunter','ace'])
  for(const kit of Object.keys(kits))for(const pair of pairs)
    jobs.push({map,skill,kit,pair,seed:18245+m+6*i})
function duel(sim,{kit,pair,map,seed,skill},side){
  const config=jet=>({...kits[kit],jet})
  const s=sim.create(false,seed,{physics:'realistic',map,blue:config(pair[side]),red:config(pair[1-side])})
  for(let i=0;i<2;i++){
    const a=s.p[i]
    assert.equal(a.jet,pair[i^side])
    assert.equal(a.pack,kits[kit].pack)
    assert.equal(a.flightModel,sim.revision)
  }
  let actions,contact=false
  while(s.winner===null){
    if(s.tick%BRAIN===0)actions=[0,1].map(i=>sim.bot(sense(s,i),skill))
    sim(s,actions)
    if(s.collision)contact=true
    assert.ok(s.tick<=LIMIT)
  }
  assert.ok(s.p.every(a=>Number.isFinite(a.x+a.y+a.z+a.speed+a.life)))
  return {winner:s.winner===2?'draw':pair[side^s.winner],side,tick:s.tick,reason:s.reason,contact}
}
function summary(rows){
  const games=rows.flatMap(r=>r.games)
  const sorted=games.map(g=>g.tick).sort((a,b)=>a-b),m=sorted.length/2
  const stats=Object.fromEntries(jetIds.map(jet=>{
    const list=rows.filter(r=>r.pair.includes(jet)).flatMap(r=>r.games)
    return [jet,{flights:list.length,wins:list.filter(g=>g.winner===jet).length,draws:list.filter(g=>g.winner==='draw').length}]
  }))
  return {games:games.length,median:+((sorted[m-1]+sorted[m])/(HZ*2)).toFixed(2),
    under20s:games.filter(g=>g.tick<20*HZ).length,timeouts:games.filter(g=>g.tick>=LIMIT).length,
    collisions:games.filter(g=>g.reason==='空中相撞').length,stats}
}
function digest(rows){
  const group=key=>Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r[key])).map(([k,list])=>[k,summary(list)]))
  return {all:summary(rows),kit:group('kit'),skill:group('skill'),pair:group('pair')}
}
if(!isMainThread){
  const engines=await import('./physical.mjs')
  const fly=engines[workerData.edition.toLowerCase()+'Step']
  parentPort.on('message',task=>{
    if(!task)return parentPort.close()
    const {i,job}=task
    parentPort.postMessage({i,games:[duel(fly,job,0),duel(fly,job,1)]})
  })
}else if(report){
  const data={kits,repeats:+repeat}
  for(const id of ['E6','E7']){
    const {rows}=JSON.parse(await readFile('.cache/e7-duels-'+id+'.json','utf8'))
    assert.deepEqual(rows.map(({games,...r})=>r),jobs)
    for(const r of rows)assert.deepEqual(r.games.map(g=>g.side),[0,1])
    data[id]=digest(rows)
  }
  await writeFile('docs/reports/balance-e7.json',JSON.stringify(data,null,2)+'\n')
}else{
  assert.ok(['E6','E7'].includes(edition)&&Number.isInteger(+workers)&&+workers>=1&&+workers<=24)
  assert.ok(Number.isInteger(+repeat)&&+repeat>=1&&+repeat<=16)
  const rows=[]
  let next=0,done=0
  await Promise.all(Array.from({length:+workers},async()=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{edition}})
    const send=()=>worker.postMessage(next<jobs.length?{i:next,job:jobs[next++]}:null)
    worker.on('message',({i,games})=>{
      rows[i]={...jobs[i],games}
      if(++done%60===0)console.log(done*2,'/',jobs.length*2)
      send()
    })
    send()
    const [status]=await once(worker,'exit')
    assert.equal(status,0)
  }))
  const results=digest(rows)
  console.table(results.all.stats)
  for(const [k,v] of Object.entries(results.kit))console.log(k,v.median,v.timeouts,Object.values(v.stats).map(x=>x.wins))
  await mkdir('.cache',{recursive:true})
  await writeFile(out??'.cache/e7-duels-'+edition+'.json',JSON.stringify({edition,kits,results,rows})+'\n')
}
