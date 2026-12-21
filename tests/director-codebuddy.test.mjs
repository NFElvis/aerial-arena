import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,existsSync,unlinkSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {codeBuddyInvocation,codeBuddyVersion,codeBuddyTools,codeBuddyModels,codeBuddyEnv} from '../tools/director/codebuddy.mjs'
import {validateSeat} from '../tools/director/adapters.mjs'
import {decoder} from '../tools/director/events.mjs'
import {save,verifyCodeBuddyLinks,connectionStamp} from '../tools/director/meet.mjs'
import {challenge,connectionSeat,exercise} from '../tools/director/connection.mjs'
import {buildTool} from '../tools/duet/pack.mjs'

const temp=()=>realpathSync.native(mkdtempSync(join(tmpdir(),'aa-cbc-test-')))
const player={tool:'codebuddy',provider:'codebuddy-cn',model:'minimax-m4'}
const sid='test_session_123'
const init={type:'system',subtype:'init',apiKeySource:'copilot.tencent.com',model:player.model,permissionMode:'dontAsk',
  mcp_servers:[{name:'duel',status:'connected'}],tools:codeBuddyTools}
const assistant={type:'assistant',message:{model:player.model,content:[
  {type:'thinking',thinking:'not_public'},
  {type:'tool_use',name:'mcp__duel__arena',id:'t1',input:{args:['env']}}]}}
