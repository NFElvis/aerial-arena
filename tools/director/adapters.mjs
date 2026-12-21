import {join,basename,dirname,isAbsolute,resolve} from 'node:path'
import {homedir} from 'node:os'
import {existsSync,readFileSync,mkdirSync,statSync,writeFileSync} from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {basicEnv,root} from './process.mjs'
import {persist} from '../duet/persist.mjs'
import {inRoot,need,exact} from '../duet/files.mjs'
import {openSettings} from '../duet/opencode.mjs'
import {portable,verifyPortable} from './agy-portable.mjs'
import {codeBuddyBase,codeBuddyBin,codeBuddyModels,codeBuddyInvocation} from './codebuddy.mjs'

export const tools=['codex','opencode','dsh','agy','doubao','codebuddy']
const labels={codex:'Codex',opencode:'OpenCode',dsh:'DeepSeek Harness',agy:'Antigravity',doubao:'豆包 CLI',codebuddy:'CodeBuddy Code'}
const available=p=>{try{return !!p&&isAbsolute(p)&&statSync(p).isFile()}catch{return false}}
// Resolve only local installation metadata. No account, token or chat files.
function windowsInstalls(){
  if(process.platform!=='win32')return {}
  const locate=String.raw`[Console]::OutputEncoding=[Text.Encoding]::UTF8
$cx=@(Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue | ForEach-Object { $_.InstallLocation })
$keys='HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
$apps=@(Get-ItemProperty -Path $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -match '^(OpenCode|DeepSeek Harness)(\s+[0-9].*)?$' })
$result=@{codex=$cx;dsh=@();opencode=@()}
foreach($app in $apps){
  $name=if($app.DisplayName -like 'OpenCode*'){'opencode'}else{'dsh'}
  $folder=$app.InstallLocation
  if(!$folder -and $app.DisplayIcon){ $folder=Split-Path -Path ($app.DisplayIcon -replace ',\d+$','').Trim('"') -Parent }
  if($folder){$result[$name]+= $folder}
}
$result | ConvertTo-Json -Compress`
  try{
    const shell=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
    const json=execFileSync(shell,['-NoProfile','-NonInteractive','-Command',locate],
      {encoding:'utf8',windowsHide:true,timeout:10000,stdio:['ignore','pipe','ignore']})
    return JSON.parse(json.trim())
  }catch{return {}}
}
export function discover(installs=windowsInstalls()){
  const local=join(homedir(),'AppData','Local')
  const paths=name=>(process.env.PATH??'').split(';').filter(isAbsolute).map(d=>join(d,name))
  const suffix=(k,file)=>(installs[k]??[]).filter(p=>typeof p==='string'&&isAbsolute(p)).map(d=>join(d,file))
  const options={
    codebuddy:[codeBuddyBin],
    codex:[...suffix('codex','app/resources/codex.exe'),...paths('codex.exe')],
    opencode:[join(local,'Programs/ai.opencode.desktop/opencode-cli.exe'),...suffix('opencode','opencode-cli.exe'),
      ...suffix('opencode','resources/opencode-cli.exe'),...paths('opencode.exe'),...paths('opencode-cli.exe')],
    doubao:[...paths('doubao.exe')],
    dsh:[...suffix('dsh','resources/runtime/cli/bin/dsh.cmd'),
      join(local,'Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd'),...paths('dsh.exe'),...paths('dsh.cmd')],
    agy:[portable,join(local,'agy/bin/agy.exe'),join(homedir(),'.local/bin/agy.exe'),...paths('agy.exe')]
  }
  return Object.fromEntries(tools.map(k=>[k,[...new Set(options[k].filter(available).map(p=>resolve(p)))]]))
}
export const localLabel=k=>labels[k]??'异地文件'
const name=/^[a-zA-Z0-9][a-zA-Z0-9_:@.+-]{0,124}$/
const opaque=/^[a-zA-Z0-9][a-zA-Z0-9_-]{5,127}$/
function dshBinary(exe){
  if(exe.toLowerCase().endsWith('.exe'))return {exe,args:[],env:{}}
  // Invoke the vendor's bundled CLI entry point as Node. No cmd.exe with
  // model output, account names, paths, or prompts interpolated into a shell.
  const base=dirname(exe),target=resolve(base,'../../../../DeepSeek Harness.exe')
  const main=resolve(base,'../../../app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js')
  const body=exact(exe,4096).toString('utf8')
  need(body.includes('ELECTRON_RUN_AS_NODE=1')&&body.includes('dsh-desktop-host\\lib\\cli.js')&&available(target),
    '请提供官方桌面版的 dsh.cmd 或独立 dsh.exe')
  return {exe:target,args:['--expose-internals',main],env:{ELECTRON_RUN_AS_NODE:'1'}}
}
export function baseCommand(k,exe){
  need(available(exe),localLabel(k)+' 未安装或路径有误')
  if(k==='codebuddy')return codeBuddyBase(exe)
  const ok={codex:/^codex\.exe$/i,opencode:/^opencode(-cli)?\.exe$/i,agy:/^agy\.exe$/i,doubao:/^doubao\.exe$/i,dsh:/^dsh\.(cmd|exe)$/i}
  need(ok[k]?.test(basename(exe)),'只允许对应工具的命令行程序')
  return k==='dsh'?dshBinary(exe):{exe,args:[],env:{}}
}
export async function probe(k,exe){
  const bin=baseCommand(k,exe)
  if(k==='agy'&&resolve(exe)===resolve(portable))await verifyPortable(portable)
  const temp=join(root,'.cache','director','probe-'+k)
  mkdirSync(temp,{recursive:true})
  // Doubao validates the Windows profile directory even for --help. These
  // two read-only flags neither log in nor run a conversation.
  const env=k==='doubao'?basicEnv():basicEnv({...bin.env,HOME:temp,USERPROFILE:temp,DSH_HOME:temp,CODEX_HOME:temp,
    XDG_DATA_HOME:temp,XDG_CACHE_HOME:temp,XDG_STATE_HOME:temp,XDG_CONFIG_HOME:temp})
  if(k==='codebuddy')env.CODEBUDDY_CONFIG_DIR=join(temp,'empty')
  const run=args=>{
    const p=spawnSync(bin.exe,[...bin.args,...args],{env,cwd:temp,windowsHide:true,
      stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:18000,maxBuffer:300000})
    need(p.status===0,k+' 本地帮助检查失败')
    return p.stdout+'\n'+p.stderr
  }
  const version=run(['--version']).trim().match(/\d+\.\d+\.\d+(?:[-.][a-z\d.]+)?/i)?.[0]??'未知'
  const help=run([...({codex:['exec'],opencode:['run'],dsh:['--profile','headless'],agy:[],doubao:[],codebuddy:[]}[k]),'--help'])
  const flags={codex:['--json','--model','--skip-git-repo-check','resume'],opencode:['--format','--session','--model','--agent','--standalone','provider/model'],
    codebuddy:['--print','--resume','--model','--strict-mcp-config','--mcp-config','--disallowedTools','--allowedTools','--permission-mode','--setting-sources','stream-json'],
    doubao:['--resume','--model','--permission-mode','--effort','stream-json','-C','-p -'],
    dsh:['--json','--session-id','--permission-mode'],agy:['--model','--conversation','--output-format','--sandbox','--settings','--no-server','--mode','--disable-slash-commands']}[k]
  for(const flag of flags)need(help.includes(flag),k+' 缺少 '+flag)
  return version
}

