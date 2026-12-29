import {mkdtempSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {basicEnv,launch,root} from './process.mjs'
import {discover,baseCommand,validateSeat} from './adapters.mjs'
import {decoder,fault} from './events.mjs'
import {need} from '../duet/files.mjs'

const bundled=join(root,'.cache/director/lesson-clients/doubao-cli-2.42.1-win-x64/doubao.exe')
export const instructors={Astra:'openai/gpt-6.3-astra',Opus:'google-vertex/claude-opus-5-6@default'}
export function clients(){
  const installed=discover()
  return {opencode:installed.opencode[0],doubao:installed.doubao[0]??(existsSync(bundled)?bundled:null)}
}
export function settings(){
  const deny=[{action:'*',resource:'*',effect:'deny'}]
  return {default_agent:'lecturer',agents:{lecturer:{mode:'primary',description:'独立课堂，禁止调用工具',
    permissions:deny,system:'你是一名空战游戏教练，直接跟学生说话，按自己的风格教学，不替学生写程序。只依据本次课堂材料，不调用工具、读写文件、联网或委派任务。'}},permissions:deny}
}
// No session recovery by guesswork. The conductor rebuilds each role's view
// from accepted public messages only. Role-private prompts never cross lanes.
export function lecturer(exe,name,input){
  need(Object.hasOwn(instructors,name),'未知教练')
  const full=instructors[name], [provider,model]=full.split('/')
  const seat={tool:'opencode',provider,model,exe}
  validateSeat(seat)
  const command=baseCommand('opencode',exe)
  const cwd=mkdtempSync(join(tmpdir(),'arena-class-'))
  const config=join(cwd,'opencode.json')
  const cfg=settings()
  if(name==='Opus')cfg.providers={'google-vertex':{
    package:'@opencode/ai/providers/google-vertex/messages',
    models:{[model]:{package:'@opencode/ai/providers/google-vertex/messages'}}
  }}
  writeFileSync(config,JSON.stringify(cfg),{flag:'wx'})
  const env=basicEnv({OPENCODE_CONFIG:config,OPENCODE_DISABLE_AUTOUPDATE:'1',OPENCODE_DISABLE_PROJECT_CONFIG:'1',
    OPENCODE_DISABLE_CLAUDE_CODE:'1',OPENCODE_DISABLE_DEFAULT_PLUGINS:'1',OPENCODE_DISABLE_AGENTS_MD:'1'})
  if(name==='Opus')for(const k of ['GOOGLE_CLOUD_PROJECT','GOOGLE_CLOUD_QUOTA_PROJECT','GOOGLE_CLOUD_LOCATION','GOOGLE_VERTEX_LOCATION','GOOGLE_APPLICATION_CREDENTIALS'])
    if(process.env[k])env[k]=process.env[k]
  return {...command,tool:'opencode',cwd,env,model,args:['run','--standalone','--format','json','--agent','lecturer','--model',full],input}
}

export function visibleText(packet){
  if(typeof packet==='string')return packet
  if(Array.isArray(packet))return packet.filter(x=>x?.type==='text').map(x=>x.text??'').join('')
  if(packet?.content)return visibleText(packet.content)
  return packet?.text??''
}
export async function exchange(spec,timeout=90000){
  const block=type=>{if(type.startsWith('tool'))throw Error('课堂越界调用工具，已中止')}
  const feed=decoder(spec.tool,block,()=>{},undefined,spec.model)
  let raw='',diagnosis='',timedOut=false,detected=''
  function line(s){
    feed.line(s)
    let o
    try{o=JSON.parse(s)}catch{return}
    if(o.type==='error'||o.type==='session.error'||o.is_error){
      const message=o.error?.data?.message??o.error?.message??o.result??''
      diagnosis=/data.sharing/i.test(String(message))?'服务商要求先确认该模型的数据共享设置':fault(String(message))||'运行器异常'
    }
    if(spec.tool==='opencode'){
      if(o.type==='tool_use')throw Error('教室禁止工具调用')
      if(o.type==='text')raw+=o.part?.text??o.text??''
      const model=o.modelID??o.part?.modelID??o.part?.metadata?.modelID
      if(model)detected=model
    }else if(spec.tool==='doubao'){
      if(o.type==='system'&&o.subtype==='init'&&o.model)detected=o.model
      if(o.type==='assistant')raw=visibleText(o.message)||raw
      if(o.type==='result')raw=visibleText(o.result)||raw
      if(o.tool_calls_truncated||o.event?.content_block?.type==='tool_use')throw Error('课堂越界调用工具')
    }
    if(raw.length>50000)throw Error('回复太长，未投递')
  }
  const job=launch(spec,line,s=>{feed.diagnostic(s);if(!diagnosis)diagnosis=fault(s)||''})
  const timer=setTimeout(()=>{timedOut=true;job.stop()},timeout)
  try{
    const {code,issue}=await job.done
    if(timedOut)throw Error('模型响应超时')
    if(issue)throw issue
    const report=feed.report()
    need(code===0&&report.final&&!report.issue&&raw.trim(),diagnosis||report.issue||'模型无有效回答，退出码 '+code)
    need(!detected||detected===spec.model,'实际模型不符')
    return raw.trim()
  }finally{clearTimeout(timer);job.stop()}
}
export function student(exe,model,input){
  validateSeat({tool:'doubao',provider:'doubao',model,exe})
  const cwd=mkdtempSync(join(tmpdir(),'arena-student-'))
  return {...baseCommand('doubao',exe),tool:'doubao',model,cwd,env:basicEnv(),
    args:['-C',cwd,'--model',model,'--effort','medium','--output-format','stream-json','--permission-mode','ask_always','-p','-'],input}
}
