import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {realpathSync,mkdtempSync,readFileSync,writeFileSync,mkdirSync,existsSync,unlinkSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {challenge,connectionSeat} from '../tools/director/connection.mjs'
import {decoder,clean,fault} from '../tools/director/events.mjs'
import {exclusive,save,validatePlan,initPlan} from '../tools/director/meet.mjs'
import {listedSession,Seat} from '../tools/director/seat.mjs'
import {message} from '../tools/director/stories.mjs'
import {validateSeat,compose,discover} from '../tools/director/adapters.mjs'
import {directorVersion} from '../tools/director/version.mjs'
import {kitVersion} from '../tools/duet/cup-policy.mjs'
import {launch,root} from '../tools/director/process.mjs'
import {Director,readProgress,stopRequest,running} from '../tools/director/director.mjs'
import {page,summarize,snapshot} from '../tools/director/dashboard.mjs'
import {Recorder,readLog} from '../tools/director/record.mjs'
import {openSettings} from '../tools/duet/opencode.mjs'
import {sha} from '../tools/invite/draw.mjs'

const dir=()=>realpathSync.native(mkdtempSync(join(tmpdir(),'aa-monitor-')))
test('发布 · 自定义目录中的 Windows 工具按安装信息发现，版本与文件格式独立',()=>{
  assert.equal(kitVersion,'06.5')
  assert.equal(directorVersion,'0.2.0')
  const base=join(dir(),'测试 自定义目录')
  const suffix={codex:'app/resources/codex.exe',opencode:'opencode-cli.exe',dsh:'resources/runtime/cli/bin/dsh.cmd'}
  for(const rel of Object.values(suffix)){
    mkdirSync(join(base,rel,'..'),{recursive:true})
    writeFileSync(join(base,rel),'')
  }
  const choices=discover({codex:[base],opencode:[base],dsh:[base]})
  for(const [tool,rel]of Object.entries(suffix))assert(choices[tool].includes(join(base,rel)))
  assert.throws(()=>validateSeat({tool:'file',label:'token='+String(123)}),/简称/)
})
const sample=()=>{
  const home=dir(),work=dir(),seats=['A','B']
  const meet={home,work,meta:{name:'offline',kitHash:'local',session:'private_cc'},seats,seat:id=>join(work,id)}
  const plan=initPlan(meet,{})
  for(const id of seats)plan.players[id]={tool:'file'}
  return {plan,meet}
}
test('调度 · 未填模型、错渠道、备用模型、越权参数或改表一律拒绝',()=>{
  assert.throws(()=>validateSeat({tool:'dsh',provider:'workbuddy',model:'auto'}))
  assert.throws(()=>validateSeat({tool:'doubao',provider:'doubao',model:'9'}))
  assert.throws(()=>validateSeat({tool:'doubao',provider:'unknown',model:'fixture'}))
  assert.throws(()=>validateSeat({tool:'codex',provider:'openai',model:'foo\nbar'}))
  assert.throws(()=>validateSeat({tool:'agy',provider:'google-vertex',model:'test'}))
  assert.throws(()=>validateSeat({tool:'opencode',provider:'route',model:'m#variant'}))
  const {plan,meet}=sample()
  validatePlan(meet,plan)
  const s=readProgress(meet,plan)
  save(join(meet.home,'progress.json'),s)
  plan.recalls=1
  assert.throws(()=>readProgress(meet,plan),/改动/)
  plan.players.B={tool:'opencode',model:'demo',provider:'route',env:'extra'}
  assert.throws(()=>validatePlan(meet,plan),/密钥/)
  delete plan.players.B.env
  assert.throws(()=>validatePlan(meet,plan),/叫回/)
  plan.recalls=3
  validatePlan(meet,plan)
  assert.throws(()=>new Director(meet,plan,{fixture:{}}),/演练/)
})
test('调度 · 并发锁、停止与发令保护都不访问选手目录',()=>{
  const {meet,plan}=sample()
  const unlock=exclusive(meet.home)
  try{
    assert(running(meet.home))
    assert.throws(()=>exclusive(meet.home),/正在运行/)
    stopRequest(meet.home)
    assert.throws(()=>new Director(meet,plan).guard(),/停机/)
    assert(!existsSync(meet.seat('A')))
  }finally{unlock()}
  assert(!running(meet.home))
})
test('调度 · 五种运行器仅指定原会话和本席，拒绝自动选用最后一条会话',()=>{
  const home=dir(),seat=dir(),session='marker_old123',prompt='指令\n有引号 "'
  const sub=k=>{const f=join(seat,k);mkdirSync(f,{recursive:true});return f}
  const work=sub('Work')
  writeFileSync(join(sub('进阶/CodexProfile'),'config.toml'),readFileSync(join(root,'tools/duet/kit/profile.toml')))
  save(join(sub('进阶/OpenCode'),'opencode.json'),openSettings(seat))
  for(const [tool,provider] of [['codex','openai'],['opencode','google-vertex'],['dsh','custom'],['agy','google-subscription'],['doubao','doubao']]){
    const exe=join(home,tool+'.exe')
    writeFileSync(exe,'')
    const config={exe,tool,provider,model:'fixture'}
    const spec=compose(config,{seat,home,session,prompt})
    assert.equal(spec.cwd,tool==='opencode'?join(seat,'进阶/OpenCode'):work)
    assert(spec.args.includes(session))
    assert(!spec.args.some(a=>/^(--last|--continue|--dangerously.*|--auto)$/.test(a)))
    assert(!spec.env.NODE_OPTIONS&&!spec.env.OPENAI_API_KEY&&!spec.env.GITHUB_TOKEN)
    if(tool==='agy'){
      assert.equal(spec.args.at(-1),prompt)
      assert(!spec.env.GOOGLE_APPLICATION_CREDENTIALS)
      assert(spec.args.includes('--sandbox'))
    }else assert(spec.input.includes(prompt))
    if(tool==='dsh'){
      const readRoute=()=>readFileSync(join(home,'route.yml'),'utf8')
      assert.match(readRoute(),/provider: "custom"/)
      assert(!readRoute().includes('disabled: false'))
      const account=compose({...config,provider:'deepseek-account'},{seat,home,prompt})
      assert.equal(account.env.DSH_HOME,join(home,'dsh'))
      const route=readRoute()
      for(const id of ['credentials','authorization','deepseek-account'])
        assert(route.includes('- id: '+id+'\n  disabled: false'))
      assert(route.includes('- id: tool-subagent\n  disabled: true'))
    }
    if(tool==='codex'){
      assert(spec.args.includes('project_doc_max_bytes=0'))
      assert(spec.args.includes('project_root_markers=[]'))
      assert(spec.args.includes('features.multi_agent=false'))
    }
    if(tool==='doubao'){
      assert.deepEqual(spec.args,['-C',work,'--model','fixture','--output-format','stream-json',
        '--permission-mode','ask_risky','--resume',session,'-p','-'])
      assert.equal(spec.input,prompt)
    }
    if(tool==='opencode')assert(spec.args.includes('google-vertex/fixture'))
    assert.throws(()=>compose(config,{seat,home,session:'a&b',prompt}),/会话/)
  }
  assert(listedSession(JSON.stringify([{id:session}]),session))
  assert(!listedSession(JSON.stringify([{title:session,id:'different'}]),session))
  assert(!listedSession('garbled',session))
})
test('调度 · 流事件只保留公开摘要，忽略内部字段和工具正文',()=>{
  const sid='session-test001'
  const wire={
    codex:[{type:'thread.started',thread_id:sid},{type:'item.completed',item:{type:'reasoning',text:'hidden_payload'}},
      {type:'item.started',item:{type:'command_execution',id:'b',command:'node arena.cjs practice'}},
      {type:'item.completed',item:{type:'command_execution',id:'b',aggregated_output:'hidden_payload'}},
      {type:'item.completed',item:{type:'agent_message',text:'可见'}},{type:'turn.completed'}],
    opencode:[{type:'step_start',sessionID:sid},{type:'text',part:{type:'reasoning',text:'hidden_payload'}},
      {type:'tool_use',part:{tool:'duel_arena',callID:'1',state:{input:{args:['practice']},output:'hidden_payload',status:'completed'}}},
      {type:'text',part:{text:'可见'}},{type:'step_finish'}],
    dsh:[{type:'session',sessionId:sid},{type:'thinking',text:'hidden_payload'},
      {type:'tool_call',toolCallId:'1',name:'shell',args:{command:'aa.cmd practice'}},
      {type:'tool_result',toolCallId:'1',data:'hidden_payload'},{type:'final',answer:'可见',sessionId:sid}],
    doubao:[{type:'system',subtype:'init',model:'m',session_id:sid},
      {type:'assistant',message:{content:[{type:'thinking',text:'hidden_payload'},
        {type:'tool_use',id:'1',name:'shell',input:{command:'aa.cmd practice'}}]}},
      {type:'user',message:{content:[{type:'tool_result',tool_use_id:'1',content:'hidden_payload'}]}},
      {type:'result',subtype:'success',session_id:sid,result:'可见'}],
    agy:[{event:'init',conversation_id:sid,init:{model:'m'}},{event:'step_update',step_update:{step_index:1,
      step_type:'tool',state:'DONE',tool_name:'run_command',tool_info:{parameters:{CommandLine:'aa.cmd practice'},output:'hidden_payload'}}},
      {event:'result',result:{conversation_id:sid,response:'可见',status:'SUCCESS'}}]
  }
  for(const [k,items]of Object.entries(wire)){
    const rows=[],ids=[]
    const d=decoder(k,(type,data)=>rows.push({type,...data}),id=>ids.push(id),null,'m')
    d.line('invalid')
    for(const v of items)d.line(JSON.stringify(v))
    assert.equal(d.report().answer,'可见',k)
    assert(d.report().final)
    assert.deepEqual(ids,[sid])
    assert.equal(rows.filter(r=>r.type==='tool'&&r.op==='practice').length,1,k)
    assert(!JSON.stringify(rows).includes('hidden_payload'))
    assert(!JSON.stringify(rows).includes(sid))
    assert.throws(()=>decoder(k,()=>{},()=>{},'other_identity','m').line(JSON.stringify(items[0])),/会话/)
  }
  const db=()=>decoder('doubao',()=>{},()=>{},null,'m')
  assert.throws(()=>db().line(JSON.stringify({type:'system',subtype:'init',model:'other'})),/模型/)
  assert.throws(()=>db().line(JSON.stringify({type:'assistant',parent_tool_use_id:'other'})),/代理/)
  const failed=db()
  failed.line(JSON.stringify({type:'result',is_error:true,result:'authentication required'}))
  assert.equal(failed.report().issue,'登录失效')
  assert(!failed.report().final)
  assert.equal(fault('HTTP 429 too many requests'),'限流')
  assert.equal(fault('authentication required'),'登录失效')
  assert.equal(fault('AUTH 401 {"type":"gateway_auth"}'),'网关拒绝请求')
  assert.equal(fault('windows-acl workspace grant failed: SetNamedSecurityInfoW failed'),'工作目录隔离准备失败')
  const blocked=decoder('dsh',()=>{},()=>{},null,'m')
  blocked.line(JSON.stringify({type:'tool_result',status:'error',error:{code:'SANDBOX_PREPARATION_FAILED'}}))
  blocked.line(JSON.stringify({type:'final',reason:'error'}))
  assert.equal(blocked.report().issue,'工作目录隔离准备失败')
  assert(!clean('公开<analysis>hidden_payload</analysis> sk-hidden_payload apiKey:"hidden_payload"').includes('hidden_payload'))
})
test('调度 · 私有源文件独立留存，恢复不会重复计练习，数据不能注入网页',()=>{
  const {meet,plan}=sample()
  const dir=join(meet.work,'Work'),name='first-1790123456789-1f2a3e',folder=join(dir,'practice',name)
  mkdirSync(folder,{recursive:true})
  const src='sample_code_00001',hash=sha(src)
  const srcFile=join(dir,'entrant.pilot.js')
  const active={start:1,receipt:{hash,version:1},file:src}
  writeFileSync(srcFile,src)
  const rec=new Recorder(meet.home,'A','first',dir)
  for(const games of [2,4,4]){
    save(join(folder,'summary.json'),{snapshot:'history/'+hash+'.pilot.js',totals:{games,wins:games}})
    rec.scan(active,true)
  }
  const after=new Recorder(meet.home,'A','first',dir)
  after.scan(active,true)
  after.add('message',{text:'</script><script>alert(1)</script>'})
  const rows=readLog(after.log)
  assert.equal(summarize(rows).practice,4)
  assert.equal(rows.filter(r=>r.type==='receipt').length,1)
  assert.equal(readFileSync(join(after.base,'versions',hash+'.pilot.js'),'utf8'),src)
  const state=readProgress(meet,plan);state.seats.A.thread='PRIVATE_ID'
  const html=page(snapshot(meet,plan,state))
  for(const v of [src,'PRIVATE_ID','<script>alert',meet.meta.session])assert(!html.includes(v))
})
test('调度 · 首轮和改版沿用原发令卡，叫回、采访不提供打法',()=>{
  assert.match(message('first','open',10),/60 分钟/)
  assert.match(message('final','open',10),/start final/)
  assert.match(message('first','recall',10),/status/)
  assert.match(message('interview','interview',10,{}),/不得使用工具/)
  const {meet,plan}=sample(),host=new Director(meet,plan)
  host.state=readProgress(meet,plan)
  host.state.seats.A.thread='unique-seat-01'
  mkdirSync(join(meet.seat('B'),'Work'),{recursive:true})
  assert.throws(()=>new Seat(host,'B','first').bind('unique-seat-01'),/不同席位/)
})
test('调度 · 验机使用独立工作区和处理器预算，只构造参数不执行',()=>{
  const {meet,plan}=sample(),temp=dir()
  plan.players.A={tool:'doubao',provider:'doubao',model:'fixture',effort:'high'}
  plan.executables.doubao=join(temp,'doubao.exe')
  writeFileSync(plan.executables.doubao,'')
  mkdirSync(join(temp,'Work'))
  const seat=connectionSeat(meet,plan,'A',temp,()=>{})
  const spec=seat.spec('connect','fixture')
  assert.equal(spec.cwd,join(temp,'Work'))
  assert(spec.cpuRate>0&&spec.cpuRate<=4500)
  assert.equal(spec.args[spec.args.indexOf('--effort')+1],'high')
  assert(!spec.args.includes('--resume'))
  assert(!existsSync(meet.seat('A')))
})
test('调度 · 独立验机只有口令，无法启动或提交到正式裁判',async()=>{
  const seat=dir()
  challenge(seat,'beef0000','opencode',join(root,'tools/duet/broker.mjs'))
  unlinkSync(join(seat,'Judge','node.exe'))
  const cwd=join(seat,'进阶','Console')
  assert(!existsSync(join(seat,'Judge','station.cjs')))
  assert(!existsSync(join(seat,'Judge','station.json')))
  assert(!existsSync(join(seat,'Work','seat.json')))
  const marker=join(cwd,'env.ok')
  assert(!existsSync(marker))
  assert(readFileSync(join(cwd,'arena.cjs'),'utf8').includes('beef0000'))
  assert(!existsSync(marker))
  for(const op of ['start','finish','env']){
    const lines=[]
    const p=launch({exe:process.execPath,cwd,args:['arena.cjs',op]},line=>lines.push(line))
    assert.equal((await p.done).code,op==='env'?0:2)
    assert.deepEqual(lines,op==='env'?['验机口令 beef0000']:[])
    assert.equal(existsSync(marker),op==='env')
  }
})
test('调度 · UTF-8 多行发令、原样传参、独立终止进程树',{timeout:14000},async()=>{
  const cwd=dir(),input='思路与记录\n第二行',args=['a"b c\\','有 空格','& | %x%']
  let lines=[]
  const p=launch({exe:process.execPath,cwd,input,args:['-e',
    'console.log(JSON.stringify([require("node:fs").readFileSync(0,"utf8"),process.argv.slice(1)]))',...args]},x=>lines.push(x))
  assert.equal((await p.done).code,0)
  assert.deepEqual(JSON.parse(lines[0]),[input,args])
  const file=join(cwd,'unexpected.txt')
  const script='setTimeout(()=>require("node:fs").writeFileSync("unexpected.txt","bad"),1300)'
  const child=launch({exe:process.execPath,cwd,args:['-e',
    'require("node:child_process").spawn(process.execPath,["-e",'+JSON.stringify(script)+'],{stdio:"ignore"});console.log("ready");setInterval(()=>{},500)']},
    line=>{if(line==='ready')child.stop()})
  const timer=setTimeout(()=>child.stop(),5000)
  try{await child.done}finally{clearTimeout(timer)}
  await delay(1550)
  assert(!existsSync(file))
})
