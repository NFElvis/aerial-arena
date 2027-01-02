// No model APIs. Exercise the same broker with synthetic OpenCode / DSH events.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {existsSync} from 'node:fs'
const [root,id,broker,resume]=process.argv.slice(2)
assert.ok(existsSync(join(root,'DEMO')))
let prompt=''
for await(const chunk of process.stdin)prompt+=chunk
assert.match(prompt,/参赛|原席|选手/)
const sid='demo_session_'+id,dsh=id==='D',event=v=>console.log(JSON.stringify(v))
event(dsh?{type:'session',sessionId:sid}:{type:'step_start',sessionID:sid})
event({type:'reasoning',text:'MUST_NOT_APPEAR_TEST_FIXTURE'})
const proc=spawn(process.execPath,[broker,root,id],{stdio:['pipe','pipe','inherit'],windowsHide:true})
const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]()
let seq=0
async function rpc(method,params){
 const request={jsonrpc:'2.0',id:++seq,method,params}
 proc.stdin.write(JSON.stringify(request)+'\n')
 const item=await lines.next()
 assert.ok(!item.done)
 const reply=JSON.parse(item.value);assert.equal(reply.id,seq)
 return reply.result
}
const tool=async(name,args,err=false)=>{
 const r=await rpc('tools/call',{name,arguments:args})
 assert.equal(!!r.isError,err,r.content[0].text.slice(0,180))
 return r.content[0].text
}
const ask=(...args)=>tool('arena',{args})
try{
 await rpc('initialize',{protocolVersion:'2025-06-18'})
 const tools=await rpc('tools/list',{})
 assert.equal(tools.tools.length,5)
 await ask('status')
 await tool('list',{})
 await tool('read',{path:'RULES.md'})
 if(!resume){
   await ask('note','演练脚本。先检查原始配置，保存第一版。')
   await ask('submit')
 }else{
   assert.equal(resume,sid)
   await tool('read',{path:'../B/main.js'},true)
   await tool('replace',{path:'main.js',old:'thrust: 0.85',text:'thrust: 0.9'})
   await tool('write',{path:'notes.md',text:'# 演练材料\n仅调整油门并检查报名流程。以下记录来自本地测试脚本。'})
   if(id==='A'){
     await tool('write',{path:'backup.js',text:await tool('read',{path:'main.js'})})
     await tool('write',{path:'main.js',text:'function pilot(v){'})
     await tool('arena',{args:['submit']},true)
     await tool('write',{path:'main.js',text:await tool('read',{path:'backup.js'})})
     await ask('note','演练脚本。故意提交的残缺函数被拒收，恢复上一个可执行文件。')
   }
   const stats=JSON.parse(await ask('practice','all','14100','1','5'))
   assert.equal(stats.games,12)
   if(id==='A')await ask('trace','city','1227','1','25')
   await ask('note','演练脚本。已完成六图短试，五秒结算不能代表完整比赛表现。')
   await ask('finish')
 }
}finally{proc.stdin.end()}
const text=resume?'演练脚本已交件。':'演练脚本提前返回，测试原会话续接。'
event(dsh?{type:'final',text,sessionId:sid,usage:{input:10,output:4}}:{type:'text',part:{type:'text',text: text},sessionID:sid})
if(!dsh)event({type:'step_finish',part:{tokens:{input:10,output:4}},sessionID:sid})
