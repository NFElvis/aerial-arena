import {existsSync,readdirSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {mark,blob,version,safeText} from './archive.mjs'
import {integer,collect,maps,valid,save,encode} from './seat.mjs'
import {need,textFile,inRoot,atom,readJSON} from '../duet/files.mjs'

const resultName=id=>id+'.json'
const names={run:'运行实验脚本',start:'后台练习',jobs:'任务列表',poll:'进度查询',cancel:'取消任务',export:'提取结果',batch:'方案对照',sweep:'自动迭代',wait:'等候实验'}
const short=r=>({plan:r.plan,map:r.map,seed:r.seed,side:r.side,score:r.score,first:r.first,end:r.seconds,hp:r.planes.map(p=>p.life),damage:r.planes.map(p=>p.damage)})
const readOnly=name=>['flight.md','rules.md','prompt.md'].includes(name.toLowerCase())
export function labFor({work,internal,id,pool,status,running}){
 const jobs=new Map(),stop=new AbortController()
 const get=name=>{need(valid(name),'文件名不合法');return textFile(work,name,64000000)}
 const key=()=> 'j'+randomBytes(5).toString('hex')
 const describe=job=>({...job.view,ms:(job.end??Date.now())-job.at})
 const recent=()=>[...jobs.values()].slice(-5).map(describe)
 function getJob(tag){
   const j=jobs.get(tag)
   if(j)return j
   need(/^j[a-f0-9]{10}$/.test(tag),'任务号无效')
   const p=join(internal,'experiments',tag+'.json')
   need(existsSync(p),'找不到本席任务')
   const view=readJSON(p)
   if(view.phase==='running')view.phase='interrupted'
   return {view,at:0,end:view.ms}
 }
 function snapshot(args){
   const files=Object.create(null)
   let bytes=0
   for(const n of readdirSync(work).filter(valid)){
     if(/^j[a-f0-9]{10}\.json$/.test(n)&&!args.includes(n))continue
     bytes+=statSync(inRoot(work,n)).size
     need(bytes<=64000000,'实验输入过大，分批提取数据')
     files[n]=get(n)
   }
   return files
 }
 function write(n,v,job){
   need(valid(n)&&!readOnly(n)&&typeof v==='string'&&v.length<=64000000,'实验输出须为本席合法文本文件')
   running()
   const path=inRoot(work,n),before=existsSync(path)?get(n):undefined
   if(before===v)return
   atom(path,v)
   mark(internal,'write','脚本写入',{file:n,ok:true,before:before===undefined?undefined:blob(internal,before),after:blob(internal,v),details:{job}})
 }
 async function check(team){
   const covered=maps.some(m=>!team.maps[m])
   await pool.batch(id,12+(covered?0:1),n=>({team:n===12?{...team,maps:{}}:team,other:null,map:maps[(n>>1)%6],seed:8100+(n>>1),flip:!!(n%2),seconds:2}),()=>{},stop.signal,2)
 }
 async function script(name,inputs,args,signal,tag){
   need(valid(name)&&/\.(py|js)$/.test(name)&&inputs[name],'需要本席 .js 或 .py 脚本')
   const {runScript}=await import('./script.mjs')
   const time=Date.now()
   const response=await runScript({language:name.endsWith('.py')?'py':'js',code:inputs[name],files:inputs,args,signal,timeoutMs:Math.max(1,Math.min(tag?300000:30000,status().remaining*1000))})
   running()
   mark(internal,'call','完成脚本',{file:name,ms:Date.now()-time,text:safeText(response.stdout,1500),details:{job:tag,script:blob(internal,inputs[name]),out:blob(internal,safeText(response.stdout,100000))}})
   return response
 }
 function persist(j){
   save(join(internal,'experiments',j.view.job+'.json'),describe(j))
 }
 async function simulate(j,plan,inputs,trace=false,foreground=false){
   const v=j.view,signal=j.stop.signal
   need(Array.isArray(plan)&&plan.length,'实验计划必须是非空数组')
   const seen=new Map()
   function team(name){
     if(name==='auto')return null
     if(!seen.has(name))seen.set(name,collect(work,name,inputs))
     return seen.get(name)
   }
   let total=0
   const specs=plan.map((p,k)=>{
     const {map='all',own='team.json',vs='auto',name='p'+(k+1)}=p
     const count=integer(p.count??1,1,10000),seconds=integer(p.seconds??150,1,150),seed=integer(p.seed??1001,1,2147423647)
     need(typeof name==='string'&&name.length<=80&&own!=='auto','方案名过长或缺少本队')
     need(map==='all'||maps.includes(map),'地图无效')
     const group=map==='all'?maps:[map],size=count*group.length*2
     need(!trace||size===2,'trace 每次仅一图一组')
     const start=total;total+=size
     const ownTeam=team(own),other=team(vs)
     return {start,size,group,count,seed,seconds,team:ownTeam,other,own,vs,name,
       tag:version(internal,ownTeam),opponent:other?version(internal,other):'auto'}
   })
   need(total<=120000,'单个计划最多 120000 局，请分批或使用 sweep，无累计局数限制')
   const roster=specs.map(({team,other,...p})=>p)
   const manifest=blob(internal,encode(roster))
   v.total=total;v.done=0;v.points=0;v.round++;v.plan=manifest
   v.tag=specs[0].tag.slice(0,12)
   v.results=resultName(v.job)
   persist(j)
   mark(internal,'call','开始并行试飞',{tag:specs[0].tag,text:v.job+' · '+total+' 局',details:{job:v.job,plan:manifest,count:total}})
   delete v.record
   const rows=[],at=Date.now()
   j.rows=rows
   const find=i=>specs.findLast(p=>p.start<=i)
   let stale=0
   try{
     await pool.batch(id,total,i=>{
       running()
       const p=find(i),n=(i-p.start)>>1
       return {team:p.team,other:p.other,map:p.group[Math.floor(n/p.count)],seed:p.seed+n,flip:!!(i%2),seconds:p.seconds,trace}
     },(r,i)=>{
       running()
       if(trace){
         const path='trace-'+r.side+'.json'
         atom(inRoot(work,path),encode(r.frames));r.trackFile=blob(internal,encode(r.frames));r.trace=path;delete r.frames
       }
       r.plan=find(i).name
       rows[i]=r;v.done++;v.points+=r.score
       if(Date.now()-stale>1500){persist(j);stale=Date.now()}
     },signal,foreground?1:0)
   }finally{
     const kept=rows.filter(Boolean)
     delete j.rows
     if(kept.length){
       const file=encode(kept),record=blob(internal,file)
       v.record=record
       if(status().phase==='running'&&status().remaining>0)atom(inRoot(work,v.results),file)
       const summary={job:v.job,round:v.round,count:total,plan:manifest,record,rows:kept.slice(0,40).map(short)}
       const tag=specs[0].tag
       mark(internal,'practice',trace?'轨迹分析':foreground?'换边练习':'后台试飞 · '+v.job,
         {games:kept.length,points:v.points,ms:Date.now()-at,tag,details:summary,text:'第 '+v.round+' 轮 · '+specs.length+' 方案 · '+kept.length+'/'+total+' 局'})
     }
   }
   return rows
 }
 async function execute(j,args){
   const [task,map='coast',seed='1001',count='1',seconds='150',vs='auto',own='team.json']=args
   const v=j.view
   if(task==='sweep'||task==='run'){
     const inputs=snapshot(args),original={...inputs},dirty=new Set()
     let stdout=''
     for(;;){
       const signal=j.stop.signal
       need(!signal.aborted,'已取消')
       delete inputs['next.json']
       const ret=await script(map,{...inputs},args.slice(2),signal,v.job)
       stdout=ret.stdout
       v.stdout=safeText(stdout,900)
       for(const [name,text] of Object.entries(ret.files)){
         need(valid(name)&&!readOnly(name)&&typeof text==='string','实验输出文件名或格式错误 '+name)
         inputs[name]=text;dirty.add(name)
       }
       if(task==='run'||!inputs['next.json'])break
       const rows=await simulate(j,JSON.parse(inputs['next.json']),inputs)
       inputs['previous.json']=encode(rows)
     }
     const saved=[],skipped=[]
     for(const n of dirty){
       if(task==='sweep'&&['next.json','previous.json'].includes(n))continue
       if((existsSync(inRoot(work,n))?get(n):undefined)!==original[n]){skipped.push(n);continue}
       write(n,inputs[n],v.job);saved.push(n)
     }
     v.saved=saved.slice(0,40);v.skipped=skipped
     return {stdout:safeText(stdout,14000),saved,skipped}
   }
   const fg=task==='practice'||task==='trace'
   const plan=task==='batch'?JSON.parse(get(map)):[{map,seed,count,seconds,vs,own}]
   const rows=await simulate(j,plan,null,task==='trace',fg)
   if(fg){
     running()
     atom(inRoot(work,'practice.json'),encode(rows))
     return {points:v.points,games:v.done,rows:rows.slice(0,40).map(short),details:'practice.json',job:v.job}
   }
 }
 function launch(args){
   const job=key(),view={job,task:args[0],phase:'running',round:0,total:0,done:0,points:0}
   const j={view,at:Date.now(),stop:new AbortController()}
   jobs.set(job,j);persist(j)
   j.done=execute(j,args).then(x=>{view.phase='done';return x},e=>{
     view.phase=j.stop.signal.aborted?'cancelled':'failed';view.error=safeText(e.message,500)
     mark(internal,'error',view.phase==='cancelled'?'任务取消':'实验失败',{file:valid(args[1])?args[1]:undefined,text:job+' '+view.error,ok:false})
   }).finally(()=>{j.end=Date.now();persist(j)})
   return j
 }
 async function handle(args,meta){
   const [task,arg]=args
   if(task==='jobs')return [...jobs.values()].slice(-40).map(describe)
   if(['poll','wait','cancel','export'].includes(task)){
     const j=getJob(arg)
     if(task==='cancel')j.stop?.abort()
     if(task==='wait'&&j.done)await Promise.race([j.done,wait(integer(args[2]??10,1,45)*1000,null,{ref:false})])
     if(task==='export'){
       need(j.view.results&&(j.rows?.length||j.view.record),'尚无已完成的局')
       const rows=j.rows?j.rows.filter(Boolean):JSON.parse(textFile(internal,j.view.record,500000000))
       const offset=integer(args[3]??0,0,100000000),limit=integer(args[4]??10000,1,10000)
       const out=rows.slice(offset,offset+limit)
       write(args[2],encode(out),arg)
       return {file:args[2],count:out.length}
     }
     return describe(j)
   }
   need(['run','practice','trace','start','batch','sweep'].includes(task),'可用 status/check/run/practice/trace/start/jobs/poll/wait/cancel/export/batch/sweep/note/submit/finish')
   if(['batch','run','sweep'].includes(task))meta.file=arg
   const j=launch(args)
   meta.details={job:j.view.job}
   if(['practice','trace','run'].includes(task)){
     const result=await j.done
     need(j.view.phase==='done',j.view.error||'执行失败')
     return {...result,...status()}
   }
   return describe(j)
 }
 async function close(){
   stop.abort()
   for(const j of jobs.values())j.stop.abort()
   await Promise.allSettled([...jobs.values()].map(j=>j.done))
 }
 return {check,handle,close,recent,names}
}
