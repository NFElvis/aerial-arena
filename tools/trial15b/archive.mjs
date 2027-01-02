// Only public statements and observable work. Do not persist raw provider frames.
import {existsSync,readFileSync,appendFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {atom,readJSON} from '../duet/files.mjs'

const hash=s=>createHash('sha256').update(s).digest('hex')
export function safeText(s,limit=1800){
 return String(s??'').replace(/<(?:think|thinking|analysis|reasoning)\b[^>]*>[\s\S]*?(?:<\/(?:think|thinking|analysis|reasoning)>|$)/gi,'')
  .replace(/(?:authorization|bearer|access[_-]?token|api[_-]?key|password|cookie|secret|private[_-]?key)\s*["'=:\s]+[^\r\n]*/ig,'[隐藏]')
  .replace(/(?:sk-|gh[pousr]_|github_pat_|AIza|ya29\.|ses_|session-)[\w.-]{5,}/g,'[隐藏]')
  .replace(/[a-zA-Z]:[\\/][^\r\n]+|https?:\/\/[^\s]+/g,'[地址隐藏]').slice(0,limit)
}
export function blob(dir,text){
 const path='blobs/'+hash(text)+'.txt',full=join(dir,path)
 if(!existsSync(full))atom(full,text)
 return path
}
export function mark(control,kind,title,meta={}){
 const at=Date.now(),clock=join(control,'clock.json')
 if(!existsSync(clock))return
 const c=readJSON(clock)
 const event={at,sec:Math.max(0,Math.floor((at-c.start)/1000)),kind,title,...meta}
 const line=JSON.stringify(event)+'\n'
 const path=join(control,'events')
 mkdirSync(path,{recursive:true})
 writeFileSync(join(path,at+'-'+randomUUID()+'.json'),line,{flag:'wx'})
 appendFileSync(join(control,'events.jsonl'),line)
}
export function rebuild(control){
 const path=join(control,'events')
 if(!existsSync(path))return
 const events=readdirSync(path).filter(n=>n.endsWith('.json')).map(n=>readJSON(join(path,n))).sort((a,b)=>a.at-b.at)
 atom(join(control,'events.jsonl'),events.map(e=>JSON.stringify(e)+'\n').join(''))
}
export function version(control,team){
 const tag=hash(JSON.stringify(team)+'\n'),path=join(control,'versions',tag+'.json')
 if(!existsSync(path))atom(path,JSON.stringify(team)+'\n')
 return tag
}
export function digestFile(p){return hash(readFileSync(p))}
