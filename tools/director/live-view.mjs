// Independent read-only presentation for an already running director.
// Only the dedicated HTML and its own process lock are written.
import {existsSync,readFileSync,unlinkSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {readPlan,checkReturn,load} from './meet.mjs'
import {readProgress,running} from './director.mjs'
import {snapshot,page} from './dashboard.mjs'
import {persist} from '../duet/persist.mjs'
import {need,inRoot} from '../duet/files.mjs'

export function liveState(meet,plan){
  const state=readProgress(meet,plan)
  let active=running(meet.home)
  for(const id of meet.seats){
    const s=state.seats[id]
    if(s.status==='待处理'&&s.thread&&s.phase==='first'){
      const dir=inRoot(meet.home,'resume-'+id)
      if(!existsSync(dir))continue
      const marker=inRoot(dir,'checkpoint.json')
      if(!existsSync(marker))continue
      const t=load(marker)
      if(t.binding!==state.binding||t.seat.thread!==s.thread||t.seat.phase!==s.phase)continue
      state.seats[id]=t.seat
      if(running(dir)){
        active=true
        state.stage='首轮开发 · '+id+' 席原会话接续'
        state.status='运行中'
        state.log.push({at:t.at,text:id+' 席 · '+t.seat.status+' · 原会话接续'})
      }
    }
    if(plan.players[id].tool!=='file'||s.status!=='等待异地交卷')continue
    try{
      const r=checkReturn(meet,id,s.phase,true)
      if(!r)continue
      s[s.phase]={began:r.start,deadline:r.deadline,closed:r.closed,version:r.receipt.version,used:r.used}
      s.status='已收到交卷'
    }catch{s.problem='交卷待核对'}
  }
  if(!active&&state.status==='运行中')state.status='已中断'
  return state
}

export async function watch(name,once=false){
  const {meet,plan}=await readPlan(name,{viewOnly:true})
  const target=join(meet.home,'live.html')
  const lock=join(meet.home,'live-view.pid')
  const template=new URL('./dashboard.html',import.meta.url)
  const update=()=>{
    const state=liveState(meet,plan)
    const data=snapshot(meet,plan,state)
    persist(target,page(data,readFileSync(template,'utf8')))
    return state.status
  }
  if(once){update();return}
  if(existsSync(lock)){
    const pid=Number(readFileSync(lock,'utf8'))
    need(Number.isSafeInteger(pid)&&pid>0,'看板进程号有误')
    try{process.kill(pid,0);throw Error('已有新版实时看板')}catch(e){if(e.code!=='ESRCH')throw e}
    unlinkSync(lock)
  }
  writeFileSync(lock,String(process.pid),{flag:'wx'})
  let stop=false,failures=0,idle=0
  const halt=()=>{stop=true}
  process.on('SIGINT',halt);process.on('SIGTERM',halt)
  try{
    while(!stop){
      try{
        const status=update()
        failures=0
        // Leave a short grace period for an orderly handoff to the next director.
        idle=status==='运行中'?0:idle+1
        if(status==='已完成'||idle>=60)break
      }catch{
        if(++failures>=6)throw Error('看板连续读取失败，最后一帧已保留')
      }
      await delay(4000)
    }
  }finally{
    if(readFileSync(lock,'utf8')===String(process.pid))unlinkSync(lock)
    process.off('SIGINT',halt);process.off('SIGTERM',halt)
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  await watch(process.argv[2],process.argv[3]==='--once')
