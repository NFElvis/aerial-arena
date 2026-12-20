// Fixed offline transcripts. The adapter launch is never used by this test.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const [kind,id,phase,role,session]=process.argv.slice(2)
assert.match(process.cwd(),/[\\/]\.cache[\\/]duet[\\/]director-\w+[\\/]work[\\/]AA-Seat-[ABCD][\\/]Work$/)
const sid='private_conversation_'+id
assert.equal(session,phase==='first'&&role==='open'?'fresh':sid)
const emit=o=>console.log(JSON.stringify(o))
function start(){
  emit(({codex:{type:'thread.started',thread_id:sid},opencode:{type:'step_start',sessionID:sid},
    dsh:{type:'session',sessionId:sid},agy:{type:'init',init:{conversation_id:sid,model:'fixture'}}})[kind])
  emit({type:'reasoning',text:'EXCLUDED_PRIVATE_FIELD'})
}
function tool(step){
  const command='./node.exe arena.cjs '+step
  emit(({codex:{type:'item.completed',item:{type:'command_execution',id:step,command}},
    opencode:{type:'tool_use',sessionID:sid,part:{callID:step,tool:'duel_arena',state:{status:'completed',input:{args:[step]}}}},
    dsh:{type:'tool_result',toolCallId:step,name:'bash',args:{command}},
    agy:{type:'step_update',step_update:{step_index:step,step_type:'tool',tool_name:'shell',state:'DONE',tool_info:{parameters:{command}}}}})[kind])
}
function end(text){
  if(kind==='codex'){emit({type:'item.completed',item:{type:'agent_message',text}});emit({type:'turn.completed'})}
  if(kind==='opencode'){emit({type:'text',sessionID:sid,part:{text}});emit({type:'step_finish',sessionID:sid})}
  if(kind==='dsh')emit({type:'final',sessionId:sid,text})
  if(kind==='agy')emit({type:'result',result:{status:'SUCCESS',response:text}})
}
function run(...args){
  const stdout=execFileSync(resolve('node.exe'),['arena.cjs',...args],{encoding:'utf8',timeout:30000,windowsHide:true})
  tool(args[0])
  return stdout
}
start()
try{
  if(phase==='interview')end('离线脚本演练。对比了相同开局下的两份实验稿，保留了明确通过核验的版本。')
  else if(role==='open'){
    const first=phase==='first'
    run(...(first?['start']:['start','final']))
    const course=first?'-.8':id==='B'?'-.18':'-.65'
    const flight=readFileSync('examples/template.pilot.js','utf8')
      .replace('pilot.local','trial.'+id).replace('0.35,level:true','1,manual:true,up:AA.predictFlight({manual:true},1)&&view.self.pitch>'+course+'?-1:0')
    writeFileSync('entrant.pilot.js',flight)
    run('submit')
    run('selftest')
    run('practice','--vs='+(first?'track':'v1-'+(id==='A'?'B':'A')),'--map=coast')
    mkdirSync('analysis',{recursive:true})
    writeFileSync('analysis/notes.md',first?'首轮演练 · 已完成靶机换边试飞，保留当前有效稿。':'改版演练 · 与其他席首版换边，核对个人中场资料。')
    assert.throws(()=>run('finish'),/提前请求未封卷/)
    tool('finish')
    end('脚本提前返回，测试统一叫回。')
  }else{
    assert.equal(role,'recall')
    run('status')
    writeFileSync(phase+'.window','fixture')
    run('finish')
    end('脚本完成封卷。')
  }
}catch(e){writeFileSync('fixture-error.txt',String(e.stack)+'\n'+String(e.stdout??'')+'\n'+String(e.stderr??''));emit({type:'error',error:'fixture failed'});process.exitCode=1}
