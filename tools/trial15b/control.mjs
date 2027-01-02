import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {existsSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {book,waves,invocation} from './routes.mjs'
import {doctor,verify} from './prepare.mjs'
import {hostTools} from './pipe.mjs'
import {farm} from './farm.mjs'
import {seats,folder,save,encode,digest,trainer,toolsFor} from './seat.mjs'
import {mark,rebuild,blob} from './archive.mjs'
import {judge,rehearse} from './judge.mjs'
import {renderDesk as renderTimeline} from './editor.mjs'
import {need,readJSON} from '../duet/files.mjs'
import {decoder} from '../director/events.mjs'
import {launch} from '../director/process.mjs'

const read=p=>existsSync(p)?readJSON(p):null
const ctrl=(root,id)=>join(folder(root,id),'control')
const active=new Set()
const alive=pid=>{try{process.kill(pid,0);return true}catch{return false}}
function exclusive(root){
 const path=join(root,'host/active.json')
 const previous=read(path)
 if(previous){
   need(Number.isSafeInteger(previous.pid)&&previous.pid>0&&!alive(previous.pid),'主办进程仍在运行')
   unlinkSync(path)
 }
 writeFileSync(path,encode({pid:process.pid}),{flag:'wx'})
 return ()=>{if(read(path)?.pid===process.pid)unlinkSync(path)}
}

export function state(root){
 return seats.map(id=>{
   const dir=ctrl(root,id),c=read(join(dir,'clock.json')),record=read(join(dir,'accepted.json'))
   return {id,model:book[id].model,phase:c?.phase??'ready',
     secondsLeft:c?Math.max(0,Math.ceil((c.end-(c.phase==='running'?Date.now():c.heartbeat))/1000)):3600,
     starts:c?.starts??0,saved:record?.tag.slice(0,12)??'',issue:c?.issue??''}
 })
}
function logWire(dir,tool,line){
 if(!line.includes('usage')&&!line.includes('tokens'))return
 let event
 try{event=JSON.parse(line)}catch{return}
 if(!['step_finish','usage','final','message_end'].includes(event?.type)&&!(event?.type==='status'&&event.phase==='step_end'))return
 const usage=event.usage??event.part?.tokens??event.tokens??{}
 const input=usage.input??usage.input_tokens??usage.inputTokens,output=usage.output??usage.output_tokens??usage.outputTokens
 if(Number.isSafeInteger(input)&&Number.isSafeInteger(output))
   mark(dir,'usage','客户端上报用量',{details:{input,output,tool}})
}
function roster(root){
 const teams=readJSON(join(root,'benchmarks.json'))
 for(const id of seats){
   const dir=ctrl(root,id),c=read(join(dir,'clock.json')),f=read(join(dir,'sealed.json'))
   need(c?.phase==='sealed'&&f&&f.tag===digest(encode(f.team))&&f.at<=c.end,'未取得本席有效卷 '+id)
   teams[id]=f.team
 }
 return teams
}
async function seat(root,id,paths,test,pool){
 const home=folder(root,id),dir=ctrl(root,id),clock=join(dir,'clock.json')
 const prior=read(clock),now=Date.now()
 if(prior?.phase==='sealed')return
 const length=test?.limitMs??3600000
 const gap=prior&&['running','paused'].includes(prior.phase)?Math.max(0,now-prior.heartbeat):0
 const c=prior?{...prior,phase:'running',issue:'',start:prior.start+gap,end:prior.end+gap,heartbeat:now}:
   {phase:'running',start:now,end:now+length,heartbeat:now,starts:0}
 const tick=()=>{c.heartbeat=Date.now();save(clock,c)}
 const paused=reason=>{
   console.log('席位暂停',id,reason);c.issue=reason;c.phase='paused';tick();mark(dir,'pause',reason)
 }
 const accepted=()=>read(join(dir,'accepted.json'))
 function finish(){
   const f=accepted()
   if(!f||f.at>c.end||f.tag!==digest(encode(f.team))){
     c.phase='missing';c.issue='截止前未取得有效卷，待主办核查';tick();mark(dir,'error',c.issue);return
   }
   save(join(dir,'sealed.json'),f)
   c.phase='sealed';tick()
   mark(dir,'stop',f.finish?'选手主动封卷':'到时收取最后有效卷',{tag:f.tag,details:{entry:f.team.default.entry,kits:f.team.default.kits,pilots:f.team.default.pilots}})
 }
 if(prior?.phase==='missing')throw Error(id+' 席没有有效交卷，需主办核查')
 tick()
 mark(dir,prior?'resume':'start',prior?'同席恢复':'计时开始',{details:{seconds:length/1000,model:book[id].model,provider:book[id].provider}})
 const info=join(dir,'identity.json')
 let session=read(info)?.id,empty=0
 const heartbeat=setInterval(tick,3000)
 let close
 try{
   close=await hostTools(root,id,toolsFor(root,id,pool))
   while(Date.now()<c.end&&!accepted()?.finish){
     const prompt=readFileSync(join(root,'neutral/PROMPT.md'),'utf8')
     const remaining=Math.ceil((c.end-Date.now())/1000)
     const text=!session?prompt:'请继续原席任务，当前剩约 '+remaining+' 秒。先查询 status，接着做尚未完成的实测或修正，已有成果继续留底。记录重大变更与失败。最后五分钟用 finish 封卷；如已封卷请停止。'
     let spec
     try{spec=test?test.command(id,session,home,text):invocation(root,id,paths,text,session)}
     catch{return paused('启动或会话索引检查失败')}
     if(Date.now()>=c.end)break
     c.starts++;tick()
     mark(dir,'call',session?'同会话叫回':'发送统一任务',{text,details:{remaining,model:book[id].model}})
     let failed=false
     const handler=decoder(book[id].tool,(type,data)=>{
       if(type==='message'&&data.text)mark(dir,'message','选手公开回复',{text:data.text})
       if(type==='tool'&&data.failed)mark(dir,'error','客户端工具异常',{details:{action:data.op},ms:data.ms})
     },value=>{session=value;save(info,{id:value})},session,book[id].model)
     const child=launch(spec,line=>{
       if(book[id].tool==='opencode'&&line.includes('"sessionId"')&&!line.includes('"sessionID"')){
         try{const row=JSON.parse(line);if(row.sessionId)line=JSON.stringify({...row,sessionID:row.sessionId})}catch{}
       }
       handler.line(line)
       logWire(dir,book[id].tool,line)
     },line=>handler.diagnostic(line))
     active.add(child)
     const deadline=setTimeout(child.stop,Math.max(1,c.end-Date.now()))
     const interrupt=join(dir,'pause.request')
     const watch=setInterval(()=>{if(accepted()?.finish||existsSync(interrupt))child.stop()},3000)
     let result
     try{result=await child.done}
     finally{clearTimeout(deadline);clearInterval(watch);active.delete(child)}
     if(accepted()?.finish||Date.now()>=c.end)break
     if(existsSync(interrupt)){unlinkSync(interrupt);return paused('主办核查通道')}
     const report=handler.report()
     mark(dir,'call','客户端本轮结束',{details:{code:result.code,count:report.frames,status:report.issue||'returned'}})
     failed=result.code!==0||!!result.issue||!!report.issue||!session
     if(failed)return paused(report.issue||'运行异常，保留本席现场')
     empty=report.frames?0:empty+1
     if(empty>=2)return paused('没有收到有效客户端事件')
     if(c.starts>=18)return paused('反复提前退出，待检查客户端')
     await sleep(Math.min(test?20:2500,Math.max(0,c.end-Date.now())))
   }
   await close();close=null
   finish()
 }catch(e){
   paused('本席调度异常')
   throw e
 }finally{clearInterval(heartbeat);if(close)await close();rebuild(dir)}
}
export async function coordinate(root,{confirmed=false,test=null,workers=4}={}){
 root=resolve(root)
 const lock=verify(root)
 const demo=existsSync(join(root,'DEMO'))
 need(test?demo&&lock.mode==='demo':!demo&&lock.mode==='staged'&&confirmed===true,'未获正式发令或演练目录不符')
 const unlock=exclusive(root)
 const paths=readJSON(join(root,'host/paths.json'))
 const pool=farm(trainer(root))
 let refreshing=false
 const refresh=setInterval(async()=>{
   console.log(new Date().toLocaleTimeString(),JSON.stringify(state(root).map(x=>[x.id,x.phase,x.secondsLeft,x.saved])),JSON.stringify(pool.stats()))
   if(refreshing)return
   refreshing=true
   try{await renderTimeline(root)}catch{console.warn('稍后重建时间线')}finally{refreshing=false}
 },60000)
 try{
   if(!test&&state(root).some(x=>x.phase!=='sealed'))await doctor(root)
   for(const wave of waves){
     if(wave.every(k=>state(root).find(r=>r.id===k).phase==='sealed'))continue
     console.log('并行席',wave.join(' + '))
     const settled=await Promise.allSettled(wave.map(async id=>{
       await seat(root,id,paths,test,pool)
       for(let retry=0;retry<3;retry++){
         const s=state(root).find(r=>r.id===id)
         if(test||s.phase!=='paused'||!['限流','连接中断','主办核查通道'].includes(s.issue)||!existsSync(join(ctrl(root,id),'identity.json')))break
         await sleep(s.issue==='主办核查通道'?3000:30000*(retry+1))
         await seat(root,id,paths,test,pool)
       }
     }))
     await renderTimeline(root)
     const errors=state(root).filter(x=>wave.includes(x.id)&&x.phase!=='sealed')
     need(!errors.length&&settled.every(f=>f.status==='fulfilled'),'暂停调度，检查 '+JSON.stringify(errors))
   }
   await pool.close()
   verify(root)
   const opts={teams:roster(root),seeds:readJSON(join(root,'host/openings.json')),engine:trainer(root),workers,
    out:join(root,test?'rehearsal':'results'),onProgress:(done,total)=>{if(done%12===0)console.log('复算',done,total)}}
   const report=await (test?rehearse({...opts,seconds:1,limit:252}):judge(opts))
   await renderTimeline(root)
   console.log('全部完成',report.games)
   return report
 }finally{
   clearInterval(refresh);for(const p of active)p.stop()
   await pool.close();unlock()
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [cmd,dir,flag]=process.argv.slice(2)
 need(dir&&['run','status','timeline'].includes(cmd),'用法 control.mjs status|timeline|run 赛区')
 const root=resolve(dir)
 if(cmd==='status')console.table(state(root))
 if(cmd==='timeline')console.log(await renderTimeline(root))
 if(cmd==='run')await coordinate(root,{confirmed:flag==='--confirmed'})
}
