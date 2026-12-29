import {captureStudy} from './study-room.mjs'
import {Worker} from 'node:worker_threads'
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {arenaIds} from '../../src/catalog.ts'
import {register} from '../../src/contest.ts'
import {recordGame} from '../invite/review.mjs'
import {encodeSortie,decodeSortie,reviewSortie} from '../../src/sortie.ts'
import {hostCapacity} from '../duet/concurrency.mjs'
import {need} from '../duet/files.mjs'
import {persist} from '../duet/persist.mjs'
import {school} from '../duet/school.mjs'
import {practiceDraw} from '../invite/draw.mjs'
import {root} from './process.mjs'
import {fixtures,hash,practiceReport,withJudge} from './lesson-judge.mjs'

export const seven=['D','C','H','F','B','G','I']
export const students=['Astra','Opus','Self']
export const titles={Astra:'星班',Opus:'刃班',Self:'3号自习室',Base:'原稿',B:'DeepSeek',C:'MiniMax',D:'GLM',E:'Astra',F:'Sol',G:'Neon',H:'Helium',I:'Sonnet',J:'Opus'}
export function archives(){
  const base=join(root,'cups/01')
  const files=JSON.parse(readFileSync(join(base,'entries.json'),'utf8')).filter(e=>e.phase==='final')
  const pilots={}
  for(const entry of files){
    need(/^pilots\/[A-J]-[A-Za-z]+\/[A-J]-final\.pilot\.js$/.test(entry.source),'公开选手路径无效')
    const src=readFileSync(join(base,entry.source),'utf8')
    need(hash(src)===entry.sha256,'首届对手程序有误')
    pilots[entry.seat]=src
  }
  need(Object.keys(pilots).length===10,'首届资料不全')
  return pilots
}
export function schedule(stage,key){
  const ladder=stage==='mid'||stage==='exam'
  const pairs=ladder?seven.flatMap(v=>['Base',...students].map(id=>[id,v])):
    stage==='duel'?[['Astra','Opus']]:stage==='masters'?['E','J'].flatMap(v=>students.map(id=>[id,v])):null
  need(pairs,'赛程未知')
  const n={mid:1,exam:4,duel:16,masters:16}[stage],list=[]
  for(const [id,vs] of pairs)for(const map of arenaIds)for(let i=0;i<n;i++){
    // Everyone faces the same draws per opponent. Test sets are independent.
    const seed=parseInt(hash([key,stage,vs,map,i].join('/')).slice(0,12),16)
    const draw=practiceDraw(map,seed,i%4+1)
    for(const seat of [0,1])list.push({stage,no:list.length+1,id,vs,map,draw,seat})
  }
  return list
}
export function stats(rows,reverse=false){
  const acc={games:rows.length,win:0,draw:0,loss:0,points:0,kills:0,untouched:0,first:null,firstKill:null,penalties:0}
  for(const r of rows){
    const i=reverse?1-r.seat:r.seat
    acc.points+=r.points[i]
    if(r.faults.includes(i))acc.penalties++
    if(r.winner===i){
      acc.win++;acc.first??=r.no
      if(r.reason==='战机被击毁'){acc.kills++;acc.firstKill??=r.no}
    }else if(r.winner===2)acc.draw++
    else{acc.loss++;if(r.life[1-i]===100)acc.untouched++}
  }
  return acc
}
export function board(rows){
  return Object.fromEntries([...new Set(rows.map(x=>x.id))].map(id=>{
    const all=rows.filter(x=>x.id===id)
    return [id,{...stats(all),opponents:Object.fromEntries([...new Set(all.map(x=>x.vs))].map(v=>[v,stats(all.filter(x=>x.vs===v))]))}]
  }))
}
function worker(path){
  const w=new Worker(new URL('./episode-worker.mjs',import.meta.url),{workerData:{judge:path},execArgv:[]})
  let pending
  const end=(error,value)=>{
    if(!pending)return
    const {timer,resolve,reject}=pending;pending=null
    clearTimeout(timer)
    if(error)reject(error);else resolve(value)
  }
  w.on('message',m=>end(m.error?Error(m.error):null,m))
  w.on('error',e=>end(e));w.on('exit',()=>end(Error('裁判线程意外退出')))
  return {close:()=>w.terminate(),play:msg=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>end(Error('单局裁判超时，请续跑')),120000)
    pending={resolve,reject,timer}
    w.postMessage(msg)
  })}
}

