// Host entrypoint. A child process runs a fresh WebAssembly instance and is
// terminated on cancellation. Only this JSON protocol crosses the boundary.
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {cache} from './script-setup.mjs'
export {verifyScripts} from './script-setup.mjs'

const here=fileURLToPath(new URL('.',import.meta.url))
const deps=fileURLToPath(new URL('../../node_modules/',import.meta.url))
const MB=1024*1024
const valid=s=>/^[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,120}$/.test(s)&&!s.endsWith('.')&&
 !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(s)

function checkFiles(files){
 if(!files||typeof files!=='object'||Array.isArray(files))throw Error('脚本输入应为文件名与文本的对应表')
 let count=0,total=0
 const names=new Set()
 for(const [name,text] of Object.entries(files)){
  if(!valid(name)||typeof text!=='string')throw Error('实验只允许单层文本文件，路径或格式不符')
  if(names.has(name.toLowerCase()))throw Error('实验文件名大小写重复')
  names.add(name.toLowerCase())
  if(++count>8192||(total+=Buffer.byteLength(text))>64*MB)throw Error('单次实验输入或输出超出 64 MiB 或 8192 个文件')
 }
}

export async function runScript({language,code,files={},args=[],signal,timeoutMs=90000}){
 if(signal?.aborted)throw Error('实验已取消')
 if(!['py','js'].includes(language)||typeof code!=='string'||!code.trim()||code.includes('\x00')||Buffer.byteLength(code)>2*MB)
  throw Error('实验需提供 js 或 py 源码，最大 2 MiB')
 if(!Array.isArray(args)||!args.every(a=>typeof a==='string'&&!a.includes('\x00'))||Buffer.byteLength(JSON.stringify(args))>MB)
  throw Error('实验参数只接受字符串数组，最大 1 MiB')
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<=0||timeoutMs>3600000)throw Error('实验超时应在 1 毫秒至一小时之间')
 checkFiles(files)
 const input=JSON.stringify({language,code,files,args})
 const clock=Date.now()
 const stdout=await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[
   '--permission','--no-addons','--wasm-max-mem-pages=6144','--max-old-space-size=512',
   ...[here,deps,cache].map(dir=>'--allow-fs-read='+dir),join(here,'script-runtime.mjs')
  ],{cwd:here,env:{},stdio:['pipe','pipe','ignore'],windowsHide:true})
  let error,bytes=0
  const chunks=[]
  const stop=message=>{
   error??=Error(message)
   if(!child.killed)child.kill()
  }
  const expired=setTimeout(()=>stop('实验运行超时'),timeoutMs)
  const cancel=()=>stop('实验已取消')
  signal?.addEventListener('abort',cancel,{once:true})
  if(signal?.aborted)cancel()
  child.once('error',()=>stop('无法启动隔离实验'))
  child.stdin.on('error',()=>stop('实验输入失败'))
  child.stdout.on('data',buf=>{
   if((bytes+=buf.length)>144*MB)stop('实验返回过大，请分批分析')
   else chunks.push(buf)
  })
  child.once('close',status=>{
   clearTimeout(expired)
   signal?.removeEventListener('abort',cancel)
   if(error)return reject(error)
   if(Date.now()-clock>timeoutMs)return reject(Error('实验运行超时'))
   if(status!==0)return reject(Error('实验执行器异常退出，请减少内存用量'))
   resolve(Buffer.concat(chunks).toString('utf8'))
  })
  child.stdin.end(input)
 })
 let response
 try{response=JSON.parse(stdout)}catch{throw Error('实验执行器未正常返回')}
 if(typeof response?.error==='string')throw Error(response.error)
 checkFiles(response?.files)
 if(typeof response?.stdout!=='string'||Buffer.byteLength(response.stdout)>2*MB)throw Error('实验输出上限为 2 MiB')
 const changed=Object.fromEntries(Object.entries(response.files).filter(([name,text])=>files[name]!==text))
 checkFiles({...files,...changed})
 return {stdout:response.stdout,files:changed}
}
