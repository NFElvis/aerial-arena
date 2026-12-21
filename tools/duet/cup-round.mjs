// One immutable draw per match. A worker writes the raw and public copies
// atomically before reporting. There is no all-replay ZIP or unbounded IPC.
import {Worker} from 'node:worker_threads'
import {mkdirSync,readFileSync,writeFileSync,appendFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {availableParallelism} from 'node:os'
import {commitment,plan} from './cup-policy.mjs'
import {sha} from '../invite/draw.mjs'
import {privateFile,publicFile} from '../invite/io.mjs'
import {finalStandings,overview,scoresCSV,csv} from '../invite/summary.mjs'
import {eventColumns} from '../invite/review.mjs'
import {register} from '../../src/contest.ts'
import {persist} from './persist.mjs'
import {need,newID} from './files.mjs'

export function checkedIndex(dir,state,phase){
  const bytes=readFileSync(publicFile(dir,phase,'index.json'))
  need(sha(bytes)===state.reports[phase]?.indexHash,'本轮索引与记录不符，请检查备份')
  return JSON.parse(bytes)
}
const block=12
// Small jobs also keep all cores busy for a two-seat event. Each job
// reads just its own submissions and returns summaries, never full tapes.
export async function runCupStage(meet,phase,{jobs=4,verify=false,progress=()=>{}}={}){
  const {state,dir}=meet
  const {config,judge,session,kitHash,name,commitments}=state
  const seats=meet.ready(phase),key=state.keys[phase],commit=commitments[phase]
  need(Number.isInteger(jobs)&&jobs>0&&jobs<=12,'并行数须为 1 至 12')
  need(commit===commitment(config,phase,key),'开局承诺不符')
  const games=plan(config,phase,key,seats)
  const source={},kits={}
  for(const id of phase==='compare'?seats.flatMap(k=>[k+'1',k+'2']):seats){
    const k=phase==='compare'?(id[1]==='1'?'first':'final'):phase
    source[id]=meet.copy(id[0],k)
    kits[id]=(await register(source[id])).card.kit
  }
  const out=publicFile(dir,phase),sub=privateFile(dir,phase,'results')
  const original=verify?checkedIndex(dir,state,phase):null
  if(!verify){
    mkdirSync(join(out,'replays'),{recursive:true})
    mkdirSync(join(out,'events'),{recursive:true})
    mkdirSync(sub,{recursive:true})
  }
  const rows=Array(games.length),count=Math.min(jobs,availableParallelism(),Math.ceil(games.length/block))
  let next=0,done=0,stop=false,events=0
  // Allow restart at any point, including after a partial file write.
  const data={judge,session,phase,source,out,sub,verify,dir,mode:config.mode}
  function write(path,body){
    if(verify)need(sha(readFileSync(path))===sha(body),'复核时内容不符 '+path)
    else persist(path,body)
  }
  async function queue(){
    const worker=new Worker(new URL('./cup-worker.mjs',import.meta.url),{workerData:data,execArgv:[],
      resourceLimits:{maxOldGenerationSizeMb:384,stackSizeMb:5}})
    try{
      while(!stop&&next<games.length){
        const start=next;next+=block
        const list=games.slice(start,start+block)
        const got=await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>finish(Error('计算长时间没有响应，请重开一键办赛继续')),90000)
          function finish(err,result){
            clearTimeout(timer)
            worker.off('error',fail);worker.off('exit',died);worker.off('message',receive)
            if(err)reject(err);else resolve(result)
          }
          function fail(e){finish(e)}
          function died(){finish(Error('计算线程退出'))}
          function receive(x){if(x.beat)timer.refresh();else finish(x.error?Error(x.error):null,x)}
          worker.once('error',fail);worker.once('exit',died);worker.on('message',receive)
          worker.postMessage(list)
        })
        need(got.rows.length===list.length,'缺少对局')
        got.rows.forEach((r,i)=>{rows[start+i]=r})
        const part=csv(eventColumns,got.events)
        write(join(out,'events',String(start+1)+'.csv'),part)
        events+=got.events.length;done+=list.length;progress({done,total:games.length})
      }
    }catch(e){stop=true;throw e}
    finally{await worker.terminate()}
  }
  const results=await Promise.allSettled(Array.from({length:count},queue))
  const issue=results.find(x=>x.status==='rejected')
  if(issue)throw issue.reason
  need(done===games.length,'赛程不完整，未出榜')
  // The standard timeline reader consumes a single ordered events file.
  // Merge blocks on disk so even large leagues don't build one huge string.
  const dest=join(out,'events.csv'),tmp=dest+'.'+newID()+'.part'
  if(!verify){
    const header=csv(eventColumns,[])
    writeFileSync(tmp,header,{flag:'wx'})
    for(let i=0;i<games.length;i+=block){
      const chunk=readFileSync(join(out,'events',String(i+1)+'.csv'),'utf8')
      need(chunk.startsWith(header),'事件表头不一致')
      appendFileSync(tmp,chunk.slice(header.length))
    }
    renameSync(tmp,dest)
  }
  const scores=overview(rows,seats,phase)
  const same=new Map()
  for(const {id,...totals} of scores.board??[]){
    const k=sha(source[id]),v=JSON.stringify(totals)
    need(!same.has(k)||same.get(k)===v,'同程序成绩不一致，暂停发布')
    same.set(k,v)
  }
  const index={format:'arena-invitation-1',name,phase,session,config,seats,kits,judge,kitHash,key,commit,scores,rows}
  if(phase==='compare'){
    const cells=Object.entries(scores.changes).flatMap(([id,r])=>[['全场',r],...Object.entries(r.byEnemy)]
      .map(([enemy,a])=>[id,enemy,a.first.games,a.first.delta,a.final.delta,a.first.pp.toFixed(4),
        a.final.pp.toFixed(4),a.average.toFixed(4),a.gap.toFixed(4)]))
    write(join(out,'changes.csv'),csv(['席位','对手','每种版本对局数','对首版净增分','对终版净增分',
      '对首版变化（百分点）','对终版变化（百分点）','平均变化（百分点）','首版减终版（百分点）'],cells))
  }
  if(phase==='final'){
    index.overall=finalStandings(checkedIndex(dir,state,'first'),index)
    const {max,board}=index.overall
    write(join(out,'standings.csv'),csv(['名次','席位','上半场积分','下半场积分','每半场满分','综合分','违规','胜局','净机况','两轮局数','武器击毁胜','对手其他出局胜','违规判胜','到时胜','平局','负局'],
      board.map(p=>[p.rank,p.id,p.first,p.final,max,p.points.toFixed(3),p.penalties,p.wins,p.net,
        ...['games','kill','out','forfeit','timed','draws','losses'].map(k=>p.outcomes[k])])))
  }
  const body=JSON.stringify(index)
  if(original)need(sha(body)===sha(JSON.stringify(original)),'复核索引不同')
  write(join(out,'overview.csv'),scoresCSV(rows))
  write(join(out,'index.json'),body)
  if(!verify){
    state.reports[phase]={games:done,events,indexHash:sha(body)}
    state.stage=phase==='first'?'intermission':phase==='final'?'ranked':'complete'
    meet.log('verified',{phase,games:done})
  }
  return index
}

export function eventsOf(dir,p,rows){
  const base=publicFile(dir,p,'events')
  const starts=new Set(rows.map(g=>Math.floor((g.no-1)/block)*block+1))
  const want=new Set(rows.map(g=>String(g.no)))
  // The CSV encoder double-quotes column 1. Never select a foreign event
  // even if a later schedule places two pairs in a shared block.
  const lines=[...starts].flatMap(i=>readFileSync(join(base,i+'.csv'),'utf8')
    .split('\r\n').slice(1).filter(line=>want.has(/^"(\d+)"/.exec(line)?.[1])))
  need(new Set(lines.map(line=>line.split('"')[1])).size===rows.length,'本席中场事件不完整')
  return csv(eventColumns,[])+lines.join('\r\n')+'\r\n'
}
