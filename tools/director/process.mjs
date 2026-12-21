import {spawn,execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,existsSync,renameSync} from 'node:fs'
import {join,isAbsolute} from 'node:path'
import {fileURLToPath} from 'node:url'
import {need} from '../duet/files.mjs'

export const root=fileURLToPath(new URL('../../',import.meta.url))
const win=process.platform==='win32'
let guardian
export function guard(){
  if(!win)return null
  if(guardian)return guardian
  const cs=join(root,'tools/director/SeatJob.cs')
  const stamp=createHash('sha256').update(readFileSync(cs)).digest('hex').slice(0,14)
  const folder=join(root,'.cache','director')
  const exe=join(folder,'seat-job-'+stamp+'.exe')
  mkdirSync(folder,{recursive:true})
  if(!existsSync(exe)){
    const compiler=join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe')
    const tmp=exe+'.'+process.pid+'.exe'
    execFileSync(compiler,['/nologo','/optimize+','/out:'+tmp,cs],{cwd:folder,windowsHide:true,timeout:30000})
    renameSync(tmp,exe)
  }
  guardian=exe
  return exe
}

// Only the referee and test fixtures need Node. Provider-specific environment
// variables are passed individually, never by dumping the host environment.
export function basicEnv(extra={}){
  const names=['SystemRoot','WINDIR','COMSPEC','PATHEXT','PATH','TEMP','TMP','LOCALAPPDATA','APPDATA',
    'USERPROFILE','HOMEDRIVE','HOMEPATH','HOME','USERNAME','LANG','TZ','ProgramFiles','ProgramData',
    'ProgramFiles(x86)','PROCESSOR_ARCHITECTURE','NUMBER_OF_PROCESSORS','SystemDrive','USERDOMAIN']
  const env=Object.fromEntries(names.filter(k=>process.env[k]!=null).map(k=>[k,process.env[k]]))
  return {...env,NO_COLOR:'1',...extra}
}

// Validate the cap with a local throwaway child before any clock opens.
export async function verifyCapacity(rate){
  if(!win)return
  const probe=launch({exe:process.execPath,cwd:root,args:['-e','process.exit(0)'],cpuRate:rate})
  const timer=setTimeout(probe.stop,15000)
  try{need((await probe.done).code===0,'Windows 无法落实本场处理器限额，未发令')}
  finally{clearTimeout(timer)}
}

// stdout is decoded incrementally. A maliciously long line cannot grow the
// recorder unboundedly, nor can an accidental tool dump be saved as a reply.
function lines(stream,accept){
  let pending='',skip=false
  stream.setEncoding('utf8')
  stream.on('data',chunk=>{
    const parts=chunk.split('\n')
    for(let i=0;i<parts.length;i++){
      if(!skip&&pending.length+parts[i].length<=2_000_000)pending+=parts[i]
      else skip=true
      if(i+1<parts.length){
        if(!skip&&pending)accept(pending.trimEnd())
        pending='';skip=false
      }
    }
  })
  stream.on('end',()=>{if(!skip&&pending)accept(pending)})
}
export function launch(spec,stdout=()=>{},stderr=()=>{}){
  const {exe,args=[],cwd,input='',env=basicEnv()}=spec
  need(isAbsolute(exe)&&isAbsolute(cwd),'命令和工作区必须是绝对路径')
  const rate=spec.cpuRate??0
  need(Number.isInteger(rate)&&rate>=0&&rate<=10000,'处理器限额不合法')
  const watcher=guard()
  const proc=spawn(watcher??exe,watcher?[String(rate),exe,...args]:args,{
    cwd,env,windowsHide:true,stdio:['pipe','pipe','pipe'],shell:false,detached:!win
  })
  let closed=false,issue
  const deliver=fn=>line=>{try{fn(line)}catch(err){issue=err;stop()}}
  function stop(){
    if(closed||!proc.pid)return
    if(win)proc.kill()
    else try{process.kill(-proc.pid,'SIGKILL')}catch{}
  }
  lines(proc.stdout,deliver(stdout));lines(proc.stderr,deliver(stderr))
  proc.stdin.on('error',()=>{})
  const done=new Promise(resolve=>{
    proc.once('error',()=>{issue=Error('子进程启动失败')})
    proc.once('close',(code,signal)=>{
      if(!win)stop()
      closed=true;resolve({code,signal,issue})
    })
  })
  if(win)proc.stdin.write(Buffer.from(input,'utf8').toString('base64')+'\n')
  else proc.stdin.end(input)
  return {done,stop,get closed(){return closed},pid:proc.pid}
}