export function batchKey(toolHash,training,list,files){
  return hash(JSON.stringify([toolHash,training,list,Object.entries(files).map(([id,f])=>[id,hash(f)])]))
}
export async function arena({dir,limit=16,progress=()=>{}},play){
  return withJudge(async(path,judge)=>{
    const size=Math.min(limit,hostCapacity(4))
    need(Number.isInteger(size)&&size>0,'裁判数无效')
    const workers=Array.from({length:size},()=>worker(path))
    const fixed=archives(),drills=school(),entries=new Map()
    const entry=file=>{
      const key=hash(file)
      if(!entries.has(key))entries.set(key,register(file))
      return entries.get(key)
    }
    const getPair=async (files,g)=>{
      const pair=await Promise.all([entry(files[g.id]),entry(files[g.vs])])
      return g.seat?pair.reverse():pair
    }
    // One batch at a time. Persist the original order even when finishes interleave.
    const batch=async (files,list,training=false)=>{
      const fingerprint=batchKey(judge.toolHash,training,list,files)
      const dest=join(dir,'batches',fingerprint+'.json')
      const rows=Array(list.length).fill(null)
      if(existsSync(dest)){
        const cache=JSON.parse(readFileSync(dest,'utf8'))
        need(cache.key===fingerprint&&cache.rows.length===list.length&&cache.digest===hash(JSON.stringify(cache.rows)),'批次记录不匹配')
        for(const [i,row] of cache.rows.entries())rows[i]=row
      }
      const pending=list.map((g,i)=>i).filter(i=>!rows[i])
      let count=rows.length-pending.length,pos=0,stopped=false
      const save=()=>persist(dest,JSON.stringify({key:fingerprint,digest:hash(JSON.stringify(rows)),rows}))
      async function pump(w){
        while(!stopped&&pos<pending.length){
          const i=pending[pos++],g=list[i]
          const game={map:g.map,draw:g.draw,no:g.no,blue:g.seat?g.vs:g.id,red:g.seat?g.id:g.vs}
          const {result,retries}=await w.play({pair:await getPair(files,g),game,training})
          if(training){
            result.me=g.seat
            result.outcome=result.winner===null?'D':result.winner==='ME'?'W':'L'
            rows[i]=result
          }else{
            need(!result.faults.length,'考试有程序违规，请检查 '+g.stage+' #'+g.no)
            rows[i]={...g,...result,retries}
          }
          count++
          if(count%48===0||count===rows.length){save();progress(count,rows.length)}
        }
      }
      try{await Promise.all(workers.map(pump))}catch(e){stopped=true;save();throw e}
      return rows
    }
    const practice=async(file,seed)=>{
      const list=fixtures(seed).map((g,i)=>({...g,id:'ME',no:i+1}))
      const r=await batch({ME:file,...drills},list,true)
      return practiceReport(file,seed,judge,r)
    }
    const grade=async(stage,key,students)=>batch({...fixed,...students},schedule(stage,key))
    const tape=async(row,students)=>{
      const pair=await getPair({...fixed,...students},row)
      const {runContest}=createRequire(import.meta.url)(path)
      const game={...row,blue:row.seat?row.vs:row.id,red:row.seat?row.id:row.vs}
      const {record}=await recordGame(pair,game,judge,()=>{},{run:runContest})
      const score=record.decision.score
      need(['life','tick','winner','points','reason'].every(k=>JSON.stringify(score[k])===JSON.stringify(row[k])),'补片与成绩不符')
      const text=await encodeSortie(record)
      need(reviewSortie(await decodeSortie(text,judge),judge,false).corrections===0,'补片需要校正')
      return text
    }
    try{return await play({practice,grade,tape,judge,size,capture:plan=>captureStudy(path,judge,plan)})}
    finally{await Promise.all(workers.map(w=>w.close()))}
  })
}
