// A local, short-lived child process. No Node imports, native handles, browser
// objects or host paths are passed to the guest. The child never writes files.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {binary,wasi,verifyScripts} from './script-setup.mjs'
const MB=1024*1024

async function javascript({files,code,args}){
 const {newQuickJSWASMModuleFromVariant}=await import('quickjs-emscripten-core')
 const {default:variant}=await import('@jitl/quickjs-singlefile-cjs-release-sync')
 const quick=await newQuickJSWASMModuleFromVariant(variant.default??variant)
 const vm=quick.newContext()
 vm.runtime.setMemoryLimit(288*MB)
 vm.runtime.setMaxStackSize(1024*1024)
 function evaluate(source,output=false){
   const res=vm.evalCode(source,'experiment.js',{type:'global'})
   if(res.error){
     try{
       const e=vm.dump(res.error)
       throw Error(((e?.name||'JS')+': '+(e?.message||e)+' '+(e?.stack||'')).slice(0,1600))
     }finally{res.error.dispose()}
   }
   try{
    if(output)return JSON.parse(vm.getString(res.value))
   }finally{res.value.dispose()}
 }
 try{
  // No host functions are made available. Even JS file operations stay inside QuickJS.
  evaluate(`(()=>{
    const inputs=Object.create(null),changes=Object.create(null)
    let stdout=''
    const print=(...words)=>{
      stdout+=words.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ')+'\\n'
      if(stdout.length>2097152)throw Error('请缩短控制台输出')
    }
    Object.assign(inputs,JSON.parse(${JSON.stringify(JSON.stringify(files))}))
    globalThis.print=print
    globalThis.console={log:print,error:print,warn:print,info:print}
    globalThis.args=${JSON.stringify(args)}
    globalThis.list=()=>Object.keys(inputs)
    globalThis.read=(name)=>{
      if(!Object.hasOwn(inputs,name))throw Error('未找到输入文件 '+name)
      return inputs[name]
    }
    globalThis.write=(name,text)=>{
      if(typeof text!=='string')throw Error('write 需要文本，请先用 JSON.stringify 转换对象')
      changes[name]=inputs[name]=text
    }
    globalThis.__exportLab=()=>JSON.stringify({stdout,files:changes})
  })()`)
  evaluate(code)
  return evaluate('__exportLab()',true)
 }finally{vm.dispose()}
}

// Cap virtual file growth before the WASI shim allocates backing arrays.
// Each run gets a fresh process and a private instance of these prototypes.
function boundVirtualFiles({OpenFile,wasi:constants},dir){
 let remaining=BigInt(64*MB)
 const lengths={
  fd_allocate:(fd,offset,len)=>offset+len,
  fd_filestat_set_size:(fd,size)=>size,
  fd_write:(fd,data)=>fd.file_pos+BigInt(data.length),
  fd_pwrite:(fd,data,offset)=>offset+BigInt(data.length)
 }
 for(const [op,end] of Object.entries(lengths)){
   const old=OpenFile.prototype[op]
   OpenFile.prototype[op]=function(...args){
    const high=end(this,...args)
    if(high<0n||high>BigInt(64*MB))throw Error('实验虚拟文件超过 64 MiB')
    const diff=high-this.file.size
    if(diff>0n&&(remaining-=diff)<0n)throw Error('实验写入总量超过 64 MiB')
    return old.call(this,...args)
   }
 }
 const open=dir.path_open.bind(dir)
 dir.path_open=(...a)=>{
  if(dir.dir.contents.size>8192)throw Error('实验虚拟文件过多')
  return open(...a)
 }
 // The bridge exports changed text only. Subdirectories, links and deletions
 // have no persistent meaning and cannot be requested through this interface.
 for(const name of ['path_create_directory','path_link','path_unlink_file','path_remove_directory'])
   dir[name]=()=>constants.ERRNO_PERM
 dir.path_unlink=()=>({ret:constants.ERRNO_PERM,inode_obj:null})
}

async function python({files,code,args}){
 verifyScripts()
 const shim=await import(pathToFileURL(join(wasi,'index.js')))
 const {WASI,File,OpenFile,ConsoleStdout,PreopenDirectory}=shim
 const stdout=[],stderr=[]
 let used=0
 const output=chunks=>new ConsoleStdout(b=>{
   if((used+=b.byteLength)>2*MB)throw Error('实验输出上限为 2 MiB')
   chunks.push(Buffer.from(b))
 })
 const argv=['python','-B','-c',code,...args]
 const dir=new PreopenDirectory('.',Object.entries(files).map(([name,text])=>[name,new File(Buffer.from(text))]))
 boundVirtualFiles(shim,dir)
 const fds=[new OpenFile(new File([])),output(stdout),output(stderr),dir]
 const host=new WASI(argv,['PYTHONUTF8=1'],fds,{debug:false})
 // The shim counts JS characters, while CPython receives nul-terminated UTF-8 bytes.
 host.wasiImport.args_sizes_get=(argc,size)=>{
  const view=new DataView(host.inst.exports.memory.buffer)
  view.setUint32(argc,argv.length,true)
  view.setUint32(size,argv.reduce((n,s)=>n+Buffer.byteLength(s)+1,0),true)
  return 0
 }
 for(const op of ['sock_accept','sock_recv','sock_send','sock_shutdown'])host.wasiImport[op]=()=>shim.wasi.ERRNO_NOTSUP
 const {instance}=await WebAssembly.instantiate(readFileSync(binary),{wasi_snapshot_preview1:host.wasiImport})
 const exit=host.start(instance)
 if(exit!==0)throw Error(Buffer.concat(stderr).toString().trim().slice(-1700)||'Python 异常退出 '+exit)
 const changed=Object.create(null)
 const decode=new TextDecoder('utf8',{fatal:true,ignoreBOM:true})
 for(const [name,f] of dir.dir.contents){
   const text=decode.decode(f.data)
   if(files[name]!==text)changed[name]=text
 }
 return {stdout:Buffer.concat(stdout).toString(),files:changed}
}

try{
 const input=JSON.parse(readFileSync(0,'utf8'))
 const result=await (input.language==='js'?javascript(input):python(input))
 process.stdout.write(JSON.stringify(result))
}catch(e){
 process.stdout.write(JSON.stringify({error:String(e?.message||'实验未完成').slice(0,1800)}))
}