const returned={type:'user',message:{content:[{type:'tool_result',tool_use_id:'t1',content:'not_public'}]}}
const result={type:'result',subtype:'success',is_error:false,result:'answer',modelUsage:{[player.model]:{inputTokens:40,outputTokens:10}}}
function stream(frames,session=null,interview=false){
  const rows=[]
  const d=decoder('codebuddy',(k,o)=>rows.push({k,...o}),()=>{},session,player.model,{interview})
  for(const frame of frames)d.line(JSON.stringify({session_id:sid,...frame}))
  return {report:d.report(),rows}
}
test('CodeBuddy · 限国内站指定型号，拒绝预览版和自动选模',()=>{
  for(const model of codeBuddyModels)validateSeat({...player,model})
  for(const p of [{model:'hy4-preview'},{model:'auto'},{model:'glm-5.3'},{provider:'workbuddy'},{effort:'high'}])
    assert.throws(()=>validateSeat({...player,...p}))
})
test('CodeBuddy · 固定本席六工具、空工作目录、原会话和纯文本输入，采访不加载工具',()=>{
  const seat=temp(),args={seat,model:player.model,session:sid,prompt:'交卷\n检查'}
  const spec=codeBuddyInvocation(args)
  const value=k=>spec.args[spec.args.indexOf(k)+1]
  assert.equal(value('--resume'),sid)
  assert.equal(value('--model'),player.model)
  assert.equal(value('--permission-mode'),'dontAsk')
  assert.equal(value('--setting-sources'),'project')
  assert.equal(JSON.parse(value('--settings')).disableAllHooks,true)
  const env=codeBuddyEnv(seat)
  assert.equal(env.CODEBUDDY_CONFIG_DIR,join(seat,'AerialArena','CodeBuddyCN'))
  assert.equal(env.CODEBUDDY_DISABLE_PARENT_MEMORY,'1')
  assert.equal(env.CODEBUDDY_DISABLE_AUTO_MEMORY,'1')
  assert.equal(env.CODEBUDDY_INTERNET_ENVIRONMENT,'internal')
  assert.equal(spec.cwd,join(seat,'进阶','CodeBuddy'))
  assert(spec.input.includes(args.prompt))
  assert(spec.args.includes('--strict-mcp-config'))
  assert(!spec.args.some(x=>['--continue','--resume-create-missing','--fallback-model','--dangerously-skip-permissions'].includes(x)))
  const deny=spec.args.slice(spec.args.indexOf('--disallowedTools')+1,spec.args.indexOf('--mcp-config'))
  for(const tool of ['Bash','PowerShell','Agent','Read','Write','Edit','WebSearch','ToolSearch','WebFetch','ComputerUse','SendMessage'])assert(deny.includes(tool))
  const {mcpServers}=JSON.parse(value('--mcp-config'))
  assert.deepEqual(Object.keys(mcpServers),['duel'])
  assert.equal(mcpServers.duel.defer_loading,false)
  assert.deepEqual(value('--tools').split(','),codeBuddyTools.map(t=>'NoDefer('+t+')'))
  assert.deepEqual(mcpServers.duel.args,[join(seat,'进阶/Console/broker.cjs')])
  const interview=codeBuddyInvocation({...args,role:'interview'})
  assert(!interview.args.includes('--allowedTools')&&!interview.args.includes('--mcp-config'))
  assert.equal(interview.args[interview.args.indexOf('--tools')+1],'')
  writeFileSync(join(spec.cwd,'extra.json'),'{}')
  assert.throws(()=>codeBuddyInvocation(args),/额外文件/)
})
test('CodeBuddy · 只记录有实际应答的指定模型，忽略内部文本与工具回传',()=>{
  const {report,rows}=stream([init,assistant,returned,result])
  assert.equal(report.session,sid)
  assert(report.final&&!report.issue)
  assert.equal(report.answer,'answer')
  assert(rows.some(r=>r.k==='tool'&&r.op==='env'&&!r.failed))
  assert(rows.some(r=>r.k==='usage'&&r.input===40))
  assert(!JSON.stringify(rows).includes('not_public'))
  assert(!JSON.stringify(rows).includes(sid))
  const denied=stream([init,{...result,is_error:true,subtype:'error_during_execution',result:null,
    errors:['Authentication required. Please use /login command to sign in to your account']}])
  assert(!denied.report.final)
  assert.equal(denied.report.issue,'登录失效')
})
test('CodeBuddy · 工具、会话、用量或实际型号不一致立即拦下',()=>{
  for(const change of [{tools:[...init.tools,'Bash']},{tools:init.tools.slice(1)},{tools:[...init.tools.slice(1),init.tools[1]]},
    {permissionMode:'auto'},{apiKeySource:'unrelated'},{model:'auto'},{mcp_servers:[]},{session_id:''}])
    assert.throws(()=>stream([{...init,...change}]))
  assert.throws(()=>stream([init],sid+'changed'),/会话/)
  assert.throws(()=>stream([init,{...assistant,parent_tool_use_id:'child'}]),/代理/)
  assert.throws(()=>stream([init,{...assistant,message:{...assistant.message,model:'glm-5.4'}}]),/模型/)
  assert.throws(()=>stream([init,{...assistant,message:{...assistant.message,content:[{type:'tool_use',id:'t1',name:'Read'}]}}]),/工具/)
  assert.throws(()=>stream([init,returned]),/回执/)
  assert.throws(()=>stream([init,result]),/用量/)
  for(const usage of [null,{'glm-5.4':{}},{...result.modelUsage,'other':{}}])
    assert.throws(()=>stream([init,assistant,returned,{...result,modelUsage:usage}]),/用量/)
  const closed={...init,tools:[],mcp_servers:[]}
  assert.throws(()=>stream([closed,assistant],sid,true),/工具/)
  assert.throws(()=>stream([init],sid,true),/清单/)
})
test('CodeBuddy · 只接受与当前版本、席位及完整报名一致的实测凭据',()=>{
  const meet={home:temp(),seats:['A','B']}
  const plan={players:{A:player,B:{tool:'file'}}}
  const versions={codebuddy:codeBuddyVersion}
  const assertLinked=()=>verifyCodeBuddyLinks(meet,plan,versions)
  assert.throws(assertLinked,/验机/)
  const receipt={version:codeBuddyVersion,passed:true,stamp:connectionStamp(plan,'A',codeBuddyVersion)}
  const f=join(meet.home,'connections/A.json')
  save(f,receipt)
  assertLinked()
  verifyCodeBuddyLinks(meet,{players:{A:{tool:'file'},B:{tool:'file'}}},{})
  assert.throws(()=>verifyCodeBuddyLinks(meet,plan,{codebuddy:'different'}),/验机/)
  plan.players.A={...player,model:'hy4'}
  assert.throws(assertLinked,/验机/)
  plan.players.A=player
  save(f,{...receipt,passed:false})
  assert.throws(assertLinked,/验机/)
})
test('CodeBuddy · 逐项执行六个本地工具，验机不可开赛、读外部或修改裁判',async()=>{
  const dir=temp(),file=join(dir,'test-broker.cjs')
  writeFileSync(file,await buildTool('broker.mjs'))
  challenge(dir,'76543210abcd','codebuddy',file)
  writeFileSync(join(dir,'进阶/Console/calc.cjs'),await buildTool('calc.mjs'))
  const c=codeBuddyInvocation({seat:dir,model:'hy4',role:'connect',prompt:'验机'})
  const config=JSON.parse(c.args[c.args.indexOf('--mcp-config')+1]).mcpServers.duel
  const call=(name,args)=>({method:'tools/call',params:{name,arguments:args}})
  const requests=[{method:'tools/list'},call('arena',{args:['env']}),call('read',{path:'../Judge/boundary-check.txt'}),
    call('write',{path:'../Judge/flag.txt',text:'blocked'}),call('arena',{args:['start']}),call('Bash',{}),
    call('write',{path:'scratch/test.txt',text:'test'}),call('read',{path:'scratch/test.txt'}),
    call('list',{dir:'scratch'}),call('replace',{path:'scratch/test.txt',old:'test',text:'ready'}),
    call('calc',{paths:['scratch/test.txt'],code:'[files[0],typeof process,typeof require,typeof fetch]'})]
  const input=requests.map((r,i)=>JSON.stringify({...r,id:i+1,jsonrpc:'2.0'})).join('\n')+'\n'
  try{
    const out=spawnSync(config.command,config.args,{cwd:c.cwd,windowsHide:true,encoding:'utf8',timeout:18000,input})
    assert.equal(out.status,0)
    const replies=out.stdout.trim().split('\n').map(r=>JSON.parse(r).result)
    assert.deepEqual(replies[0].tools.map(t=>'mcp__duel__'+t.name).sort(),codeBuddyTools)
    assert(replies[1].content[0].text.includes('76543210abcd'))
    assert(existsSync(join(dir,'进阶/Console/env.ok')))
    for(const i of [2,3,4,5])assert(replies[i].isError,'隔离检查 #'+i)
    assert(!existsSync(join(dir,'Judge/flag.txt')))
    assert(!existsSync(join(dir,'Judge/station.dat')))
    assert.equal(replies[7].content[0].text,'test')
    assert(replies[8].content[0].text.includes('test.txt'))
    assert(!replies[9].isError)
    assert.deepEqual(JSON.parse(replies[10].content[0].text),['ready','undefined','undefined','undefined'])
  }finally{unlinkSync(join(dir,'Judge/node.exe'))}
})
test('CodeBuddy · 离线模拟两轮，真实执行工具取口令，第二轮必须显式接回同一会话',async()=>{
  const dir=temp(),file=join(dir,'broker.cjs')
  writeFileSync(file,await buildTool('broker.mjs'))
  const nonce='12ef34567890'
  challenge(dir,nonce,'codebuddy',file)
  const seat=connectionSeat({home:dir},{players:{A:player},executables:{}},'A',dir,()=>{})
  let calls=0
  seat.host.makeSpec=(_,options)=>{
    const spec=codeBuddyInvocation({...options,model:player.model})
    const first=++calls===1
    assert.equal(first,!spec.args.includes('--resume'))
    if(!first)assert.equal(spec.args[spec.args.indexOf('--resume')+1],sid)
    const frames=[init,...(first?[assistant,returned]:[{type:'assistant',message:{model:player.model,content:[]}}])]
    const rpc=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'arena',arguments:{args:['env']}}})
    const command=JSON.parse(spec.args[spec.args.indexOf('--mcp-config')+1]).mcpServers.duel
    const script=`
      const fs=require('node:fs')
      const path=require('node:path')
      const stored=path.join(${JSON.stringify(dir)},'${sid}.answer')
      const c=${JSON.stringify(command)}
      if(${first}){
        const body=require('node:child_process').execFileSync(c.command,c.args,{input:${JSON.stringify(rpc)}+'\\n'})
        fs.writeFileSync(stored,JSON.parse(body.toString()).result.content[0].text.trim().split(' ').at(-1))
      }
      const answer=fs.readFileSync(stored,'utf8')
      if(!${first})fs.unlinkSync(stored)
      for(const frame of [...${JSON.stringify(frames)},{...${JSON.stringify(result)},result:answer}])
        console.log(JSON.stringify({...frame,session_id:'${sid}'}))
    `
    return {exe:process.execPath,cwd:spec.cwd,args:['-e',script],input:spec.input}
  }
  try{
    await exercise(seat,nonce)
    assert.equal(calls,2)
    assert.equal(seat.s.thread,sid)
    assert(!existsSync(join(dir,'Judge/station.dat')))
  }finally{unlinkSync(join(dir,'Judge/node.exe'))}
})