export function validateSeat(s){
  need(s&&typeof s==='object','缺少席位')
  need(Object.keys(s).every(k=>['label','tool','provider','model','effort','exe'].includes(k)),'只填写选手信息，请勿粘贴登录或密钥')
  need(Object.values(s).every(v=>typeof v==='string'&&!/(?:sk-|AIza|gh[pousr]_|github_pat_|Bearer |ya29\.)[\w.-]{12,}/i.test(v)),'请勿填写凭据')
  need(!s.label||/^[a-zA-Z0-9 \u4e00-\u9fff·_.+-]{1,42}$/.test(s.label),'选手简称不合法')
  if(s.tool==='file'){
    need(!s.model&&!s.provider&&!s.effort,'异地文件席无需启动渠道')
    return
  }
  need(tools.includes(s.tool),'请选择已支持的编程工具或异地文件席')
  need(name.test(s.model??'')&&!/^(auto|default|unknown|填写模型)$/i.test(s.model),'需要明确指定模型，不能自动选择')
  if(s.tool==='opencode'||s.tool==='dsh')need(name.test(s.provider??''),'请指定原始渠道编号')
  if(s.tool==='doubao'){
    need(s.provider==='doubao'&&s.model!=='9','豆包需要明确指定账号目录中的模型，不能使用 Auto')
    need(!s.effort||['none','minimal','low','medium','high','xhigh','max'].includes(s.effort),'豆包推理档位不合法')
  }
  if(s.tool==='agy')need(s.provider==='google-subscription','反重力仅使用已登录的订阅，Vertex 请单独在 OpenCode 报名')
  if(s.tool==='codebuddy')need(s.provider==='codebuddy-cn'&&codeBuddyModels.includes(s.model),
    'CodeBuddy 必须使用国内站和指定的正式模型编号，不能用预览版替代')
  if(s.tool==='codex')need(s.provider==='openai','Codex 渠道必须为 openai')
  if(s.effort)need(['codex','opencode','agy','doubao'].includes(s.tool)&&name.test(s.effort),'该工具不支持此强度设置')
  if(s.tool==='codex'&&s.effort)need(['low','medium','high','xhigh','max','ultra'].includes(s.effort),'推理档位不合法')
  if(s.tool==='agy'&&s.effort)need(['none','low','medium','high','xhigh','max'].includes(s.effort),'反重力推理档位不合法')
  if(s.tool==='opencode')need(!s.model.includes('#')&&!s.provider.includes('#'),'请单独填模型与推理档位')
  if(s.tool==='dsh')need(s.provider!=='deepseek-official'||!s.model.includes('/'),'请单独填写服务商与模型')
}
export function codexHome(home){
  const profile=join(home,'codex')
  const config=join(profile,'config.toml')
  const canonical=readFileSync(join(root,'tools/duet/kit/profile.toml'),'utf8').replaceAll('\r\n','\n')
  mkdirSync(profile,{recursive:true})
  if(!existsSync(config))writeFileSync(config,canonical,{flag:'wx'})
  need(exact(inRoot(profile,'config.toml'),16000).toString('utf8').replaceAll('\r\n','\n')===canonical,
    'Codex 赛事权限有变化，请核对，禁止降级运行')
  return profile
}
export function compose(s,{seat,home,session,prompt,role}){
  validateSeat(s)
  need(!session||opaque.test(session),'会话编号格式不合法')
  const {tool:k,model,provider,effort}=s
  const cwd=inRoot(seat,'Work')
  const bin=baseCommand(k,s.exe)
  const add=(...parts)=>bin.args.push(...parts)
  const env=basicEnv(bin.env)
  let input=prompt,folder=cwd
  if(k==='codex'){
    const profile=inRoot(seat,'进阶/CodexProfile')
    const local=exact(inRoot(profile,'config.toml'),16000).toString('utf8').replaceAll('\r\n','\n')
    need(local===readFileSync(join(root,'tools/duet/kit/profile.toml'),'utf8').replaceAll('\r\n','\n'),'Codex 专用权限文件已变更')
    env.CODEX_HOME=codexHome(home)
    add('--no-daemon','-a','never','-c','web_search="disabled"','-c','features.multi_agent=false',
      '-c','project_doc_max_bytes=0','-c','project_root_markers=[]')
    if(effort)add('-c','model_reasoning_effort="'+effort+'"')
    add('exec')
    if(session)add('resume')
    add('--skip-git-repo-check','--json','--model',model)
    if(session)add(session)
    add('-')
  }else if(k==='codebuddy'){
    const spec=codeBuddyInvocation({seat,model,session,prompt,role})
    add(...spec.args)
    folder=spec.cwd
    input=spec.input
  }else if(k==='opencode'){
    folder=inRoot(seat,'进阶/OpenCode')
    const config=inRoot(folder,'opencode.json')
    need(JSON.stringify(JSON.parse(exact(config,120000)))===JSON.stringify(openSettings(seat)),'OpenCode 六工具配置不符')
    env.OPENCODE_CONFIG=config
    env.OPENCODE_DISABLE_AUTOUPDATE='1'
    if(provider.startsWith('google-vertex')){
      for(const key of ['GOOGLE_CLOUD_PROJECT','GOOGLE_CLOUD_LOCATION','GOOGLE_APPLICATION_CREDENTIALS'])
        if(process.env[key])env[key]=process.env[key]
    }
    add('run','--standalone','--format','json','--agent','air-seat','--model',provider+'/'+model+(effort?'#'+effort:''))
    if(session)add('--session',session)
    input='只允许 duel 的六项本地工具。仅在指令允许用工具时操作本席 Work，命令用 arena 的 args。\n'+prompt
  }else if(k==='dsh'){
    env.DSH_HOME=join(home,'dsh')
    mkdirSync(env.DSH_HOME,{recursive:true})
    if(provider==='deepseek-official'&&process.env.DEEPSEEK_API_KEY)env.DEEPSEEK_API_KEY=process.env.DEEPSEEK_API_KEY
    const patch=join(home,'route.yml')
    const policy=['- id: agent-default-model','  config:','    provider: '+JSON.stringify(provider),'    model: '+JSON.stringify(model)]
    if(provider==='deepseek-account')for(const id of ['credentials','authorization','deepseek-account'])
      policy.push('- id: '+id,'  disabled: false')
    for(const id of ['tool-web','web-search-deepseek','tool-subagent','tool-subagent-control','tool-subagent-fork','tool-agent-team','agent-team','subagent','subagent-fork-in-process','subagent-spawn-in-process'])
      policy.push('- id: '+id,'  disabled: true')
    persist(patch,policy.join('\n')+'\n')
    add('--profile','headless','--patch',patch,'--json','--permission-mode','workspace-write','--approval-policy','never')
    if(session)add('--session-id',session)
    add('-')
  }else if(k==='doubao'){
    // Stdin only. Use a specific session on resume, never the most recent
    // thread. Retain the vendor's file/network sandbox and approval policy.
    add('-C',cwd,'--model',model,'--output-format','stream-json','--permission-mode','ask_risky')
    if(effort)add('--effort',effort)
    if(session)add('--resume',session)
    add('-p','-')
  }else if(k==='agy'){
    add('--model',model,'--output-format','stream-json','--sandbox','--mode','auto','--no-server','--disable-slash-commands')
    add('--settings',JSON.stringify({permissions:{allow:[],deny:['unsandboxed(*)','mcp(*)','read_url(*)','execute_url(*)','download_url(*)']}}))
    if(effort)add('--effort',effort)
    if(session)add('--conversation',session)
    add('-p',prompt)
    input=''
  }else throw Error('未知运行器')
  return {exe:bin.exe,args:bin.args,cwd:folder,input,env}
}
