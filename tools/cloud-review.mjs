// Repeat the 0.26 reference openings and 0.30.3 cross-airframe schedule.
// Sample weather without a renderer. No human input, sound or frame capture.
import {Worker,isMainThread,parentPort} from 'node:worker_threads'
import {mkdir,writeFile} from 'node:fs/promises'
import {dirname} from 'node:path'
import {create,HZ,BRAIN,bot,sense,step,EDGE} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {ground} from '../src/terrain.ts'
import {Weather,climateBands,cloudDensity} from '../src/weather.ts'

const weather=new Weather()
const pct=(n,total)=>total?+(100*n/total).toFixed(2):null
const dt=BRAIN/HZ
function flight({map,seed,blue,red,group}){
  const s=create(false,seed,{physics:'realistic',map,blue:{jet:blue},red:{jet:red}})
  const stats={count:0,inside:0,dense:0,low:0,lowCloud:0,blocked:0,faded:0,longest:0,streak:0}
  const lengths=[0,0]
  let control,obscured=0
  while(s.winner===null){
    if(s.tick%BRAIN===0){
      const t=s.tick/HZ
      weather.update(map,t)
      stats.count++
      for(let i=0;i<2;i++){
        const p=s.p[i],inside=weather.sample(p).inside>.45
        stats.inside+=Number(inside)
        stats.dense+=Number(cloudDensity(map,p.x,p.y,p.z,t)>.45)
        if(p.y-ground(p.x,p.z,map)<500){stats.low++;stats.lowCloud+=Number(inside)}
        lengths[i]=inside?lengths[i]+1:0
        stats.longest=Math.max(stats.longest,lengths[i])
      }
      if(s.p[0].clouded){stats.blocked++;obscured++}
      else{stats.faded+=Number(s.clarity<.95&&s.sight?.tick===s.tick);obscured=0}
      stats.streak=Math.max(stats.streak,obscured)
      control=[bot(sense(s,0),'hunter'),bot(sense(s,1),group==='reference'?'ace':'hunter')]
    }
    step(s,control)
  }
  return {map,seed,blue,red,group,...stats,ticks:s.tick,winner:s.winner,reason:s.reason,crash:s.p.some(p=>p.crashed)}
}
function summarize(rows){
  const sum=k=>rows.reduce((n,r)=>n+r[k],0),samples=sum('count')
  const matches=k=>rows.filter(r=>r[k]>0).length
  const longest=k=>+(Math.max(...rows.map(r=>r[k]))*dt).toFixed(1)
  return {games:rows.length,aircraftSeconds:+(2*sum('ticks')/HZ).toFixed(2),
    insidePct:pct(sum('inside'),2*samples),densePct:pct(sum('dense'),2*samples),
    lowPct:pct(sum('lowCloud'),sum('low')),blockedPct:pct(sum('blocked'),samples),fadedPct:pct(sum('faded'),samples),
    withCloud:matches('inside'),over5s:rows.filter(r=>r.longest*dt>=5).length,
    maxInside:longest('longest'),withBlock:matches('blocked'),maxBlock:longest('streak'),
    crashes:matches('crash'),times:rows.filter(r=>r.reason==='时间结束').length,draws:rows.filter(r=>r.winner===2).length}
}
// Check the same positions before/after independently of the pilots' routes.
export function area(map){
  const {base,depth}=climateBands[map]
  let points=0,banks=0,flank=0,flankCloud=0
  const times=[0,75,150]
  for(let x=-EDGE;x<=EDGE;x+=100)for(let z=-EDGE;z<=EDGE;z+=100){
    if(x*x+z*z>EDGE*EDGE)continue
    weather.update(map,0)
    points++;banks+=Number(weather.cover(x,z)>.45)
    if(map!=='fjord')continue
    const y=ground(x,z,map)
    if(y<100||y>1250)continue
    for(const t of times)for(const clearance of [150,300,450]){
      weather.update(map,t);flank++
      flankCloud+=Number(weather.sample({x,y:y+clearance,z}).inside>.45)
    }
  }
  return {base,depth,coverPct:pct(banks,points),...(flank?{flankSamples:flank,flankCloudPct:pct(flankCloud,flank)}:{})}
}
if(!isMainThread){
  parentPort.on('message',job=>parentPort.postMessage(flight(job)))
}else if(import.meta.main){
  const [out,seeds='12',threads='6']=process.argv.slice(2)
  if(!Number.isInteger(+threads)||+threads<1||+threads>16||!Number.isInteger(+seeds)||+seeds<0||+seeds>100)throw Error('Invalid batch')
  if(out)await mkdir(dirname(out),{recursive:true})
  const jobs=[],rows=[]
  for(const map of arenaIds){
    for(const seed of [1,2,3,4,5,6,7,8,9,10,1237,98])
      jobs.push({map,seed,blue:'falcon',red:'falcon',group:'reference'})
    for(let seed=0;seed<+seeds;seed++)for(const blue of jetIds)for(const red of jetIds)
      if(blue!==red)jobs.push({map,seed,blue,red,group:'fleet'})
  }
  const areas=Object.fromEntries(arenaIds.map(m=>[m,area(m)]))
  console.log('Coverage',JSON.stringify(areas))
  let next=0
  await Promise.all(Array.from({length:+threads},()=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url))
    const send=()=>next<jobs.length?worker.postMessage(jobs[next++]):worker.terminate().then(resolve,reject)
    worker.on('error',reject)
    worker.on('message',row=>{
      rows.push(row)
      if(rows.length%250===0)console.log(rows.length+'/'+jobs.length)
      send()
    })
    send()
  })))
  const report={areas}
  for(const group of ['reference','fleet']){
    const data=rows.filter(r=>r.group===group)
    if(!data.length)continue
    const summary=Object.fromEntries([...arenaIds,'all'].map(map=>[map,summarize(data.filter(r=>r.map===map||map==='all'))]))
    console.log(group)
    console.table(summary,['games','insidePct','lowPct','blockedPct','withCloud','over5s','maxInside'])
    report[group]=summary
  }
  rows.sort((a,b)=>a.map.localeCompare(b.map)||a.group.localeCompare(b.group)||a.seed-b.seed||a.blue.localeCompare(b.blue)||a.red.localeCompare(b.red))
  if(out)await writeFile(out,JSON.stringify({report,rows})+'\n')
}
