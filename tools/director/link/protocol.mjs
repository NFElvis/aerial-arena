import {createHash,randomBytes} from 'node:crypto'
import {isIPv4} from 'node:net'
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'

export function check(ok,message){if(!ok)throw Error(message)}
export const token=()=>randomBytes(32).toString('hex')
export const digest=s=>createHash('sha256').update(s).digest('hex')
export const validToken=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)
export const privateIP=ip=>isIPv4(ip)&&/^(?:127\.0\.0\.1$|10\.|172\.(?:1[6-9]|2[0-9]|3[01])\.|192\.168\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)
export const read=file=>JSON.parse(readFileSync(file,'utf8'))
export function write(file,value){
  mkdirSync(dirname(file),{recursive:true,mode:0o700})
  const tmp=file+'.'+token().slice(0,16)+'.tmp'
  writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600,flush:true})
  renameSync(tmp,file)
}
export function validateJob(job){
  check(job?.type==='ask'&&job.lane==='Opus'&&job.role==='teacher'&&
    ['teach','forecast','letter','break','mastersBet','interview'].includes(job.scene)&&
    Number.isInteger(job.round)&&job.round>=1&&job.round<=4&&
    (job.round!==4||['mastersBet','interview'].includes(job.scene))&&
    Object.keys(job).every(k=>['type','lane','role','scene','round','id','prompt','points'].includes(k))&&
    (job.points===null||Number.isSafeInteger(job.points))&&validToken(job.id),'只接受刃班教练发言')
  check(typeof job.prompt==='string'&&job.prompt.trim()&&Buffer.byteLength(job.prompt)<800000&&
    !/@aerial-pilot|AA_MEM|function\s+pilot\s*\(|【仅豆包可见|【源码结束】|仅你能看的本班当前源码|私下交作业|["']from["']\s*:/.test(job.prompt),'教练请求含私下材料或长度超限')
  return job
}
export function requestFor(session,serial,text,meta){
  const {round,scene}=meta
  const points=meta.trial?.stats?.all?.points??null
  return validateJob({type:'ask',lane:'Opus',role:'teacher',round,scene,points,prompt:text,
    id:digest(JSON.stringify([session,serial,round,scene,points,text]))})
}
// One JSON object per line over an authenticated, encrypted stream.
export function frames(s,receive){
  let rest='',seen=Date.now()
  s.setEncoding('utf8')
  s.on('data',chunk=>{
    try{
      seen=Date.now()
      rest+=chunk
      check(rest.length<=1800000,'消息过长')
      const lines=rest.split('\n')
      rest=lines.pop()
      for(const l of lines){
        const msg=JSON.parse(l)
        check(msg&&typeof msg.type==='string','消息无效')
        if(msg.type==='ping')send(s,{type:'pong'})
        else if(msg.type!=='pong')receive(msg)
      }
    }catch{s.destroy()}
  })
  s.setTimeout(30000,()=>s.destroy())
  const beat=setInterval(()=>Date.now()-seen>30000?s.destroy():send(s,{type:'ping'}),7500)
  s.once('close',()=>clearInterval(beat))
}
export function send(s,m){if(s?.writable&&!s.destroyed)s.write(JSON.stringify(m)+'\n')}
