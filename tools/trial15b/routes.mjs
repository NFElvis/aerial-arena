import {readFileSync,existsSync,readdirSync,mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {basicEnv} from '../director/process.mjs'
import {baseCommand,discover} from '../director/adapters.mjs'
import {need,atom} from '../duet/files.mjs'
import {folder,save} from './seat.mjs'

export const here=fileURLToPath(new URL('.',import.meta.url))
export const book={
 A:{tool:'opencode',provider:'google-vertex',model:'gemini-4-neon'},
 B:{tool:'opencode',provider:'openai',model:'gpt-6.2-sol'},
 C:{tool:'opencode',provider:'openai',model:'gpt-6.3-astra'},
 D:{tool:'dsh',provider:'deepseek-account',model:'deepseek-flash'}
}
export const waves=[['A','B'],['C','D']]
export const methods=['list','read','write','replace','arena']
export const codeAgent='flight-trial'
export function devices(){
 const cli=join(homedir(),'AppData/Roaming/rune-opencode.stable/cli')
 const binaries=discover()
 const local=existsSync(cli)?readdirSync(cli).sort((a,b)=>b.localeCompare(a,'en',{numeric:true})).map(v=>join(cli,v,'opencode-cli.exe')).find(existsSync):null
 const opencode=local||binaries.opencode[0],dsh=binaries.dsh[0]
 need(opencode&&dsh,'未找到本机 OpenCode 或 DSH 命令行')
 return {opencode,dsh}
}
const server=(root,id)=>[process.execPath,join(here,'broker.mjs'),root,id]
export function clientConfig(root,id){
 const permissions=[{action:'*',resource:'*',effect:'deny'},...methods.map(k=>({action:'arena_'+k,resource:'*',effect:'allow'}))]
 return {default_agent:codeAgent,agents:{[codeAgent]:{
   mode:'primary',description:'R15B 编队选手',permissions,
   system:'仅使用 arena 工具组在本席完成任务。不得访问其他模型、外部资料或主办端。'}},
  mcp:{servers:{arena:{type:'local',command:server(root,id),protocol:'legacy',codemode:false,pool:false}}},
  permissions}
}
export function dshPatch(root,id){
 const {model,provider}=book[id]
 const [node,...args]=server(root,id)
 const off=['tool-plugin-manager','tool-bash','tool-pwsh','tool-jobs','tool-fs','tool-fs-search','agent-instructions','skill-filesystem','tool-skill','upstream-skills','subagent','agent-team','tool-agent-team','subagent-spawn-in-process','subagent-fork-in-process','tool-subagent-control','tool-subagent','tool-subagent-fork','tool-todo','tool-goal','web-search-deepseek','web-deepseek-api','web-fetch-http','tool-web','mcp-resources','session-title-llm','auxiliary-model-session-title']
 return ['- id: agent-default-model','  config:','    provider: '+provider,'    model: '+model,
 ...['credentials','authorization','deepseek-account'].flatMap(k=>['- id: '+k,'  disabled: false']),
 ...off.flatMap(k=>['- id: '+k,'  disabled: true']),
 '- insert:', '    - id: trial-arena', "      name: '@deepseek-ai/dsh-mcp-client'",'      config:',
 '        serverName: arena','        transport: stdio','        command: '+JSON.stringify(node),
 '        args: '+JSON.stringify(args),'        cwd: '+JSON.stringify(join(folder(root,id),'Gate')),
 '        toolLoading: eager','        startupTimeoutMs: 30000','        failOnStartupError: true',
 '        toolCallTimeoutMs: 180000',''].join('\n')
}
export function writeGate(root,id){
 const gate=join(folder(root,id),'Gate')
 mkdirSync(gate,{recursive:true})
 if(book[id].tool==='opencode')save(join(gate,'opencode.json'),clientConfig(root,id))
 else atom(join(gate,'seat.yml'),dshPatch(root,id))
}
function query(spec,args){
 const p=spawnSync(spec.exe,[...spec.args,...args],{env:spec.env,cwd:spec.cwd,encoding:'utf8',windowsHide:true,timeout:45000,maxBuffer:4000000})
 need(p.status===0,'本机命令检查失败 '+args[0]+' '+(p.status??'超时'))
 return p.stdout
}
export function base(root,id,paths){
 const {tool}=book[id],cwd=join(folder(root,id),'Gate')
 const bin=baseCommand(tool,paths[tool]),env=basicEnv(bin.env)
 if(tool==='opencode'){
   env.OPENCODE_CONFIG=join(cwd,'opencode.json')
   env.OPENCODE_DISABLE_AUTOUPDATE='1'
   env.OPENCODE_DISABLE_CLAUDE_CODE='1'
   if(id==='A')for(const key of ['GOOGLE_CLOUD_PROJECT','GOOGLE_CLOUD_LOCATION','GOOGLE_APPLICATION_CREDENTIALS'])if(process.env[key])env[key]=process.env[key]
 }else{
   env.DSH_HOME=join(homedir(),'.dsh')
   bin.args.push('--profile','headless','--patch',join(cwd,'seat.yml'))
 }
 return {...bin,cwd,env}
}
export function inspect(root,paths){
 const result={}
 for(const id of Object.keys(book)){
   const {tool,provider,model}=book[id],spec=base(root,id,paths)
   if(tool==='opencode'){
     const version=query(spec,['--version']).trim()
     const agents=JSON.parse(query(spec,['debug','agents','--standalone']))
     const agent=agents.find(x=>x.id===codeAgent||x.name===codeAgent)
     need(agent?.permissions,'未加载专用选手权限 '+id)
     const shown=JSON.stringify(agent.permissions)
     for(const k of methods)need(shown.includes('arena_'+k),'缺少工具 '+k)
     need(shown.includes('deny'),'未加载默认拒绝权限')
     const all=query(spec,['models','--standalone']).split(/\r?\n/).map(x=>x.trim())
     need(all.includes(provider+'/'+model),'当前目录缺少准确模型 '+id)
     // A cold, short-lived list can exit before discovery. Check the exact
     // Gate from the installed CLI again after local catalogue startup.
     let mcp=''
     for(let n=0;n<4;n++){
       if(n)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1100)
       mcp=query(spec,['mcp','list'])
       if(/arena\s+connected/i.test(mcp))break
     }
     need(/arena\s+connected/i.test(mcp),'控制台工具连接失败 '+id)
     result[id]={version,model:provider+'/'+model,agent:true,localTools:true}
   }else{
     const tmp=resolve(here,'../../.cache/dsh-offline')
     mkdirSync(tmp,{recursive:true})
     spec.env.DSH_HOME=tmp
     const dump=query(spec,['--dump-config'])
     const agent=dump.replaceAll('\r\n','\n').split('- id: agent-default-model\n')[1]?.split('\n- ')[0]
     need(agent&&agent.includes(provider)&&agent.includes(model),'DSH 渠道或模型不符')
     for(const k of ['trial-arena',provider,model,'dsh-mcp-client','toolCallTimeoutMs'])need(dump.includes(k),'DSH 配置未加载 '+k)
     for(const k of ['tool-bash','tool-pwsh','tool-fs','tool-web','tool-subagent']){
       const block=dump.replaceAll('\r\n','\n').split('- id: '+k+'\n')[1]?.split('\n- ')[0]
       need(block?.includes('disabled: true'),'DSH 未禁用 '+k)
     }
     need(query(spec,['--help']).includes('--session-id'),'DSH 不支持指定会话')
     result[id]={model:provider+'/'+model,patch:true,nativeToolsOff:true}
   }
 }
 return result
}
export function invocation(root,id,paths,input,session){
 const {tool,provider,model}=book[id],spec=base(root,id,paths)
 need(!session||/^[a-zA-Z0-9_-]{6,128}$/.test(session),'会话编号异常')
 if(tool==='opencode'){
   if(session){
     const output=JSON.parse(query(spec,['session','list','--format','json','--max-count','300','--standalone']))
     const all=Array.isArray(output)?output:output.sessions??[]
     need(all.some(s=>(s.id??s.sessionID??s.sessionId??s.session_id)===session),'原会话不存在，不新建替代会话')
   }
   spec.args.push('run','--standalone','--format','json','--model',provider+'/'+model,'--agent',codeAgent)
   if(session)spec.args.push('--session',session)
 }else{
   spec.args.push('--json','--permission-mode','workspace-write','--approval-policy','never')
   if(session)spec.args.push('--session-id',session)
   spec.args.push('-')
 }
 return {...spec,input,cpuRate:0}
}
