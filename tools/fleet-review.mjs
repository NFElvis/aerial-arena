// Repeatable headless comparison. Each seat keeps its pilot and its aircraft
// on the return leg. Scheduling changes neither the seeds nor the output order.
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {writeFile,mkdir} from 'node:fs/promises'
import {dirname} from 'node:path'
import {parseArgs} from 'node:util'
import {pathToFileURL} from 'node:url'
import {arenaIds} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {bot,HZ,BRAIN} from '../src/core.ts'
import {review,summary} from './pilot-review.mjs'

export function counts(rows){
  const n=f=>rows.filter(f).length
  const {sec,near,lull45,orbit,draw,time}=summary(rows)
  const byJet={}
  for(const jet of jetIds){
    let decisions=0,speed=0,roll=0,stall=0,load=0,flaps=0,points=0,games=0
    let banked=0,vertical=0,reversals=0,chatter=0,starved=0,shake=0
    for(const r of rows)for(const i of [0,1])if(r.jets[i]===jet){
      decisions+=Math.ceil(r.ticks/BRAIN)
      speed+=r.speed[i];roll+=r.roll[i];stall+=r.stalled[i];load+=r.loaded[i]
      flaps+=r.flaps?.[i]??0
      banked+=r.banked?.[i]??0;vertical+=r.vertical?.[i]??0;starved+=r.starved?.[i]??0
      reversals+=r.reversals?.[i]??0;chatter+=r.chatter?.[i]??0
      shake+=r.rollShake?.[i]??0
      games++;points+=r.win===2?.5:Number(r.win===i)
    }
    const mean=x=>+(x/decisions).toFixed(2)
    if(games)byJet[jet]={games,score:+(100*points/games).toFixed(2),kmh:mean(speed),
      roll:mean(roll),stallPct:mean(stall*100),loadPct:mean(load*100),flapPct:mean(flaps*100),
      bankPct:mean(banked*100),verticalPct:mean(vertical*100),starvedPct:mean(starved*100),
      reversalsPerMin:mean(reversals*60*HZ/BRAIN),chatterPerMin:mean(chatter*60*HZ/BRAIN),
      shakePerMin:mean(shake*60*HZ/BRAIN)}
  }
  return {n:rows.length,contact:n(r=>r.collide>0),collisionEnd:n(r=>r.reason==='空中相撞'),
    earlyContact:n(r=>r.firstTouch!=null&&r.firstTouch<=25*HZ),crash:n(r=>r.crash.some(Boolean)),
    time,quietEnd:n(r=>r.endGap>=30),orbit,close25:rows.every(r=>r.closeLull!=null)?n(r=>r.closeLull>=25):null,
    lull45,draw,sec,near,chatter:n(r=>r.chatter?.some(Boolean)),shake:n(r=>r.rollShake?.some(Boolean)),byJet}
}
if(!isMainThread){
  const {ref}=workerData
  const fly=ref?(await import(pathToFileURL(ref).href)).bot:bot
  parentPort.on('message',({map,seed,pair,swap,kits})=>{
    parentPort.postMessage(review(map,seed,pair,swap,fly,fly,false,kits))
  })
}else if(import.meta.main){
  const {values:v}=parseArgs({options:{
    start:{type:'string',default:'0'},seeds:{type:'string',default:'12'},
    pairs:{type:'string',default:'hh'},maps:{type:'string',default:arenaIds.join(',')},
    workers:{type:'string',default:'5'},mirrors:{type:'boolean'},ref:{type:'string'},jet:{type:'string'},
    out:{type:'string',default:'.cache/fleet-review.json'}
  }})
  const maps=v.maps.split(','),pairs=v.pairs.split(',')
  if([v.start,v.seeds,v.workers].some(k=>!Number.isSafeInteger(+k)||+k<0)||!+v.seeds||+v.seeds>500||!+v.workers||
    v.jet&&!jetIds.includes(v.jet)||!maps.length||maps.some(m=>!arenaIds.includes(m))||
    pairs.some(p=>!(/^[rha]{2}$/).test(p)))throw Error('Invalid batch')
  const jobs=[]
  for(let seed=+v.start;seed<+v.start + +v.seeds;seed++)for(const map of maps)for(const pair of pairs)
    for(const [i,a] of jetIds.entries())for(const b of v.mirrors?[a]:jetIds.slice(i+1)){
      if(v.jet&&a!==v.jet&&b!==v.jet)continue
      for(const swap of a===b&&pair[0]===pair[1]?[0]:[0,1])
        jobs.push({map,seed,pair,swap,kits:[{jet:a},{jet:b}]})
    }
  const rows=[]
  let next=0
  await Promise.all(Array.from({length:Math.min(jobs.length,availableParallelism(),+v.workers)},()=>new Promise((done,fail)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{ref:v.ref}})
    let id
    function more(){
      if(next===jobs.length){w.terminate().then(done,fail);return}
      id=next++;w.postMessage(jobs[id])
    }
    w.on('error',fail).on('message',row=>{rows[id]=row;more()})
    more()
  })))
  if(rows.filter(Boolean).length!==jobs.length)throw Error('Incomplete batch')
  const groups=Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.pair)).map(([k,r])=>[k,counts(r)]))
  await mkdir(dirname(v.out),{recursive:true})
  await writeFile(v.out,JSON.stringify({groups,rows})+'\n')
  for(const [k,{byJet,...total}] of Object.entries(groups))console.log(k,JSON.stringify(total))
}
