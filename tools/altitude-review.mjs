// A fixed-start diagnostic. Only the observer sees both aircraft.
// node tools/altitude-review.mjs [--holdout|--validation] [--rival=hunter] [--out=report.json]
import {writeFile} from 'node:fs/promises'
import {parseArgs} from 'node:util'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {arenaIds} from '../src/catalog.ts'
import {HZ,LIMIT,skyDist} from '../src/core.ts'
import {play,probes,sources,tiers} from './probes/matches.mjs'

const starts=[42,3,17,108,237,370,611,843,1259,2026]
// The first holdout exposed six contacts. Keep it to test that fix and
// reserve the third set for independent validation.
const repeat=[2081,2117,2268,2341,2490,2523,2649,2711,2820,2964]
const validation=[67,366,578,844,1023,1285,1666,1884,1924,1981]
const kit={jet:'falcon',gun:'classic',pack:'MMMMSSLB'}

// Count a mirror only once. Different pilots swap seats on the same map and seed.
export function schedule(pilot,rival,holdout=false,check=false){
  if(!tiers.includes(pilot)||![...probes,...tiers].includes(rival))throw Error('未知的驾驶员')
  if(holdout&&check)throw Error('请选择一组开局')
  const jobs=[]
  for(const seed of check?validation:holdout?repeat:starts)for(const map of arenaIds){
    jobs.push({seed,map,blue:pilot,red:rival,seat:0,id:jobs.length})
    if(pilot!==rival)jobs.push({seed,map,blue:rival,red:pilot,seat:1,id:jobs.length})
  }
  return jobs
}

async function trial(job,scripts){
  let first=null,prior=200,seen=0,near=0,high=0,dive=0,peak=0,common=0,longest=0
  const row=await play(job,scripts,kit,s=>{
    if(!s.tick)return
    const a=s.p[job.seat],b=s.p[1-job.seat],visible=s.sight?.tick===s.tick
    const range=skyDist(a,b),life=a.life+b.life
    const hit=life<prior&&!a.crashed&&!b.crashed&&s.collision?.tick!==s.tick
    prior=life
    if(hit)first??=s.tick
    if(visible)seen++
    if(range<800)near++
    if(a.y>=4100&&b.y>=4100)high++
    if(a.returnDive)dive++
    peak=Math.max(peak,a.y)
    // Both seats have been turning the same way, close, in sight and
    // without a score change. A head-on pass or loss of sight resets the run.
    const aligned=visible&&range<1850&&a.vx*b.vx+a.vz*b.vz>0
    const turning=aligned&&s.sight.p.every(p=>Math.abs(p.recent)>1.35)&&s.sight.p[0].recent*s.sight.p[1].recent>0
    common=turning&&!hit?common+1:0
    longest=Math.max(common,longest)
  })
  const {tick,winner,reason,contact,last,nearest,planes}=row
  return {...job,tick,winner,reason,contact,nearest,first,last,seen,near,high,dive,peak,longest,
    crash:planes.some(p=>p.crash),life:planes.map(p=>p.life)}
}

export function summary(rows){
  const count=predicate=>rows.filter(predicate).length
  const median=values=>{
    if(!values.length)return null
    values.sort((a,b)=>a-b)
    const n=values.length
    return +((values[(n-1)>>1]+values[n>>1])/2/HZ).toFixed(2)
  }
  return {n:rows.length,won:count(r=>r.winner===r.seat),draw:count(r=>r.winner===2),
    timeout:count(r=>r.tick===LIMIT),full:count(r=>r.tick===LIMIT&&r.life.every(v=>v===100)),
    quiet:count(r=>r.tick-r.last>=30*HZ),shared20:count(r=>r.longest>=20*HZ),
    crash:count(r=>r.crash),contact:count(r=>r.contact),returned:count(r=>r.dive),
    maxHeight:Math.ceil(Math.max(...rows.map(r=>r.peak))),
    firstSeconds:median(rows.filter(r=>r.first!==null).map(r=>r.first)),
    lengthSeconds:median(rows.map(r=>r.tick))}
}

if(isMainThread&&import.meta.main){
  const {values:q}=parseArgs({options:{
    pilot:{type:'string',default:'hunter'},rival:{type:'string',default:'ceiling'},holdout:{type:'boolean'},validation:{type:'boolean'},
    jobs:{type:'string',default:'3'},out:{type:'string'}
  }})
  const jobs=schedule(q.pilot,q.rival,q.holdout,q.validation),workers=Number(q.jobs)
  if(!Number.isInteger(workers)||workers<1||workers>16)throw Error('并行数须在 1 到 16 之间')
  const results=await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{jobs:jobs.filter(t=>t.id%workers===i)}})
    w.once('message',resolve)
    w.once('error',reject)
    w.once('exit',code=>{if(code)reject(Error('测试中止 '+code))})
  })))
  const rows=results.flat().sort((a,b)=>a.id-b.id),stats=summary(rows)
  if(q.out)await writeFile(q.out,JSON.stringify({pilot:q.pilot,rival:q.rival,kit,holdout:!!q.holdout,validation:!!q.validation,stats,rows})+'\n')
  console.log(JSON.stringify(stats))
}else if(!isMainThread){
  const scripts=sources('none'),rows=[]
  for(const job of workerData.jobs)rows.push(await trial(job,scripts))
  parentPort.postMessage(rows)
}
