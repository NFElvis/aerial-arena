import {readFileSync,existsSync,mkdirSync,writeFileSync,appendFileSync,readdirSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isMainThread} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {randomUUID} from 'node:crypto'
import {unzipSync,zipSync} from 'fflate'
import {collect,encode,digest,integer,maps} from '../trial15b/seat.mjs'
import {farm} from '../trial15b/farm.mjs'
import {need,atom,readJSON,textFile,inRoot} from '../duet/files.mjs'

const base=dirname(fileURLToPath(import.meta.url)),dir=join(base,'records'),clock=join(dir,'clock.json')
const api=join(base,'kit/train.mjs'),now=()=>Date.now()
const left=c=>Math.max(0,Math.ceil((c.end-now())/1000))
const log=(action,extra={})=>appendFileSync(join(dir,'events.jsonl'),encode({at:now(),action,...extra}))
const out=x=>console.log(JSON.stringify(x))
function unpack(){
 const files=unzipSync(Buffer.from(GUEST_FILES,'base64'))
 for(const [name,body] of Object.entries(files)){
   const path=inRoot(base,name)
   if(existsSync(path)){
     if(name==='main.js'||name==='team.json')need(existsSync(clock),'请在空目录首次开始，不覆盖已有选手文件')
     else need(digest(readFileSync(path))===digest(body),'固定资料已改变 '+name)
     continue
   }
   need(!existsSync(clock),'已开赛但缺少文件 '+name)
   atom(path,body)
 }
}
function validKit(){
 for(const [name,sha] of Object.entries(KIT_SHA))
   need(digest(readFileSync(inRoot(base,name)))===sha,'工具文件不符 '+name)
}
function last(c){
 if(!existsSync(dir))return
 const n=readdirSync(dir).filter(f=>/^submit-\d{13}-[a-f0-9]+\.json$/.test(f)).sort().at(-1)
 if(!n)return
 const receipt=readJSON(inRoot(dir,n))
 need(receipt.at>=c.start&&receipt.at<=c.end&&digest(encode(receipt.team))===receipt.tag,'提交校验未通过')
 return receipt
}
function pack(c){
 const f=last(c)
 need(f,'尚无有效提交。需在截止前执行 node arena.mjs submit。')
 const contents=Object.create(null)
 const add=(name,text)=>contents[name]=Buffer.from(text)
 add('sealed.json',encode(f))
 add('team.json',JSON.stringify({default:f.team.default,maps:f.team.maps},null,2)+'\n')
 for(const [name,text] of Object.entries(f.team.sources)){
   need(/^[a-zA-Z][a-zA-Z0-9_-]{0,45}\.js$/.test(name),'脚本名异常')
   add(name,text)
 }
 if(f.notes)add('notes.md',textFile(dir,f.notes,160000))
 for(const name of readdirSync(dir)){
   if(/^(?:clock\.json|events\.jsonl|(?:submit-\d{13}-[a-f0-9]+|game-[\da-f-]+|plan-[a-f0-9]+)\.json)$/.test(name))
     add('records/'+name,readFileSync(inRoot(dir,name)))
 }
 for(const n of readdirSync(join(dir,'blobs')))if(/^[a-f0-9]{64}\.txt$/.test(n))add('records/blobs/'+n,readFileSync(inRoot(dir,'blobs/'+n)))
 atom(join(base,'Opus56-return.zip'),zipSync(contents,{level:4}))
 out({file:'Opus56-return.zip',submitted:f.tag,notes:!!f.notes,remaining:left(c)})
}
async function play(c,task,args){
 const testing=task==='check'||task==='submit',trace=task==='trace'
 const [map='all',seed='1001',count='1',seconds='150',vs='auto',own='team.json']=args
 const input=task==='batch'?JSON.parse(textFile(base,args[0],8000000)):testing?[{seconds:2}]:[{map,seed,count,seconds,vs,own}]
 need(Array.isArray(input)&&input.length,'计划应为非空数组')
 const cache=new Map(),id=randomUUID()
 const pick=name=>{
   if(!cache.has(name)){
     const team=collect(base,name),tag=digest(encode(team))
     cache.set(name,{team,tag})
     const path=join(dir,'plan-'+tag+'.json')
     if(!existsSync(path))atom(path,encode(team))
   }
   return cache.get(name)
 }
 let total=0,done=0
 const plans=input.map((p,index)=>{
   const a=pick(p.own??'team.json'),b=p.vs&&p.vs!=='auto'?pick(p.vs):null
   const group=!p.map||p.map==='all'?maps:[p.map]
   need(group.every(m=>maps.includes(m)),'地图不在六图之中')
   const count=integer(p.count??1,1,10000),seed=integer(p.seed??1001,1,2147423647),seconds=integer(p.seconds??150,1,150)
   const start=total,size=2*group.length*count
   total+=size
   need(!trace||size===2,'轨迹模式仅一图一组')
   return {name:String(p.name??'p'+(index+1)).slice(0,80),group,count,seed,seconds,start,size,tag:a.tag,opponent:b?.tag??'auto',team:a.team,other:b?.team??null}
 })
 need(total<=120000,'单批请分成不超过 120000 局的任务')
 const threads=process.env.ARENA_WORKERS?integer(process.env.ARENA_WORKERS,1,availableParallelism()):Math.max(1,availableParallelism()-2)
 const pool=farm(api,threads),rows=[],signal=new AbortController()
 const until=setTimeout(()=>signal.abort(),Math.max(1,c.end-now()))
 const find=i=>plans.findLast(p=>p.start<=i)
 const progress=setInterval(()=>console.error('进度',done,'/',total,'剩余秒数',left(c)),20000)
 log('start-'+task,{id,total,threads,plans:plans.map(({team,other,...p})=>p)})
 try{
   const extra=testing&&maps.every(m=>plans[0].team.maps[m])
   await pool.batch('guest',total+Number(extra),i=>{
     const p=find(i),j=(i-p.start)>>1
     if(i===total)return {team:{...p.team,maps:{}},other:null,map:'coast',seed:1010,seconds:2,flip:false}
     return {team:p.team,other:p.other,map:p.group[Math.floor(j/p.count)],seed:p.seed+j,seconds:p.seconds,flip:!!(i%2),trace}
   },(row,i)=>{if(i<total){rows[i]={plan:find(i).name,...row};done++}},signal.signal)
 }finally{
   clearTimeout(until);clearInterval(progress);await pool.close()
   if(!testing&&done){
     const file='game-'+id+'.json'
     atom(join(dir,file),encode(rows.filter(Boolean)))
     log('result',{id,file,done,total})
     console.error('逐局数据 records/'+file)
   }
 }
 need(left(c)>0,'计时已结束，执行 pack 导出最后一版')
 if(testing){
   const {team,tag}=plans[0]
   let notes=null
   if(task==='submit'){
     if(existsSync(join(base,'notes.md'))){
       const text=textFile(base,'notes.md',160000)
       notes='blobs/'+digest(text)+'.txt'
       atom(join(dir,notes),text)
     }
     const at=now()
     need(at<c.end,'已到时，请执行 pack')
     atom(join(dir,'submit-'+at+'-'+tag+'.json'),encode({at,tag,team,notes,finish:false}))
   }
   log(task,{tag})
   out({checked:total,submitted:task==='submit',tag,notes:!!notes,remaining:left(c)})
 }else{
   for(const p of plans){
     const group=rows.slice(p.start,p.start+p.size)
     out({name:p.name,games:p.size,wins:group.filter(r=>r.score===1).length,draws:group.filter(r=>r.score===.5).length,losses:group.filter(r=>r.score===0).length,remaining:left(c)})
   }
 }
}
async function main(){
 const [task,...args]=process.argv.slice(2)
 need(Number(process.versions.node.split('.')[0])>=22,'请使用 Node.js 22 或 24')
 if(task==='start'){
   unpack();validKit()
   mkdirSync(join(dir,'blobs'),{recursive:true})
   if(!existsSync(clock)){
     const start=now()
     writeFileSync(clock,encode({rules:'AA-R15B',model:'claude-opus-5-6',start,end:start+3600000,kit:KIT_SHA}),{flag:'wx'})
     log('start')
     console.log('已开始，阅读 RULES.md 和 FLIGHT.md。')
   }
 }
 need(existsSync(clock),'先运行 node arena.mjs start')
 const c=readJSON(clock)
 need(c.rules==='AA-R15B'&&c.end-c.start===3600000&&now()>=c.start,'时钟异常')
 if(task==='start'||task==='status')return out({remaining:left(c),saved:last(c)?.tag??null,deadline:new Date(c.end).toISOString()})
 if(task==='pack')return pack(c)
 need(left(c)>0,'已到时，请运行 node arena.mjs pack')
 if(task==='note'){
   const text=args.join(' ').trim()
   need(text&&text.length<=400,'手记限 1 到 400 字')
   log('note',{text})
   return out({recorded:true,remaining:left(c)})
 }
 need(['check','practice','trace','batch','submit'].includes(task),'命令 start status check practice trace batch note submit pack')
 validKit()
 await play(c,task,args)
}
if(isMainThread)main().catch(e=>{
 const message=String(e.message).split('\n')[0].replaceAll(base,'[work]').slice(0,300)
 console.error(message)
 if(existsSync(clock))log('error',{task:String(process.argv[2]||'').slice(0,32),message})
 process.exitCode=1
})
