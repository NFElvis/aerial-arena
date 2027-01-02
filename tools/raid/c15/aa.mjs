// Portable, offline pair tests. Pass pilot text to QuickJS, never to Node.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {parseArgs} from 'node:util'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {settings,play,practiceRound,buildEngine,loadEngine} from './tools/raid/train.mjs'
import {height,sight,section,laneOf,Moments15c} from './terrain.mjs'
const root=dirname(fileURLToPath(import.meta.url)),read=f=>readFileSync(f,'utf8').replace(/^\uFEFF/,'')
const maps=['coast','canyon','fjord','city','caldera','pillars']
const digest=x=>createHash('sha256').update(x).digest('hex')
function number(s,min,max){
 const n=Number(s)
 if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('数值范围 '+min+' 至 '+max)
 return n
}
function team(path,list){
 const dir=dirname(resolve(path)),cfg=JSON.parse(read(path)),sources={}
 const plans={}
 if(!cfg.default||Object.keys(cfg.maps??{}).some(k=>!maps.includes(k)))throw Error('检查 default 与 maps')
 for(const map of list){
   const p=cfg.maps?.[map]??cfg.default
   if(p.pilots?.length!==2||p.kits?.length!==2||!Array.isArray(p.pilots)||!Array.isArray(p.kits))throw Error('每队需要两份驾驶程序和两套配装 '+map)
   for(const name of p.pilots){
     if(typeof name!=='string'||!name.endsWith('.js')||name.includes('..')||/[\\/:]/.test(name))throw Error('程序文件应在配置同目录，使用简单的 .js 文件名')
     const raw=sources[name]??=read(resolve(dir,name))
     if(!raw.trim()||raw.length>32768)throw Error(name+' 长度不合规')
   }
   plans[map]={kits:p.kits,pilots:p.pilots,entry:p.entry??'cruise'}
 }
 return {plans,sources,id:digest(JSON.stringify([plans,sources]))}
}
const builtins=JSON.parse(read(resolve(root,'tools/raid/opponents.json')))
function opponent(code,list){
 if(code==='target'){
   const raw=read(resolve(root,'target.js'))
   return {id:'target',label:'规避靶',signature:digest(raw),sources:{dodge:raw},
     plans:Object.fromEntries(list.map(m=>[m,{pilots:['dodge'],kits:['falcon:classic:FF------']}]))}
 }
 if(!Object.hasOwn(builtins,code)){
   if(!code.toLowerCase().endsWith('.json'))throw Error('--vs 可用 target、regular、ridge、pass 或自备 team.json')
   return team(code,list)
 }
 const {label,plan,sources}=builtins[code]
 return {id:code,label,signature:digest(JSON.stringify(builtins[code])),sources,plans:Object.fromEntries(list.map(map=>[map,plan]))}
}
function trace(e,log,ours){
 let moments,last=[],gun=[],tail=0,emptyAt=0
 function frame(s){
   moments??=new Moments15c(s.p.length)
   if(s.tick)moments.record(s)
   const t=s.tick/60,sec=Math.round(t*100)/100
   if(s.tick%6===0){
    let flat=false
    for(const i of ours){
     const a=s.p[i],m=log.seats[ours.indexOf(i)]
     if(!a.life)continue
     const v=e.senseRaid(s,i),b=s.target[i],u=last[i]
     const y=Math.sin(a.yaw-(u?.yaw??a.yaw)),dir=v.visible&&v.target.range<950&&Math.abs(a.vy)<40&&Math.abs(y)>.016?Math.sign(y):0
     const turn=dir&&dir===u?.dir?u.turn+1:0
     m.longestTurn=Math.max(m.longestTurn,turn/10)
     if(turn>=100)flat=true
     if(v.visible){
       m.visibleTicks++
       if(!u?.seen||b!==u.id)log.events.push([sec,i,'目视',b])
       if(v.inRange){m.windowTicks++;if(!u?.window||b!==u.id)log.events.push([sec,i,'主炮射界',b])}
       if(v.locked&&(!u?.lock||b!==u.id))log.events.push([sec,i,'锁定',b])
     }else if(u?.seen)log.events.push([sec,i,'失去目视',u.id])
     last[i]={id:b,yaw:a.yaw,seen:v.visible,dir,turn,window:v.inRange,lock:v.locked}
    }
    if(flat)tail++
   }
   for(const i of ours){
     const a=s.p[i]
     if(a.shots>(gun[i]??0)&&sec-(log.seats[ours.indexOf(i)].lastShot??-2)>.55)log.events.push([sec,i,'主炮射击',s.target[i]])
     if(a.shots>(gun[i]??0))log.seats[ours.indexOf(i)].lastShot=sec
     gun[i]=a.shots
   }
   for(const q of s.events){
     if(q.type==='hit'&&q.value>0)emptyAt=t
     if(['hit','kill','crash','request','launch','radio'].includes(q.type))log.events.push([sec,q.actor,q.type,q.target,q.weapon??q.detail??'',q.value??0])
   }
   if(s.winner){log.moments=ours.map(id=>({id,events:moments.bySeat[id]}));log.stallSeconds=tail/10;log.noHitEnd=Math.round((t-emptyAt)*100)/100}
 }
 return {...e,createRaid(c){const s=e.createRaid(c);frame(s);return s},stepRaid(s,c){e.stepRaid(s,c);frame(s)}}
}
async function battle(e,j){
 const {map,flip,seed,name,seconds}=j,tests=workerData.teams
 const sides=flip?['enemy',name]:[name,'enemy']
 const [blue,red]=sides.map(id=>tests[id].plans[map])
 const flags=['--rules','R15C','--red',String(red.kits.length),'--team',String(blue.kits.length),'--seconds',String(seconds),'--seed',String(seed),'--map',map]
 const pilots=[],ours=[]
 for(const [i,p] of [blue,red].entries()){
   if(p.kits.length>1)flags.push(i?'--redEntry':'--entry',p.entry)
   for(const [k,kit] of p.kits.entries()){
     flags.push((i?'--redKit':'--kit')+(k+1),kit)
     const id=!i?k+1:!k?0:blue.kits.length+k
     if(sides[i]===name)ours.push(id)
     pilots.push({id,source:tests[sides[i]].sources[p.pilots[k]]})
   }
 }
 const {config}=await settings(flags)
 const {row,tape,log}=await practiceRound(config,async()=>{
   const log={events:[],seats:ours.map(id=>({id,windowTicks:0,visibleTicks:0,longestTurn:0}))}
   const sim=j.detail?trace(e,log,ours):e
   return {...await play(sim,config,pilots,j.save),log:j.detail?log:undefined}
 })
 const score=row.winner==='draw'?.5:+(row.winner===(flip?'boss':'team'))
 return {map,seed,lane:laneOf(seed),side:flip?'red':'blue',name,score,seconds:row.seconds,winner:row.winner,ours,
   damage:ours.reduce((n,i)=>n+row.planes[i].damage,0),planes:row.planes,retry:!!row.hostRetry,log,tape}
}
async function main(){
 const [action='help',...args]=process.argv.slice(2)
 if(action==='help'){console.log(read(resolve(root,'先读我.md')));return}
 if(action==='list'){
   console.table([{id:'target',label:'规避靶',style:'一架，只闪避'},...Object.entries(builtins).map(([id,b])=>({id,label:b.label,style:b.style}))])
   return
 }
 if(action==='map'){
   const [map,...rest]=args,x=rest.map(Number)
   if(x.length===2)console.log(JSON.stringify(height(map,...x)))
   else if(x.length===6){
     const a=x.slice(0,3),b=x.slice(3),{length,minClearance,firstBlock}=section(map,[a,b])
     console.log(JSON.stringify({sight:sight(map,a,b),length,minClearance,firstBlock}))
   }else throw Error('map 地图 x z 或 map 地图 x1 y1 z1 x2 y2 z2')
   return
 }
 if(!['test','check'].includes(action))throw Error('使用 node aa.mjs help')
 const {values:v}=parseArgs({args,options:Object.fromEntries(['team','before','vs','map','seed','pairs','seconds','workers','out','seat','detail','save','lanes'].map(k=>[k,{type:['save','detail','lanes'].includes(k)?'boolean':'string'}]))})
 const list=v.map==='all'||action==='check'?maps:[v.map??'coast']
 if(!list.every(m=>maps.includes(m)))throw Error('地图无效')
 const mine=team(v.team??'team.json',list)
 const code=v.vs??(action==='check'||v.seat!==undefined?'target':'regular')
 const teams={now:mine,enemy:opponent(code,list)}
 if(v.before)teams.old=team(v.before,list)
 const names=teams.old?['old','now']:['now']
 if(v.seat!==undefined){
   if(code!=='target')throw Error('单机校准仅支持 --vs target')
   const k=number(v.seat,1,2)-1
   for(const id of names)for(const p of Object.values(teams[id].plans)){p.pilots=[p.pilots[k]];p.kits=[p.kits[k]]}
 }
 if(v.lanes&&(v.pairs!==undefined||action==='check'))throw Error('--lanes 单独用于 test，每图四个开局')
 const n=action==='check'?1:v.lanes?4:number(v.pairs??1,1,100000)
 const first=number(v.seed??159100,1,2147483647-n*list.length)
 const seconds=action==='check'?3:number(v.seconds??150,1,360)
 const jobs=[]
 let seed=first
 for(let k=0;k<n;k++)for(const map of list){
   if(v.lanes)while(laneOf(seed)!==k+1)seed++
   if(seed>2147483647)throw Error('请减小起始编号')
   for(const flip of [false,true])for(const name of names){
     jobs.push({map,seed,flip,name,seconds,detail:!!v.detail,save:!!v.save})
   }
   seed++
 }
 const count=Math.min(jobs.length,number(v.workers??Math.max(1,availableParallelism()-2),1,Number.MAX_SAFE_INTEGER))
 const out=resolve(v.out??'runs/'+new Date().toISOString().replace(/[:.]/g,'-'))
 mkdirSync(dirname(out),{recursive:true});mkdirSync(out)
 const save=(key,data)=>writeFileSync(resolve(out,key),JSON.stringify(data)+'\n',{flag:'wx'})
 const enemy=teams.enemy,opponentId=enemy.label?{id:enemy.id,name:enemy.label,signature:enemy.signature}:{id:enemy.id,name:code}
 save('setup.json',{version:'AA-R15C',first,n,seconds,options:v,opponent:opponentId,teams:{...teams,enemy:enemy.label?opponentId:enemy}})
 const workers=[],rows=[]
 let next=0
 try{
   await Promise.all(Array.from({length:count},()=>new Promise((ok,fail)=>{
     const w=new Worker(new URL(import.meta.url),{workerData:{teams}})
     workers.push(w)
     let index=-1
     function run(){index=next++;if(index>=jobs.length)return ok();w.postMessage(jobs[index])}
     w.on('error',fail);w.on('exit',()=>{if(index<jobs.length)fail(Error('工作进程提前退出'))})
     w.on('message',r=>{
       try{
        if(r.error)throw Error(JSON.stringify(jobs[index])+' '+r.error)
        if(r.tape){const id=r.name+'-'+r.map+'-'+r.seed+'-'+r.side+'.raid.json';save(id,r.tape);delete r.tape;r.replay=id}
        rows[index]=r;run()
       }catch(e){fail(e)}
     });run()
   })))
 }finally{await Promise.all(workers.map(w=>w.terminate()))}
 const summary=[]
 for(const map of list)for(const name of names){
   const g=rows.filter(r=>r.map===map&&r.name===name)
   const mean=f=>Math.round(g.reduce((n,r)=>n+f(r),0)/g.length*10)/10
   const wins=g.filter(r=>r.score===1).length,draws=g.filter(r=>r.score===.5).length
   summary.push({map,name,games:g.length,wins,draws,losses:g.length-wins-draws,points:wins+draws/2,
     avgDamage:mean(r=>r.damage),avgHealth:mean(r=>r.ours.reduce((n,i)=>n+r.planes[i].life,0)/r.ours.length),
     noHit:g.filter(r=>!r.damage).length,timeout:g.filter(r=>r.seconds===seconds).length})
 }
 const changed=[]
 if(teams.old)for(let i=0;i<rows.length;i+=2){
   const a=rows[i],b=rows[i+1]
   if(a.score!==b.score)changed.push({map:a.map,side:a.side,seed:a.seed,from:a.score,to:b.score})
 }
 save('report.json',{opponent:opponentId,summary,changed,rows})
 console.log('本批对手　'+opponentId.name)
 if(action==='check')console.log('基础检查通过　'+rows.length+' 局')
 else console.table(summary)
 if(teams.old)console.log('改善',changed.filter(r=>r.from<r.to).length,'退步',changed.filter(r=>r.from>r.to).length)
 console.log(out)
}
if(isMainThread)main().catch(e=>{console.error(e.message);process.exitCode=1})
else{
 const e=await loadEngine(await buildEngine())
 parentPort.on('message',async j=>{try{parentPort.postMessage(await battle(e,j))}catch(err){parentPort.postMessage({error:err.message})}})
}
