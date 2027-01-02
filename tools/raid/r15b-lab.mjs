// Offline instrument panel. No track data flows back into the pilots.
import {settings,buildEngine,loadEngine,practiceRound,play} from './train.mjs'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {createHash} from 'node:crypto'
import {sharedTrack} from '../../src/raid/sharedTrack15b.ts'
import {ground} from '../../src/terrain.ts'
import {arenaIds} from '../../src/catalog.ts'
const hash=b=>createHash('sha256').update(b).digest('hex')
const snap=n=>Math.round(n*100)/100
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const looks=(a,b)=>((b.x-a.x)*a.vx+(b.y-a.y)*a.vy+(b.z-a.z)*a.vz)/Math.max(1,a.speed*d(a,b))
const line=(a,b)=>[(b.x-a.x)/d(a,b),(b.y-a.y)/d(a,b),(b.z-a.z)/d(a,b)]
const ahead=(a,b)=>looks(a,b)>.8660254&&looks(b,a)>.8660254
const score=(r,blue)=>r.win==='draw'?.5:+((r.win==='team')===blue)
const archive=['classic','heavy','stream','laser','pod']
const teams={
 hookGun:['回钩·流光','wisp:stream:PPDDSSFF:twin','hook15b'],hookClose:['回钩·近战','wisp:classic:PPDDSSFF:twin','hook15b'],
 hookBeam:['回钩·星弦','orca:laser:MMMMSSLB','hook15b'],hookRush:['回钩·轻装','raven:classic:PPMMSSFF:standard','hook15b'],
 ridgeM:['越岭·均衡','wisp:classic:MMMMSSLB','ridge15b'],ridgeP:['越岭·吊舱','wisp:classic:PPMMSSFF:standard','ridge15b'],
 ridgeL:['越岭·苍鲸','orca:laser:MMMMSSLB','ridge15b'],ridgeS:['越岭·流光','wisp:stream:PPDDSSFF:twin','ridge15b'],
 attack:['追射·均衡','wisp:classic:MMMMSSLB','press'],
 ridge:['越岭','wisp:classic:PPDDSSFF:twin','ridge15b'],flat:['平层','wisp:classic:PPDDSSFF:twin','ridge15b'],
 hook:['回钩','wisp:classic:MMMMSSLB','hook15b'],solo:['单飞','wisp:classic:MMMMSSLB','hook15b'],
 auto:['标杆','falcon:classic:MMMMSSLB'],wing:['雁阵','falcon:classic:MMMMSSLB','wing14'],
 brace:['侧切','wisp:classic:PPDDSSFF:twin','brace'],press:['追射','raven:classic:PPDDSSFF:twin','press'],
 frontal:['对头','wisp:stream:PPDDSSFF:twin','front'],burst:['流光','wisp:stream:PPDDSSFF:twin','brace'],
 straight:['独飞','wisp:classic:MMMMSSLB','front'],stock:['均衡','wisp:classic:MMMMSSLB','brace'],
 energy:['远击','volt:heavy:LLMMSSBB:horizon','long'],run:['拖延','volt:laser:PPSSFFBB:swift','kite'],
 orca:['苍鲸','orca:laser:MMMMSSLB','press'],tracer:['逐电','volt:laser:PPDDSSFF:twin','brace'],
}
for(const [name,plane,cover] of [['relay','hook','ridge'],['escort','ridge','hook'],['screen','ridgeM','orca'],
 ['high','ridgeM','ridge'],['joint','attack','ridgeM'],['scout','ridgeM','attack'],['mix','orca','press'],['reserve','straight','hookBeam']]){
 teams[name]=[name,[teams[plane][1],teams[cover][1]],[plane,cover]]
}
const passes=['hold','salvo','sweep','late','peel','push','drag','timer','stack','bait']
for(const id of passes)teams[id]=[id,teams.straight[1],id]
for(const id of ['peelSolo','baitSolo'])teams[id]=[id,teams.straight[1],id]
const suites={replication:'scout:straight,joint:straight,scout:frontal,attack:straight',answer:'joint:straight,scout:straight,bait:straight,baitSolo:straight,peel:straight,peelSolo:straight,peel:frontal,bait:frontal,peel:ridge,bait:ridge',pass:passes.map(id=>id+':straight').join(','),mix:'relay:straight,escort:straight,screen:straight,high:straight,joint:straight,scout:straight,mix:straight,reserve:straight',counter:'hookGun:straight,hookClose:straight,hookBeam:straight,hookRush:straight,ridgeM:straight,ridgeP:straight,ridgeL:straight,ridgeS:straight,attack:straight,ridge:straight',formation:'ridge:frontal,flat:frontal,hook:stock,solo:stock,brace:frontal,stock:straight',duos:'frontal:frontal,brace:brace,ridge:ridge,hook:hook,straight:frontal,ridge:straight,brace:straight,hook:straight,press:straight,press:frontal',blind:'frontal:brace,frontal:burst,stock:wing,straight:stock,brace:press,energy:stock,orca:tracer,run:press,hook:stock,solo:stock,hook:frontal,solo:frontal,ridge:brace,flat:brace,ridge:frontal,flat:frontal',teams:'hook:stock,solo:stock,hook:frontal,solo:frontal,ridge:brace,flat:brace,ridge:frontal,flat:frontal,hook:solo,ridge:flat',base:'frontal:brace,frontal:wing,frontal:burst,brace:press,stock:wing,energy:stock,orca:tracer,auto:wing,straight:stock,run:press'}
export async function script(id){
 const key=teams[id][2]
 if(Array.isArray(key))return Promise.all(key.map(script))
 if(!key)return null
 if(key==='ridge15b'||key==='hook15b'){
   const text=await readFile('examples/raid/'+key+'.js','utf8')
   return id==='flat'?text.replace('const layered=true','const layered=false'):id==='solo'?text.replace('const cooperate=true','const cooperate=false'):text
 }
 if(key==='wing14')return readFile('examples/raid/wing14.js','utf8')
 const lance=await readFile('examples/raid/lance15.js','utf8')
 if(key==='peelSolo'||key==='baitSolo'){
   const source=await script('straight')
   return source.replace("tactic==='brace'?1.36:1.05",key==='peelSolo'?'lead?1.52:1.52':'lead?2.04:1.23')
 }
 if(passes.includes(key)){
   // Same lead solution and equipment as the single-seat reference.
   // Keep team messages, cover calls, target selection and deconfliction.
   let src=lance.replace("t<formUntil&&e.range>1950","false").replace("if(captain&&!support","if(false&&captain&&!support")
   if(key!=='hold')src=src.replace("(!since||d<1020||v.boss)","true")
   if(['peel','late','sweep','push','drag','bait'].includes(key)){
     const profile={peel:[1.52,1.52],late:[.8,.8],sweep:[1.64,1.05],push:[.83,1.46],drag:[1.72,.8],bait:[2.04,1.23]}[key]
     src=src.replace("tactic==='brace'?1.36:1.05","lead?"+profile[0]+":"+profile[1])
   }
   if(key==='stack')src=src.replace('q+=max(cover,call)','q+=max(cover,call)+(others&&d>1250?3:0)')
   if(key==='timer')src=src.replace('lead?187:163','lead?228:139')
   return src
 }
 if(key==='front')return lance.replace('function pilot(v){',`function pilot(v){
  // No deliberate split, radio or pre-merge turn. Keep missile warning, lead, separation & terrain avoidance.
  v={...v,allies:[],requests:[],order:'attack'}`)
 return lance.replace("const tactic='press'","const tactic='"+key+"'")
}
function instrument(engine,config,detail){
 const log={first:null,front:false,last:0,firstOut:null,firstSide:null,head:0,damage:0,missile:0,gun:0,early:0,cover:0,cross:0,
    fromHigh:0,mask:0,dive:0,turn:0,turnTime:0,lost:0,terrain:0,crash:0,launch:0,flare:0,share:0,climb:0,help:0,
    coopAlive:0,first20:0,track:0,blueCover:0,redCover:0,blueCross:0,redCross:0}
 const frames=[],events=[],last=[],masked={},turns=[],peak=[],init=[]
 const stepRaid=(s,cmd)=>{
   if(!s.tick)for(const p of s.p)init.push(p.y)
   engine.stepRaid(s,cmd)
   const t=s.tick/60,ps=s.p,side=s.sides
   const mate=(i,j)=>side[i]===side[j]
   if(detail&&(s.tick%15===0||s.tick===1||s.winner))frames.push([snap(t),ps.map((p,i)=>[p.x,p.y,p.z,p.life,p.speed,p.yaw*100,p.lock>0&&sharedTrack(s,i)>0?s.target[i]:-1].map(Math.round)),
      s.projectiles.filter(p=>p.kind==='chaser').map(p=>[p.owner,Math.round(p.x),Math.round(p.z),p.target])])
   if(s.tick%15===0||s.tick===1){
     let seen=0,sharing=false,rolling=false
     if(ps.some(p=>p.life&&p.lock%1!==0))log.track+=.25
     for(const [i,p] of ps.entries()){
       if(!p.life)continue
       let close=false
       for(const [j,q] of ps.entries())if(!mate(i,j)&&q.life){
         const vis=s.network.lines[i][j]
         if(vis.sight?.tick===s.tick){seen++;if(d(p,q)<950)close=true}
         else{
           if(ps.some((k,h)=>k.life&&mate(i,h)&&s.network.lines[h][j].sight?.tick===s.tick))sharing=true
           if(!vis.clouded&&d(p,q)<4100&&p.y-ground(p.x,p.z,p.map)<350)masked[i+':'+j]=t
         }
       }
       peak[i]=Math.max(peak[i]||0,p.y)
       if(t<18)log.climb=Math.max(log.climb,Math.round(p.y-init[i]))
       const r=turns[i]??={dir:0,t:0,yaw:p.yaw}
       const diff=Math.atan2(Math.sin(p.yaw-r.yaw),Math.cos(p.yaw-r.yaw))
       r.yaw=p.yaw
       const dir=close&&Math.abs(p.vy)<40&&Math.abs(diff)>.04?Math.sign(diff):0
       r.t=dir&&dir===r.dir?r.t+.25:0;r.dir=dir
       log.turn=Math.max(log.turn,r.t)
       if(r.t>=8)rolling=true
     }
     if(!seen)log.lost+=.25
     if(rolling)log.turnTime+=.25
     if(sharing)log.share+=.25
   }
   for(const e of s.events){
     const {actor:i,target:j,value:v,type,weapon:w}=e,a=ps[i],b=ps[j]
     if(detail&&['launch','hit','kill','crash','flare','request'].includes(type))events.push([snap(t),type,i,j,w||e.detail||'',snap(v||0)])
     if(type==='crash'){log.crash++;if(e.detail==='触地')log.terrain++}
     if(type==='launch')log.launch++
     if(type==='flare')log.flare++
     if((type==='kill'||type==='crash')&&log.firstOut===null){log.firstOut=snap(t);log.firstSide=side[j]}
     if(type!=='hit'||mate(i,j))continue
     const front=a.life>0&&ahead(a,b)
     if(log.first===null){log.first=snap(t);log.front=front}
     if(ps.filter((p,k)=>p.life&&mate(i,k)).length>1)log.coopAlive+=v
     if(t<20)log.first20+=(side[i]?1:-1)*v
     log.last=snap(t)
     log.damage+=v
     if(front)log.head+=v
     if(t<=20)log.early+=v
     if(archive.includes(w))log.gun+=v;else log.missile+=v
     if(a.y-b.y>300)log.fromHigh+=v
     if(peak[i]-a.y>240&&a.vy< -26)log.dive+=v
     if(t-masked[i+':'+j]<6)log.mask+=v
     const l=line(b,a)
     if(last.some((h,k)=>h&&k!==i&&mate(i,k)&&h.j===j&&t-h.t<5&&l.reduce((n,x,m)=>n+x*h.l[m],0)<.5)){
       log.cross+=v;log[side[i]?'blueCross':'redCross']+=v
     }
     last[i]={j,t,l}
     if(ps.some((p,k)=>p.life&&mate(i,k)&&k!==i&&s.target[j]===k&&d(b,p)<1600&&looks(b,p)>.866&&looks(p,b)<-.35)){
       log.cover+=v;log[side[i]?'blueCover':'redCover']+=v
     }
     if(s.requests?.some((r,k)=>r?.kind==='help'&&mate(i,k)&&k!==i&&s.target[j]===k))log.help+=v
   }
 }
 return {wrapped:{...engine,stepRaid},log,frames,events}
}
async function run(engine,job,sources,save){
 const {a,b,flip,seed,map,rules,seconds,size}=job
 const ids=flip?[b,a]:[a,b], blue=+size[+flip],red=+size[1-Number(flip)]
 const args=['--rules',rules,'--map',map,'--team',String(blue),'--red',String(red),'--seconds',String(seconds),'--seed',String(seed)]
 const pilots=[]
 for(const [side,name] of ids.entries()){
   const kit=teams[name][1]
   for(let i=0;i<(side?red:blue);i++){
     args.push('--'+(side?'redKit':'kit')+(i+1),Array.isArray(kit)?kit[i%kit.length]:kit)
     const source=Array.isArray(sources[name])?sources[name][i%sources[name].length]:sources[name]
     if(source)pilots.push({id:side?i?blue+i:0:i+1,source})
   }
 }
 const {config}=await settings(args)
 if(job.plan)for(const [i,name] of job.plan.split(':').entries()){
   if(name!=='default')config[i===Number(flip)?'entry':'redEntry']=name
 }
 const roster=(n,i)=>Array.from({length:n},(_,j)=>{
   const [,kit,seats]=teams[ids[i]]
   return {name:teams[Array.isArray(kit)?seats[j%seats.length]:ids[i]][0]}
 })
 config.roster=roster(blue,0);config.redRoster=roster(red,1)
 const {row,tape,log,frames,events}=await practiceRound(config,async()=>{
   const {wrapped,log,frames,events}=instrument(engine,config,save)
   return {...await play(wrapped,config,pilots,!!save),log,frames,events}
 })
 const result={...job,win:row.winner,duration:row.seconds,timeout:row.ticks===config.limit,retry:!!row.hostRetry,...log}
 result.dry=snap(result.duration-result.last)
 result.score=score(result,!flip)
 if(save){
   if(save===true)return {tape,result,frames,events}
   const stem=save+'/'+rules+'-'+a+'-'+b+'-'+seed+'-'+Number(flip)
   await writeFile(stem+'.raid.json',JSON.stringify(tape))
   await writeFile(stem+'.trace.json',JSON.stringify({config,result,frames,events}))
 }
 return result
}
function report(rows){
 const out={}
 for(const key of [...new Set(rows.map(r=>r.a+'-'+r.b)),'total']){
   const g=key==='total'?rows:rows.filter(r=>r.a+'-'+r.b===key)
   const sum=f=>g.reduce((n,r)=>n+Number(f(r)),0),n=g.length,mean=k=>{const ok=g.filter(r=>Number.isFinite(r[k]));return snap(ok.reduce((total,r)=>total+r[k],0)/ok.length)}
   const pct=k=>snap(sum(r=>r[k])*100/sum(r=>r.damage))
   out[key]={n,score:sum(r=>r.score),blue:sum(r=>score(r,true)),first:mean('first'),out:mean('firstOut'),end:mean('duration'),
    front:sum(r=>r.front),head:pct('head'),msl:pct('missile'),early:pct('early'),cross:sum(r=>r.cross>0),save:sum(r=>r.cover>0),dry:sum(r=>r.dry>=35),
    high:sum(r=>r.fromHigh>0),dive:sum(r=>r.dive>0),mask:sum(r=>r.mask>0),spin:sum(r=>r.turn>=15),long:mean('turnTime'),
    lost:mean('lost'),share:mean('share'),wall:sum(r=>r.terrain),lim:sum(r=>r.timeout)}
 }
 console.table(out)
}
export async function example15b(engine,a,b,seed,map,flip,seconds=150,plan){
 const job={a,b,seed,map,flip:!!flip,size:'22',seconds,rules:'R15B',plan}
 return run(engine,job,{[a]:await script(a),[b]:await script(b)},true)
}
if(!isMainThread&&workerData?.lab){
 const {lab,sources,save}=workerData,engine=await loadEngine(lab)
 parentPort.on('message',async j=>{
  try{parentPort.postMessage(await run(engine,j,sources,save))}catch(e){parentPort.postMessage({error:e.message,j})}
 })
}else if(isMainThread&&process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const {values:v}=parseArgs({options:Object.fromEntries(Object.entries({rules:'R15',suite:'base',seed:'154100',size:'22',plan:undefined,count:'6',seconds:'240',workers:'6',out:undefined,save:undefined,read:undefined,map:undefined,flip:'both'}).map(([k,value])=>[k,{type:'string',default:value}]))})
 if(v.read){report(JSON.parse(await readFile(v.read,'utf8')).rows);process.exit(0)}
 const jobs=[],sources={}
 for(const pair of (suites[v.suite]||v.suite).split(',')){
   const [a,b]=pair.split(':')
   for(const id of [a,b])sources[id]??=await script(id)
   for(let i=0;i<+v.count;i++)for(const flip of [false,true])if(v.flip==='both'||Number(v.flip)===+flip)
     jobs.push({a,b,flip,plan:v.plan,map:v.map||arenaIds[i%6],seed:+v.seed+i,size:v.size,seconds:+v.seconds,rules:v.rules})
 }
 const lab=await buildEngine(),rows=[],workers=[]
 if(v.save)await mkdir(v.save,{recursive:true})
 let idx=0
 const start=Date.now()
 try{
  await Promise.all(Array.from({length:Math.min(jobs.length,+v.workers)},()=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{lab,sources,save:v.save}});workers.push(w)
    w.on('error',reject)
    const next=()=>idx<jobs.length?w.postMessage(jobs[idx++]):resolve()
    w.on('message',r=>{if(r.error)return reject(Error(JSON.stringify(r)));rows.push(r)
      if(rows.length%12===0)console.log(rows.length,jobs.length,Math.round((Date.now()-start)/1000)+'s')
      next()})
    next()
  })))
 }finally{await Promise.all(workers.map(w=>w.terminate()))}
 rows.sort((p,q)=>p.a.localeCompare(q.a)||p.b.localeCompare(q.b)||p.seed-q.seed||p.flip-q.flip)
 if(v.out)await writeFile(v.out,JSON.stringify({engine:hash(lab),scripts:Object.fromEntries(Object.entries(sources).map(([k,s])=>[k,Array.isArray(s)?s.map(hash):s?hash(s):null])),rows})+'\n')
 report(rows)
}
