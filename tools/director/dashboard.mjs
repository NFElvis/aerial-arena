import {readFileSync,existsSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {persist} from '../duet/persist.mjs'
import {clean} from './events.mjs'
import {readLog} from './record.mjs'
import {localLabel} from './adapters.mjs'
import {directorVersion} from './version.mjs'
import {practiceItem} from './practice-view.mjs'
import {gatewayAccounting} from './fairness.mjs'

const template=readFileSync(new URL('./dashboard.html',import.meta.url),'utf8')
const clock=p=>!p?null:{began:p.began,deadline:p.deadline,used:p.used,closed:p.closed,
  version:p.version,carry:p.carry,rejected:p.rejected,hash:p.hash?.slice(0,9)}
const opLabel={selftest:'驾驶自测',check:'核验',practice:'实战练习',begin:'领取材料',submit:'存稿',
  finish:'申请封卷',seal:'申请封卷',status:'查询进度',start:'领取材料',open:'准备',review:'复盘'}
const describe={
  call:r=>({recall:'提前返回，叫回原会话',open:'发送统一发令词',restart:'恢复原会话',interview:'发起赛后采访'})[r.role],
  start:()=> '裁判开始计时',locked:r=>'封卷 · '+(r.reason==='deadline'?'到时':'主动')+' · 已练 '+r.used+' 局',
  receipt:r=>'裁判认可第 '+r.version+' 版'+(r.auto?' · 自动存稿':'')+(r.carry?' · 沿用':''),
  revision:r=>(r.rollback?'恢复旧稿':'检测到新稿')+' · '+r.bytes+' 字节',
  tool:r=>(opLabel[r.op]??r.op)+(r.failed?' · 失败':'')+(r.ms==null?'':' · '+(r.ms/1000).toFixed(1)+' 秒'),
  request:r=>'裁判收到请求 · '+(opLabel[r.op]??r.op),selftest:()=> '完成驾驶自测',
  service:r=>'网关中断 · 本轮累计补时 '+Math.floor(r.ms/60000)+' 分 '+Math.floor(r.ms%60000/1000)+' 秒',
  exit:r=>r.result,notes:r=>r.text,message:r=>r.text,interview:r=>r.text,warning:r=>r.text
}
export function summarize(rows,work){
  const items=[],batches=new Map(),hashes=new Set()
  let tools=0,failed=0,recalls=0,rollbacks=0
  const refused=Object.fromEntries(['first','final'].map(phase=>[phase,new Set(gatewayAccounting(rows,phase,Number.MAX_SAFE_INTEGER).refused)]))
  for(const r of rows){
    if(r.type==='practice'){
      // Multiple log rows describe the same advancing batch. Only one card
      // and one contribution to the totals, even if two pilots share a hash.
      const key=r.phase+'/'+r.batch
      if(!batches.has(key)||batches.get(key).games<=r.games)batches.set(key,r)
      continue
    }
    if(r.type==='revision'){hashes.add(r.hash);if(r.rollback)rollbacks++}
    if(r.type==='call'&&r.role==='recall'&&!refused[r.phase]?.has(r.attempt))recalls++
    if(r.type==='tool'){tools++;if(r.failed)failed++}
    const text=Object.hasOwn(describe,r.type)&&describe[r.type](r)
    if(text)items.push({at:r.at,phase:r.phase,type:r.type,text:clean(text,r.type==='notes'?2300:1100),hash:r.hash?.slice(0,9)})
  }
  const practice=[...batches.values()]
  const count=k=>practice.reduce((n,r)=>n+(r[k]??0),0)
  for(const r of practice.slice(-160))items.push(practiceItem(r,work))
  items.sort((a,b)=>a.at-b.at)
  const byHash=new Map()
  for(const r of practice){
    const v=byHash.get(r.hash)??{hash:r.hash.slice(0,9),games:0,wins:0,draws:0,losses:0}
    for(const k of ['games','wins','draws','losses'])v[k]+=r[k]
    byHash.set(r.hash,v)
  }
  // Keep meaningful milestones visible even for a very noisy CLI.
  const key=r=>!['tool','request','message','revision'].includes(r.type)
  const pick=[...items.filter(key).slice(-160),...items.filter(r=>!key(r)).slice(-170)]
  return {tools,failed,recalls,rollbacks,revisions:hashes.size,practice:count('games'),
    variants:[...byHash.values()].slice(-18),timeline:pick.sort((a,b)=>b.at-a.at)}
}
const cache=new Map()
function aggregate(file,work){
  if(!existsSync(file))return summarize([])
  const stat=statSync(file),stamp=stat.size+':'+stat.mtimeMs
  if(cache.get(file)?.stamp!==stamp)cache.set(file,{stamp,row:summarize(readLog(file),work)})
  return cache.get(file).row
}
export function snapshot(meet,plan,state,demo=false){
  const seats=meet.seats.map(id=>{
    const r=plan.players[id],s=state.seats[id]
    return {id,label:clean(r.label||r.model||'席位待定',42),tool:r.tool?localLabel(r.tool):'未报名',
      status:s.status,phase:s.phase,problem:clean(s.problem),first:clock(s.first),final:clock(s.final),
      compensation:s[(s.phase??'first')+'CompensationMs']??0,
      results:state.results?.[id],...aggregate(join(meet.home,'seats',id,'events.jsonl'),r.tool!=='file'&&meet.seat?join(meet.seat(id),'Work'):null)}
  })
  return {title:state.event,demo,directorVersion,kitVersion:meet.meta.kitVersion??'06',limits:meet.meta.config?.limits,legacy:!!meet.legacy,updated:Date.now(),stage:state.stage,status:state.status,
    active:state.status==='运行中',concurrency:plan.concurrency,log:state.log.slice(-30),
    resources:state.resources,counts:state.counts??{},seats}
}
export function page(data,source=template){
  const json=JSON.stringify(data).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
  return source.replace('__EVENT_DATA__',()=>json)
}
export function writeBoard(meet,plan,state,demo=false){
  const file=join(meet.home,'index.html')
  persist(file,page(snapshot(meet,plan,state,demo)))
  return file
}
