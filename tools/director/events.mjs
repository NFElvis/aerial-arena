// Reduce each provider's wire stream to a common, public event schema.
// Never persist raw frames, tool bodies, reasoning, environment or stderr.
import {checkCodeBuddyInit,codeBuddyTools} from './codebuddy.mjs'
const sid=/^[A-Za-z0-9][A-Za-z0-9_-]{5,127}$/
export function clean(value,max=620){
  return String(value??'').slice(0,20_000)
    .replace(/<(think(?:ing)?|analysis|reasoning)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'')
    .replace(/`{3}[\s\S]*?(?:`{3}|$)/g,'[省略代码]')
    .replace(/\b(?:authorization|bearer|access[_-]?token|api[_-]?key|password|cookie|secret|private[_-]?key)\s*["'=:\s]+[^\r\n]*/ig,'[凭据已隐藏]')
    .replace(/(sk-|gh[pousr]_|github_pat_|AIza|ya29\.|ses_|session-)[\w.-]{5,}|[A-Za-z0-9_+/-]{36,}={0,2}/g,'[已隐藏]')
    .replace(/https?:\/\/[^\s]+|[a-zA-Z]:[\\/][^\r\n]+|\/(?:Users|home|mnt|tmp)\/[^\r\n]+/g,'[路径已隐藏]')
    .replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max)
}
export function fault(s){
  if(/gateway_auth|被网关在边缘拒绝/i.test(s))return '网关拒绝请求'
  if(/windows-acl workspace grant failed|SANDBOX_PREPARATION_FAILED/i.test(s))return '工作目录隔离准备失败'
  if(/failed to load AGENTS\.md.*os error 5/i.test(s))return '无法隔离上层项目说明'
  if(/unauthorized|not logged|login required|please log in|sign in|authentication (?:failed|required)|invalid.api.key|invalid_grant|401\b|未登录|请登录/i.test(s))return '登录失效'
  if(/insufficient.quota|insufficient.balance|billing|余额不足|额度耗尽|payment required/i.test(s))return '额度不足'
  if(/too many requests|rate.?limit|\b429\b|限流/i.test(s))return '限流'
  if(/connection reset|ECONN|socket hang up|ETIMEDOUT|fetch failed|network error|failed to connect|连接中断/i.test(s))return '连接中断'
  if(/AA_JOB_|permission denied|access denied|sandbox.*fail|forbidden|权限不足/i.test(s))return '权限或进程隔离故障'
  if(/invalid model|unknown model|model.*not found|unknown flag|unknown option|unrecognized argument/i.test(s))return '模型或启动参数不可用'
}
function toolClass(name,input){
  const n=String(name??'').toLowerCase()
  const cmd=typeof input==='string'?input:typeof input?.command==='string'?input.command:
    Array.isArray(input?.args)?input.args.join(' '):String(input?.command_line??input?.CommandLine??'')
  const m=cmd.match(/(?:\baa(?:\.cmd)?|arena\.cjs)\s+(selftest|check|practice|start|env|submit|finish|status|clock|review|fork|predict|seal|history)\b/i)
  if(m)return m[1].toLowerCase()
  if(n.endsWith('arena')&&/^(selftest|check|practice|start|env|submit|finish|status|clock|review|fork|predict|seal|history)\b/.test(cmd))return cmd.split(' ')[0]
  if(/web|delegate|subagent|spawn_agent|collab_tool_call|read_url|execute_url|download_url/.test(n))return '核查工具范围'
  if(/write|patch|edit|replace|file_change/.test(n))return '编辑'
  if(/read|search|list|grep|glob/.test(n))return '阅读'
  if(/calc/.test(n))return '推演'
  if(/exec|bash|shell|command|terminal/.test(n))return '命令'
  return '其他'
}
const plain=s=>typeof s==='string'?s:''
export function decoder(kind,emit,onSession,expected,model,{interview=false}={}){
  const pending=new Map(),seen=new Set()
  let session=expected,answer='',issue='',final=false,frames=0
  let codeBuddyReady=false,answeredByModel=false
  function note(id){
    if(!id)return
    if(typeof id!=='string'||!sid.test(id)||session&&session!==id)throw Error('会话编号不符，停止该席')
    if(!session){onSession(id);session=id}
  }
  function tool(id,name,input,end,failed=false,duration){
    const key=String(id??'').slice(0,180),now=Date.now()
    if(key&&seen.has(key))return
    if(!end){
      if(!key||pending.has(key))return
      if(pending.size>256)pending.clear()
      pending.set(key,{at:now,op:toolClass(name,input)})
      emit('tool-begin',{op:pending.get(key).op})
      return
    }
    const start=pending.get(key)
    if(key){seen.add(key);pending.delete(key)}
    const op=start?.op??toolClass(name,input)
    const ms=Number.isFinite(duration)&&duration>=0?Math.round(duration):start?now-start.at:null
    emit('tool',{op,failed:!!failed,ms})
  }
  const say=value=>{
    const text=clean(plain(value),1100)
    if(text&&text!==answer){answer=text;emit('message',{text})}
  }
  function problem(x){
    const type=fault(typeof x==='string'?x:JSON.stringify(x??''))
    if(type)issue=type
  }
  function line(raw){
    let o
    try{o=JSON.parse(raw)}catch{return}
    if(!o||typeof o!=='object')return
    const t=o.type??o.event
    if(typeof t!=='string'||/reasoning|thought|thinking/i.test(t))return
    frames++
    if(['error','turn.failed','session.error'].includes(t)){problem(o.error??o);issue||='运行器报告错误';return}
    if(kind==='codex'){
      if(t==='thread.started')note(o.thread_id)
      if(t==='turn.completed'){
        final=true
        const u=o.usage
        if(Number.isSafeInteger(u?.input_tokens)&&Number.isSafeInteger(u?.output_tokens))
          emit('usage',{input:u.input_tokens,output:u.output_tokens})
      }
      const a=o.item
      if(!a||!['item.started','item.completed'].includes(t))return
      if(a.type==='agent_message'&&t==='item.completed')say(a.text)
      if(['command_execution','file_change','mcp_tool_call','web_search','collab_tool_call'].includes(a.type))
        tool(a.id,a.type==='collab_tool_call'?a.type:a.tool??a.type,a.command??a.arguments,t==='item.completed',a.status==='failed'||!!a.exit_code)
    }else if(kind==='opencode'){
      if(!['step_start','step_finish','text','tool_use','session.created','session.started'].includes(t))return
      const p=o.part??o.properties?.part??o
      note(o.sessionID??o.session_id??p.sessionID??o.properties?.info?.id)
      if(t==='text'&&(!p.type||p.type==='text'))say(p.text)
      if(t==='tool_use'){
        const s=p.state??p
        tool(p.callID??p.id,p.tool,s.input,!['running','pending'].includes(s.status),s.status==='error',s.time?.end-s.time?.start)
      }
      if(t==='step_finish')final=true
    }else if(kind==='dsh'){
      if(t==='session'||t==='final')note(o.sessionId??o.session?.sessionId)
      if(t==='text'||t==='final')say(o.text??o.answer??o.response??o.content)
      if(t==='tool_call'||t==='tool_result'){
        const v=o.toolCall??o.call??o
        if(t==='tool_result'&&o.error?.code==='SANDBOX_PREPARATION_FAILED')issue='工作目录隔离准备失败'
        tool(v.toolCallId??v.callId??v.id,v.toolName??v.name??v.tool,v.args??v.input??v.arguments,t==='tool_result',o.isError||o.error||o.status==='error')
      }
      if(t==='final'){final=true;if(/error|fail|aborted|cancel/i.test(String(o.reason)))issue||='运行中断'}
    }else if(kind==='codebuddy'){
      if(t==='system'&&o.subtype==='init'){
        checkCodeBuddyInit(o,model,interview)
        note(o.session_id)
        codeBuddyReady=true
        return
      }
      if(!['assistant','user','result'].includes(t))return
      if(o.is_error||t==='result'&&o.subtype!=='success'){
        problem([o.result,o.errors,o.error])
        issue||='CodeBuddy 任务失败'
        return
      }
      if(!codeBuddyReady||!o.session_id)throw Error('CodeBuddy 未核实会话')
      note(o.session_id)
      if(o.parent_tool_use_id)throw Error('CodeBuddy 请求其他代理')
      if(t==='assistant'){
        if(o.message?.model!==model)throw Error('CodeBuddy 实际响应模型与报名不符')
        answeredByModel=true
      }
      for(const block of Array.isArray(o.message?.content)?o.message.content:[]){
        if(block?.type==='tool_use'){
          if(t!=='assistant'||interview||!block.id||!codeBuddyTools.includes(block.name))throw Error('CodeBuddy 请求了未批准的工具')
          tool(block.id,block.name,block.input,false)
        }
        if(block?.type==='tool_result'){
          if(t!=='user'||!pending.has(block.tool_use_id))throw Error('CodeBuddy 工具回执不匹配')
          tool(block.tool_use_id,null,null,true,block.is_error)
        }
      }
      if(t==='result'){
        const names=Object.keys(o.modelUsage??{})
        if(!answeredByModel||names.length!==1||names[0]!==model||pending.size)
          throw Error('CodeBuddy 缺少指定模型的独立用量记录或仍有未核对的工具')
        const usage=o.modelUsage[model]
        if(Number.isSafeInteger(usage?.inputTokens)&&Number.isSafeInteger(usage?.outputTokens))
          emit('usage',{input:usage.inputTokens,output:usage.outputTokens})
        say(o.result)
        final=true
      }
    }else if(kind==='doubao'){
      if(!['system','assistant','user','result','tool_use','tool_result'].includes(t))return
      note(o.session_id??o.sessionId??o.conversation_id)
      if(o.is_error){problem(o.result);issue||='豆包运行中断';return}
      if(t==='system'&&o.subtype==='init'&&o.model&&model&&o.model!==model)
        throw Error('豆包实际模型与报名不符')
      if(o.parent_tool_use_id)throw Error('豆包请求其他代理')
      const blocks=Array.isArray(o.message?.content)?o.message.content:[o]
      for(const block of blocks){
        if(block?.type==='tool_use')tool(block.id,block.name,block.input,false)
        if(block?.type==='tool_result')tool(block.tool_use_id,block.name,null,true,block.is_error)
        if(t==='assistant'&&block?.type==='text')say(block.text)
      }
      if(t==='result'){
        if(o.subtype&&o.subtype!=='success'){issue||='豆包任务未完成';return}
        say(typeof o.result==='string'?o.result:o.result?.text)
        final=true
      }
    }else if(kind==='agy'){
      const p=o.step_update
      note(o.conversation_id??o.init?.conversation_id??p?.conversation_id??o.result?.conversation_id)
      if(t==='init'&&o.init?.model&&model&&o.init.model!==model)throw Error('反重力实际模型与报名不符')
      if(p?.subagent_info)throw Error('反重力请求其他代理')
      if(p?.step_type==='tool')tool(p.step_index,p.tool_name??p.tool_info?.name,p.tool_info?.parameters,p.state==='DONE',p.tool_info?.error,p.duration_seconds*1000)
      if(t==='result'){
        final=true
        if(o.result?.status!=='SUCCESS'){problem(o.result?.error);issue||='反重力任务中断'}
        else say(o.result.response)
      }
    }
  }
  return {line,diagnostic:problem,report:()=>({session,answer,issue,final,frames})}
}
