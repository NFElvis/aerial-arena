// Tool-only seat adapter. No arbitrary subprocess, remote fetch, or host
// file execution. All names are resolved against one prepared workspace.
import {join,relative} from 'node:path'
import {readdirSync,existsSync,statSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {execFile} from 'node:child_process'
import {need,inRoot,textFile,rootOnly} from './files.mjs'
import {persist as atom} from './persist.mjs'
import {promisify} from 'node:util'
const base=rootOnly(join(__dirname,'../..','Work'))
const run=promisify(execFile)
const type=(description,properties={},required=[])=>({description,
  inputSchema:{type:'object',properties,required,additionalProperties:false}})
const txt={type:'string'},n={type:'integer',minimum:0}
const tools={
 list:type('列出本席可读文件。dir 可空，例如 data、practice、halftime。',{dir:txt,offset:n}),
 read:type('读取本席指定文本文件。offset 从 0 起按字符计，limit 最多 48000。',{path:txt,offset:n,limit:n},['path']),
 write:type('写入完整的 entrant.pilot.js 或自用的 .js、.txt、.md、.json 文件。新文件可放在 plans/ 或 scratch/。',{path:txt,text:txt},['path','text']),
 replace:type('在本席源文件中精确替换唯一一段文本，其他地方保持原样。',{path:txt,old:txt,text:txt},['path','old','text']),
 arena:type('本届裁判命令。传 args 数组，如 ["env"]、["start"]、["start","final"]、["selftest","--trace","--json"]、["practice","--vs=dodge","--tapes"]、["finish"]。无需 node 前缀。按发令词选择 start 阶段。',{args:{type:'array',items:txt,minItems:1,maxItems:16}},['args']),
 calc:type('隔离运行离线数据分析。code 是 JavaScript 表达式（复杂逻辑可用立即执行函数）。可用 files[0] 等文本和 JSON.parse。开始后用 lab 调用 FLIGHT.md 中的试飞接口，如 lab.observe(lab.start({seed:1}),0)。限 8 个文件，只返回最终 JSON 值。不提供 Node、网络或磁盘 API。',{code:txt,paths:{type:'array',items:txt,maxItems:8}},['code'])
}
const allowed=file=>typeof file==='string'&&(/\.(js|json|md|txt|csv|ts|mjs)$/i.test(file)||file==='examples/plan.cjs'||file==='physics.cjs')&&
 !/^(relay|\.codex|\.opencode|node_modules)([\\/]|$)/i.test(file)&&!/^(seat|opencode|package)\.json$/i.test(file)
function target(file,edit=false){
  need(allowed(file),'请使用本席可读的文本文件')
  const key=file.replaceAll('\\','/')
  need(!edit||/^(?:(?:[A-Za-z0-9_-]+\.)?pilot\.js|(?:plans|scratch|analysis)\/.+\.(?:js|json|txt|md)|[A-Za-z0-9_-]+\.(js|json|txt))$/i.test(key),
    '只允许写入自己的选手程序和实验文件')
  const p=inRoot(base,file)
  return p
}
const okay=k=>['status','clock','env','start','begin','practice','check','selftest','predict','fork','review','submit','finish','seal','history','help'].includes(k)
const scopedEnv={SystemRoot:process.env.SystemRoot,windir:process.env.windir}
async function act(name,a){
  if(name==='list'){
    need(!a.dir||!/^relay(?:[\\/]|$)/i.test(a.dir),'请使用自己的工作区')
    const dir=a.dir?inRoot(base,a.dir):base
    const src=readdirSync(dir,{withFileTypes:true}).filter(f=>!f.isSymbolicLink()&&
      (f.isDirectory()&&!['relay','.codex','.opencode','node_modules'].includes(f.name)||allowed(f.name)||a.dir==='examples'&&f.name==='plan.cjs'))
    return {count:src.length,files:src.slice(a.offset??0,(a.offset??0)+160).map(f=>f.name+(f.isDirectory()?'/':''))}
  }
  if(name==='read'){
    target(a.path)
    const s=textFile(base,a.path,24000000),start=Math.max(a.offset??0,0)
    const end=start+Math.max(1,Math.min(a.limit??18000,48000))
    return (end<s.length?'[共 '+s.length+' 字符，下一段 offset='+end+']\n':'')+s.slice(start,end)
  }
  if(name==='write'||name==='replace'){
    const dest=target(a.path,true)
    need(typeof a.text==='string','必须提供文本')
    let text=a.text
    if(name==='replace'){
      need(typeof a.old==='string'&&a.old.length,'原文不能为空')
      const old=textFile(base,a.path)
      need(old.indexOf(a.old)>=0&&old.indexOf(a.old)===old.lastIndexOf(a.old),'原文缺失或不唯一')
      text=old.replace(a.old,()=>a.text)
    }
    need(Buffer.byteLength(text)<=1_000_000,'写入文件过大')
    atom(dest,text)
    return {path:a.path,characters:text.length}
  }
  if(name==='arena'){
    const args=a.args
    need(Array.isArray(args)&&args.length<=16&&args.every(v=>typeof v==='string'&&v.length<=245&&
      !/[\x00-\x1f]/.test(v))&&okay(args[0]),'请输入单条裁判命令的参数数组')
    try{
      const {stdout}=await run(process.execPath,[join(__dirname,'arena.cjs'),...args],{cwd:__dirname,env:scopedEnv,
        timeout:args[0]==='practice'?4_200_000:1_200_000,maxBuffer:4_000_000,windowsHide:true})
      return stdout.slice(0,62000)
    }catch(e){throw Error((String(e.stdout??'')+' '+String(e.stderr??'')).slice(0,35000)||'命令未完成')}
  }
  if(name==='calc'){
    need(typeof a.code==='string'&&a.code.length<30000&&(a.paths??[]).length<=8,'表达式或文件数过大')
    const files=(a.paths??[]).map(f=>{target(f);return textFile(base,f,16000000)})
    need(files.reduce((n,x)=>n+x.length,0)<=16000000,'合计读取超过 1600 万字符')
    return new Promise((resolve,reject)=>{
      const child=execFile(process.execPath,[join(__dirname,'calc.cjs')],{
        cwd:__dirname,env:scopedEnv,timeout:9000,maxBuffer:240000,windowsHide:true
      },(e,stdout)=>e?reject(Error('计算未完成，检查表达式或减少输入')):resolve(stdout.slice(0,50000)))
      child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify({files,code:a.code,flight:existsSync(inRoot(base,'FLIGHT.md'))}))
    })
  }
  throw Error('没有这个工具')
}
const send=msg=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...msg})+'\n')
async function listen(){
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  if(!line.trim())continue
  let q
  try{q=JSON.parse(line)}catch{send({id:null,error:{code:-32700,message:'invalid JSON'}});continue}
  if(q.id==null)continue
  const {id,method,params}=q
  if(method==='initialize')send({id,result:{protocolVersion:['2025-11-25','2025-06-18','2025-03-26','2024-11-05'].includes(params.protocolVersion)?params.protocolVersion:'2025-06-18',
    capabilities:{tools:{}},serverInfo:{name:'duel',version:'1.0.0'}}})
  else if(method==='ping')send({id,result:{}})
  else if(method==='tools/list')send({id,result:{tools:Object.entries(tools).map(([name,value])=>({name,...value}))}})
  else if(method==='tools/call'){
    let reply
    try{
      const value=await act(params.name,params.arguments??{})
      reply={content:[{type:'text',text:typeof value==='string'?value:JSON.stringify(value)}]}
    }catch(e){
      const msg=e.code?'请核对本席相对路径与文件是否存在':String(e.message).replaceAll(__dirname,'[裁判]').replaceAll(base,'[工作区]')
      reply={isError:true,content:[{type:'text',text:msg}]}
    }
    send({id,result:reply})
  }else send({id,error:{code:-32601,message:'unsupported method'}})
}
}
listen().catch(()=>{process.exitCode=1})
