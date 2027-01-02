import {Worker,workerData,parentPort} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {pathToFileURL} from 'node:url'
import {game} from './seat.mjs'
import {safeText} from './archive.mjs'

if(workerData?.lab15){
 const api=await import(pathToFileURL(workerData.lab15))
 const engine=await api.loadEngine(await api.buildEngine())
 parentPort.on('message',async q=>{
   try{
     const row=await game(api,engine,q.team,q.other,q.map,q.seed,q.flip,q.seconds,q.trace)
     parentPort.postMessage({row})
   }catch(e){parentPort.postMessage({error:safeText(e.message,700)})}
 })
 parentPort.postMessage({ready:true})
}

// Work-conserving dispatch. Count busy threads first, then rotate at equal load.
// Only one game per worker is in flight so a newly active seat can catch up.
export function farm(trainer,width=Math.max(1,availableParallelism()-2)){
 const pool=[],seats=new Map(),tasks=new Set()
 let closed=false,last='',next=0,failed=0
 function work(id){
   if(!seats.has(id))seats.set(id,{id,busy:0,peak:0,count:0,queue:[],turn:0})
   return seats.get(id)
 }
 function stats(){
   return {width,live:pool.length,seats:Object.fromEntries([...seats].map(([id,s])=>[id,{busy:s.busy,peak:s.peak,count:s.count,queued:s.queue.length}]))}
 }
 function finish(t,err){
   if(!tasks.delete(t))return
   t.signal?.removeEventListener('abort',t.abort)
   const i=t.s.queue.indexOf(t)
   if(i>=0)t.s.queue.splice(i,1)
   if(err)t.reject(err)
   else t.resolve()
 }
 function done(w,msg){
   const t=w.task
   if(!t)return
   w.task=null;t.s.busy--
   if(tasks.has(t)){
     if(msg.error)finish(t,Error(msg.error))
     else try{
       t.s.count++;t.row(msg.row,w.ix)
       if(++t.finished===t.total)finish(t)
     }catch(e){finish(t,e)}
   }
 }
 function worker(){
   const p=new Worker(new URL(import.meta.url),{workerData:{lab15:trainer},execArgv:[]})
   const w={p,ready:false,task:null};pool.push(w)
   p.on('message',m=>{if(m.ready)w.ready=true;else done(w,m);pump()})
   p.on('error',e=>{w.error=safeText(e.message);w.ready=false})
   p.on('exit',()=>{
     pool.splice(pool.indexOf(w),1)
     done(w,{error:w.error||'练习线程中断'})
     if(!closed&&++failed>width*2){closed=true;for(const t of tasks)finish(t,Error('练习线程异常'))}
     pump()
   })
 }
 function pump(){
   if(closed||!tasks.size)return
   const demand=Array.from(tasks).reduce((a,t)=>a+t.total-t.finished,0)
   while(pool.length<Math.min(width,demand))worker()
   for(const w of pool){
    if(!w.ready||w.task)continue
    const r=[...seats.values()].filter(s=>s.queue.length).sort((a,b)=>a.busy-b.busy||+(a.id===last)-+(b.id===last))
    if(!r.length)return
    const s=r[0]
    s.queue.sort((a,b)=>b.priority-a.priority||a.order-b.order)
    const t=s.queue.shift()
    const i=t.sent++
    if(t.sent<t.total){t.order=++next;s.queue.push(t)}
    last=s.id;w.ix=i;w.task=t;s.busy++;s.peak=Math.max(s.peak,s.busy)
    try{w.p.postMessage(t.item(i))}catch(e){done(w,{error:e.message});queueMicrotask(pump)}
   }
 }
 function batch(id,total,item,row,signal,priority=0){
   return new Promise((resolve,reject)=>{
     if(closed||signal?.aborted)return reject(Error('任务已取消'))
     const s=work(id)
     const t={s,total,item,row,signal,priority,resolve,reject,sent:0,finished:0,order:++next}
     t.abort=()=>{finish(t,Error('任务已取消'));pump()}
     signal?.addEventListener('abort',t.abort,{once:true})
     tasks.add(t);s.queue.push(t);pump()
   })
 }
 async function close(){
   closed=true
   for(const t of tasks)finish(t,Error('开发结束'))
   await Promise.all(pool.map(w=>w.p.terminate()))
 }
 return {batch,close,stats}
}
