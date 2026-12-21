// Official WorkBuddy Code CLI, mainland site. The desktop app's lite bundle,
// DSH vault and WorkBuddy desktop login files are never used here.
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {mkdirSync,readdirSync} from 'node:fs'
import {inRoot,exact,need} from '../duet/files.mjs'
import {toolSettings} from '../duet/opencode.mjs'
import {root} from './process.mjs'
import {sha} from '../invite/draw.mjs'

export const codeBuddyVersion='2.191.3'
const pkg=join(root,'.cache','director','codebuddy-'+codeBuddyVersion,'node_modules','@tencent-ai','codebuddy-code')
export const codeBuddyBin=join(pkg,'bin','codebuddy')
export const codeBuddyModels=['minimax-m4','glm-5.4','hy4']
export const codeBuddyTools=['arena','calc','list','read','replace','write'].map(t=>'mcp__duel__'+t)
export function codeBuddyEnv(local=process.env.LOCALAPPDATA??join(homedir(),'AppData','Local')){
  // Separate the organizer's CLI login from consumer profiles. Sessions still
  // have distinct project directories and are resumed only by exact id.
  return {CODEBUDDY_INTERNET_ENVIRONMENT:'internal',CI:'1',
    CODEBUDDY_CONFIG_DIR:join(local,'AerialArena','CodeBuddyCN'),
    CODEBUDDY_DISABLE_PARENT_MEMORY:'1',CODEBUDDY_DISABLE_AUTO_MEMORY:'1',
    CODEBUDDY_CODE_DISABLE_AUTO_MEMORY:'1',CODEBUDDY_MEMORY_ENABLED:'0',
    CODEBUDDY_TEAM_MEMORY_ENABLED:'0',CODEBUDDY_TYPED_MEMORY_ENABLED:'0'}
}

// In 2.191.3 an empty --tools alone still advertises the native tools. Exclude
// every native tool explicitly, then verify the actual manifest on every turn.
const nativeTools=`Agent Read Write Edit Bash PowerShell Glob Grep EnterPlanMode ExitPlanMode
 TaskCreate TaskGet TaskUpdate TaskList WebFetch WebSearch TaskStop TaskOutput Skill SkillManage
 Component Mods AskUserQuestion AskUserForStructuredInput StructuredOutput Compact ToolSearch
 DeferExecuteTool SendMessage SendUserMessage TeamCreate TeamDelete NotebookEdit LSP ImageGen
 ViewImage LibraryUpload VideoGen AudioTranscribe Artifact ArtifactControl EnterWorktree
 LeaveWorktree CronCreate CronDelete CronList WeChatReply WeComReply WeComChannel PushNotification
 ReportFindings ComputerUse ListMcpResources ReadMcpResource WaitForMcpServers Workflow Monitor REPL
 A2AGetAgentCard A2ASendMessage A2AGetTask A2ACancelTask MessageColleague SpeakInChannel ChannelTasks
 CreateColleague CreateChannel ListColleagues ManageChannel DeleteColleague ManageColleague`.split(/\s+/)

export function codeBuddyBase(exe){
  need(resolve(exe)===codeBuddyBin,'仅支持赛事缓存中按版本安装的官方 CodeBuddy Code')
  const info=JSON.parse(exact(inRoot(pkg,'package.json'),100000))
  need(info.name==='@tencent-ai/codebuddy-code'&&info.version===codeBuddyVersion&&
    sha(exact(inRoot(pkg,'bin/codebuddy'),100000))==='ea76849c89330ebeecd598d049e1792ae4f7498ffec1a822814c349cf290caff'&&
    sha(exact(inRoot(pkg,'dist/codebuddy-headless.js'),60000000))==='a0eb2d83a548c978fae70ac7451a28a166a133b37a8a8fe294fe0408ce81517e',
    'CodeBuddy Code 版本或程序变化，请先复核工具权限')
  return {exe:process.execPath,args:[codeBuddyBin],env:codeBuddyEnv()}
}

export function codeBuddyInvocation({seat,model,session,prompt,role}){
  const cwd=inRoot(seat,'进阶/CodeBuddy')
  mkdirSync(cwd,{recursive:true})
  need(!readdirSync(cwd).length,'CodeBuddy 隔离入口存在额外文件，请检查本席')
  const interview=role==='interview'
  // Without this explicit override CodeBuddy lists all six in the init event
  // yet hides them from the model until ToolSearch (disabled here) runs.
  const direct=codeBuddyTools.map(t=>'NoDefer('+t+')').join(',')
  const args=['--model',model,'--setting-sources','project','--settings','{"disableAllHooks":true}','--permission-mode','dontAsk',
    '--strict-mcp-config','--tools',interview?'':direct,'--disallowedTools',...nativeTools]
  if(!interview){
    const settings=toolSettings(seat)
    settings.mcpServers.duel.defer_loading=false
    args.push('--mcp-config',JSON.stringify(settings),'--allowedTools',...codeBuddyTools)
  }
  if(session)args.push('--resume',session)
  if(role==='connect')args.push('--max-turns','4')
  args.push('--output-format','stream-json','--verbose','--print')
  return {args,cwd,input:interview?prompt:'仅用本席的六个 mcp__duel__ 工具。读写只在 Work 内。命令用 mcp__duel__arena 的 args 数组，省略 aa.cmd 和 node 前缀。\n'+prompt}
}

export function checkCodeBuddyInit(frame,model,interview=false){
  need(frame.model===model&&model,'CodeBuddy 启动模型与报名不符')
  need(frame.apiKeySource==='copilot.tencent.com','CodeBuddy 未确认国内站登录渠道')
  need(frame.permissionMode==='dontAsk','CodeBuddy 权限设置有变化')
  const tools=interview?[]:codeBuddyTools
  const servers=frame.mcp_servers
  need(Array.isArray(servers)&&servers.length===(interview?0:1)&&
    (interview||servers[0]?.name==='duel'&&servers[0]?.status==='connected')&&
    Array.isArray(frame.tools)&&frame.tools.length===tools.length&&tools.every(t=>frame.tools.includes(t)),
    'CodeBuddy 工具清单不符，拒绝开放其他工具')
  need(!!frame.session_id,'CodeBuddy 缺少会话编号')
}
