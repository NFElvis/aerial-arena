import {readFile, lstat, realpath} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {atom} from '../duet/files.mjs'

const ids=['A','B','C','D']
const kinds=new Set(['start','resume','pause','call','write','practice','check','submit','note','message','finish','error','usage','stop'])
const fields=new Set('job plan round args map seed side score points games wins losses draws first end hp damage rows task tag entry kits pilots file duration input output cost ok ms team model provider tool reason count seconds config default maps coast canyon fjord city caldera pillars elapsed tokens inputTokens outputTokens requests cached read write readTokens writeTokens total peak calls chars bytes summary practice trial name action status code error result from to version label opponent mode remaining finish'.split(' '))
const danger=/(?:<\/?(?:think|thinking|reasoning|analysis|redacted_thinking)\b|\b(?:reasoning_content|thinking_content|chain.of.thought|private.reasoning|hidden.reasoning)\b|内部推理|思维链|-----BEGIN [^\n]*PRIVATE KEY|(?:authorization|api[-_ ]?key|auth[-_ ]?token|access[-_ ]?token|refresh[-_ ]?token|private[-_ ]?key|password|secret|cookie|credential|密钥|口令|密码)["']?\s*[:=]|\bBearer\s+\S+|\b(?:sk-|github_pat_|gh[pousr]_|AIza|ya29\.|ses_|session-)[A-Za-z0-9_.-]{6,}|\beyJ\w+\.eyJ\w+\.[\w-]+)/i
function clean(x,max=8000){
 if(typeof x!=='string')return ''
 if(danger.test(x))return '〔敏感内容已隐藏〕'
 return x.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,max)
}
// Unknown provider payloads, prompts and private traces must not be serialised.
function detail(x,level=0,key=''){
 if(level>5)return
 if(typeof x==='number'||typeof x==='boolean')return x
 if(['input','output','read','write'].includes(key))return
 if(typeof x==='string')return clean(x,300)
 if(Array.isArray(x))return x.slice(0,40).map(v=>detail(v,level+1,key))
 if(x&&typeof x==='object'){
  const entries=Object.entries(x).filter(([k])=>fields.has(k)).map(([k,v])=>[k,detail(v,level+1,k)]).filter(([,v])=>v!==undefined)
  if(entries.length)return Object.fromEntries(entries)
 }
}
const finite=n=>Number.isFinite(n)?n:undefined
async function ordinary(root,parts,max){
 let p=root
 for(const name of parts){
  p=join(p,name)
  const st=await lstat(p)
  if(st.isSymbolicLink())throw Error('不读取链接')
  if(name===parts.at(-1)&&(!st.isFile()||st.nlink!==1||st.size>max))throw Error('文件状态异常')
 }
 if(await realpath(p)!==p)throw Error('不是普通文件')
 return readFile(p,'utf8')
}
export async function renderTimeline(root){
 root=await realpath(resolve(root))
 const lineup=JSON.parse((await ordinary(root,['lineup.json'],1<<20)).replace(/^\uFEFF/,''))
 const demo=await lstat(join(root,'DEMO')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e})
 const players={},events=[],blobs=[],cache=new Map()
 let incomplete=0
 for(const id of ids){
  const p=lineup.players?.[id]??{}
  players[id]={model:clean(p.model,90),provider:clean(p.provider,80),tool:clean(p.tool,40)}
  const base=['seats',id,'control']
  const log=await ordinary(root,[...base,'events.jsonl'],64<<20).catch(e=>{if(e.code!=='ENOENT')incomplete++;return ''})
  async function blob(path){
   if(!path)return
   if(typeof path!=='string'||!/^blobs[\\/][a-z0-9_-][a-z0-9_.-]{0,149}$/i.test(path)){incomplete++;return}
   const key=id+path
   if(cache.has(key))return cache.get(key)
   try{
    const source=await ordinary(root,[...base,'blobs',path.slice(6)],260000)
    const index=blobs.push(clean(source,260000))-1
    cache.set(key,index)
    return index
   }catch{incomplete++;cache.set(key,undefined)}
  }
  for(const line of log.replace(/^\uFEFF/,'').split(/\r?\n/)){
   if(!line.trim())continue
   let e
   try{e=JSON.parse(line)}catch{incomplete++;continue}
   if(!kinds.has(e?.kind))continue
   const row={id,at:finite(e.at),sec:Math.max(0,finite(e.sec)??0),kind:e.kind==='practice'&&!e.games?'call':e.kind,title:clean(e.title,256),text:['write','call','usage'].includes(e.kind)?'':clean(e.text,32768),
    tag:clean(e.tag,96),file:clean(e.file,120),ok:typeof e.ok==='boolean'?e.ok:undefined,
    points:finite(e.points),games:finite(e.games),ms:finite(e.ms),details:detail(e.args?{...e.details,args:e.args}:e.details)}
   if(e.kind==='write'||e.kind==='submit'||e.kind==='finish'){
    if(!e.file||/\.(js|py|md|txt)$/i.test(e.file)||e.file==='team.json'){
    row.before=await blob(e.before)
    row.after=await blob(e.after)
    }
   }
   events.push(row)
  }
 }
 const payload=JSON.stringify({demo,players,events,blobs,incomplete}).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
 const template=await readFile(new URL('./timeline.html',import.meta.url),'utf8')
 const output=join(root,'开发复盘.html')
 atom(output,template.replace('/*ARCHIVE*/null',()=>payload))
 return output
}
