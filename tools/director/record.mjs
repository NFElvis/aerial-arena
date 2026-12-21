import {existsSync,readFileSync,readdirSync,statSync,appendFileSync,mkdirSync,watch} from 'node:fs'
import {join} from 'node:path'
import {sha} from '../invite/draw.mjs'
import {inRoot,exact} from '../duet/files.mjs'
import {persist} from '../duet/persist.mjs'
import {clean} from './events.mjs'
import {breakdown} from './practice-view.mjs'

const number=n=>Number.isSafeInteger(n)&&n>=0&&n<10000000?n:0
const digest=s=>/^[\da-f]{64}$/.test(s)?s:undefined
export function readLog(file){
  if(!existsSync(file))return []
  return readFileSync(file,'utf8').split('\n').filter(Boolean).flatMap(line=>{
    try{return [JSON.parse(line)]}catch{return []}
  })
}
// A separate event file per seat, plus content-addressed private revisions.
// Nothing collected here authorizes a submission or affects scoring.
export class Recorder{
  constructor(base,id,phase,work,onEvent=()=>{}){
    this.id=id;this.phase=phase;this.work=work;this.base=join(base,'seats',id)
    this.log=join(this.base,'events.jsonl')
    this.onEvent=onEvent
    mkdirSync(this.base,{recursive:true})
    this.seen=new Map()
    this.last=new Map()
    this.archived=new Set()
    this.practices=new Map()
    this.complete=new Set()
    this.nextScan=0
    for(const row of readLog(this.log))if(row.phase===phase){
      if(row.type==='revision'){this.last.set(row.name,row.hash);this.seen.set('h/'+row.hash,true)}
      if(row.type==='notes'&&row.hash)this.last.set(row.name,row.hash)
      if(row.type==='practice'){
        this.practices.set(row.batch,row.games)
        if(row.complete)this.complete.add(row.batch)
      }
      if(row.type==='receipt')this.receipt=row.version
      if(row.type==='selftest')this.archived.add(row.hash)
    }
  }
  attach(){
    // Best effort: the judge may consume a request before Windows emits a
    // file notification. This is separate from receipts and the signed clock.
    const seen=new Set()
    const warn=()=>{this.detach();try{this.add('warning',{text:'工具旁听中断，仍据裁判记录核对'})}catch{}}
    try{
      this.listener=watch(inRoot(this.work,'relay'),(_,name)=>{
        if(!/^[0-9a-f]{28}\.req$/.test(name)||seen.has(name))return
        try{
          const {op,id}=JSON.parse(exact(inRoot(this.work,'relay/'+name),580000))
          if(id!==this.id||!['open','begin','env','status','selftest','check','submit','finish','seal','practice'].includes(op))return
          if(seen.size>4096)seen.clear()
          seen.add(name)
          this.add('request',{op})
        }catch{}
      })
      this.listener.on('error',warn)
    }catch{warn()}
  }
  detach(){this.listener?.close();this.listener=null}
  add(type,info={}){
    const row={at:Date.now(),seat:this.id,phase:this.phase,type,...info}
    appendFileSync(this.log,JSON.stringify(row)+'\n',{mode:0o600})
    this.onEvent(row)
  }
  archive(bytes,name){
    const hash=sha(bytes),path=join(this.base,'versions',hash+'.pilot.js')
    if(!existsSync(path))persist(path,bytes)
    if(name&&this.last.get(name)!==hash){
      const rollback=[...this.last.values()].includes(hash)||this.seen.has('h/'+hash)
      this.last.set(name,hash)
      this.add('revision',{name,hash,bytes:bytes.length,rollback})
    }
    this.seen.set('h/'+hash,true)
    return hash
  }
  file(key,max,consume){
    try{
      const p=inRoot(this.work,key)
      if(!existsSync(p))return
      const s=statSync(p),stamp=s.mtimeMs+'-'+s.size
      if(this.seen.get(key)===stamp)return
      const bytes=exact(p,max)
      consume(bytes)
      this.seen.set(key,stamp)
    }catch(e){
      if(['ENOSPC','EDQUOT'].includes(e.code))throw e
      if(!['ENOENT','EBUSY','EPERM'].includes(e.code)&&!(e instanceof SyntaxError)&&!this.seen.has('err/'+key)){
        this.seen.set('err/'+key,true)
        this.add('warning',{text:'已跳过不合规的工作区文件'})
      }
    }
  }
  scan(status,force=false){
    if(!status?.start)return
    if(status.receipt&&this.receipt!==status.receipt.version&&digest(status.receipt.hash)){
      const r=status.receipt
      this.add('receipt',{version:r.version,hash:r.hash,auto:!!r.auto,carry:!!r.carry,received:r.received})
      this.receipt=r.version
    }
    if(status.file&&status.receipt&&sha(status.file)===status.receipt.hash&&!this.seen.has('h/'+status.receipt.hash))this.archive(Buffer.from(status.file))
    const now=Date.now()
    this.file('entrant.pilot.js',131072,b=>this.archive(b,'entrant'))
    if(!force&&now<this.nextScan)return
    this.nextScan=now+2400
    const list=name=>{
      try{return readdirSync(inRoot(this.work,name),{withFileTypes:true}).filter(d=>!d.isSymbolicLink()).map(d=>d.name).slice(-4096)}
      catch{return []}
    }
    for(const name of list('history')){
      const key=name.split('.')[0]
      if(digest(key)&&!this.seen.has('h/'+key))this.file('history/'+name,131072,b=>{
        if(sha(b)===key)this.archive(b)
      })
    }
    for(const name of list('practice')){
      if(this.complete.has(name)||!new RegExp('^'+this.phase+'-[0-9]{10,16}-[0-9a-f]{6}$').test(name))continue
      this.file('practice/'+name+'/summary.json',256000,b=>{
        const summary=JSON.parse(b)
        const {totals:v,map,snapshot,opponents,lane,seed,pairs}=summary
        const hash=digest(String(snapshot).split('/')[1]?.split('.')[0])
        if(!v||!hash||this.practices.get(name)===number(v.games))return
        const enemies=Array.isArray(opponents)?opponents.filter(s=>typeof s==='string'&&/^[a-z0-9-]{1,18}$/i.test(s)).slice(0,16):[]
        this.practices.set(name,number(v.games))
        const complete=!!enemies.length&&number(pairs)>0&&number(v.games)===2*pairs*enemies.length*(map==='all'?6:1)
        if(complete)this.complete.add(name)
        const row={batch:name,hash,complete,map:/^[a-z]{2,12}$/.test(map)?map:'all',seed:number(seed),lane:number(lane),
          opponents:enemies,games:number(v.games),wins:number(v.wins),draws:number(v.draws),losses:number(v.losses),
          crashes:number(v.crashes),contact:number(v.contact),penalties:number(v.penalties)}
        row.expected=2*number(pairs)*enemies.length*(map==='all'?6:1)
        if(enemies.length>1)row.details=breakdown(summary,row)
        this.add('practice',row)
      })
    }
    for(const name of list('selftest')){
      const hash=name.slice(this.phase.length+1)
      if(!name.startsWith(this.phase+'-')||!digest(hash)||this.archived.has(hash))continue
      this.file('selftest/'+name+'/report.json',1000000,b=>{
        if(JSON.parse(b).sha256===hash){this.add('selftest',{hash});this.archived.add(hash)}
      })
    }
    for(const key of ['notes.md','analysis/notes.md']){
      this.file(key,65536,b=>{
        const text=clean(b.toString('utf8'),2800)
        if(text&&this.last.get(key)!==sha(b)){
          this.last.set(key,sha(b));this.add('notes',{text,hash:sha(b),name:key})
        }
      })
    }
  }
}
