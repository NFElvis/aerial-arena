import {readFile} from 'node:fs/promises'
import {Worker,workerData,isMainThread,parentPort} from 'node:worker_threads'
import {arenaIds} from '../src/catalog.ts'
import {assemble,roster} from '../src/challengers.ts'
import {digest,register,runContest} from '../src/contest.ts'
import {edition,rulesId,WINDOW,LIMIT} from '../src/contestRules.ts'
import {parse,format} from '../src/pilotFile.ts'
import {decoyStudy,summarizePulses} from './decoy-review.mjs'

const key='open-review-325a'
const paths=name=>new URL('../examples/'+name,import.meta.url)
async function entrants(){
  const body=await readFile(paths('challenge/flight.template.js'),'utf8')
  const pilots={}
  for(const id of roster)pilots[id]=await register(assemble(id,body))
  for(const id of ['sweep','coward']){
    const file=await parse(await readFile(paths('probes/'+id+'.pilot.js'),'utf8'))
    pilots[id]=await register(format({...file.meta,engine:edition,rules:rulesId},file.source))
  }
  const code=s=>'(()=>{'+s+'\nreturn pilot})()'
  pilots.leave=await register(format({callsign:'领先撤离',author:'测评',engine:edition,rules:rulesId,
    jet:'volt',gun:'laser',pack:'MMSSSLBB'},'const attack='+code(pilots.post.source)+',evade='+code(pilots.coward.source)+
    '\nfunction pilot(v){return v.self.life>v.other.life?evade(v):attack(v)}'))
  return pilots
}

if(isMainThread){
 const pairs=Number(process.argv[2]??2),jobs=Number(process.argv[3]??4)
 if(![pairs,jobs].every(x=>Number.isSafeInteger(x)&&x>0&&x<33))throw Error('检查采样组数与线程数')
 const tasks=[],decoys=process.argv.includes('--decoys')
 for(let n=0;n<pairs;n++)for(const map of arenaIds){
   const draw=(await digest(key+'/'+n+'/'+map)).slice(0,32)
   function schedule(id,other,kind){
     tasks.push({kind,map,draw,id,other,swap:0},{kind,map,draw,id:other,other:id,swap:1})
   }
   for(const [i,id] of roster.entries()){
     for(const other of roster.slice(i+1))schedule(id,other,'aces')
     if(decoys)continue
     schedule(id,'coward','avoid')
     if(map==='pillars')schedule(id,'sweep','sweep')
   }
   if(!decoys)for(const foe of ['wick','echo'])schedule('leave',foe,'leave')
 }
 const buckets=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((ok,fail)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{decoys,tasks:tasks.filter((_,k)=>k%jobs===i)}})
    w.on('message',ok);w.on('error',fail);w.on('exit',code=>{if(code)fail(Error('worker '+code))})
 })))
 const rows=tasks.map((_,i)=>buckets[i%jobs][Math.floor(i/jobs)])
 const pilots=await entrants()
 const groups=Object.fromEntries(Object.entries(Object.groupBy(rows,x=>x.kind)).map(([kind,r])=>{
   const count=f=>r.filter(f).length
   return [kind,{n:r.length,failed:count(x=>x.faults),contact:count(x=>x.contact),terrain:count(x=>x.crash),
     reachedClock:count(x=>x.tick>=LIMIT),quiet:count(x=>x.tick-x.lastDamage>=WINDOW),
     extra:count(x=>x.extra),verdicts:Object.fromEntries(Object.entries(Object.groupBy(r,x=>x.verdict)).map(([k,b])=>[k,b.length]))}]
 }))
 console.log(JSON.stringify({edition,rulesId,key,pairs,groups,...(decoys?{decoys:summarizePulses(rows)}:{}),players:Object.fromEntries(Object.entries(pilots).map(([k,v])=>[k,v.card.sha256])),rows}))
}else{
 const pilots=await entrants(),rows=[]
 for(const task of workerData.tasks){
   const {map,id,other,draw}=task
   let crash=false
   const study=workerData.decoys?decoyStudy():undefined
   const d=await runContest([pilots[id],pilots[other]],map,draw,{
     action:study?.action,
     frame:s=>{study?.frame(s);if(s.p[0].crashed||s.p[1].crashed)crash=true}
   })
   const r=d.score
   rows.push({...task,winner:r.winner,verdict:r.verdict,life:r.life,points:r.points,tick:r.tick,extra:r.end>LIMIT,
     lastDamage:d.lastDamage,contact:d.contact,crash,faults:d.failures.length,usage:d.usage,...study?.results()})
 }
 parentPort.postMessage(rows)
}
