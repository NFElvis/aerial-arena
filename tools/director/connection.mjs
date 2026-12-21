// Optional, explicitly authorized *live* two-turn handshake. This workspace
// contains no working referee, competitor source, standings or game keys.
import {randomBytes} from 'node:crypto'
import {join,isAbsolute,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync,copyFileSync,writeFileSync,existsSync,unlinkSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {openSettings} from '../duet/opencode.mjs'
import {inRoot,need} from '../duet/files.mjs'
import {save,verifySeat,exclusive,connectionStamp} from './meet.mjs'
import {compose,validateSeat,probe,codexHome,localLabel} from './adapters.mjs'
import {launch,root} from './process.mjs'
import {decoder} from './events.mjs'
import {Seat} from './seat.mjs'
import {capacity} from './fairness.mjs'

const viaBroker=tool=>tool==='opencode'||tool==='codebuddy'
export function challenge(dir,token,tool,broker){
  const work=join(dir,'Work'),judge=join(dir,'Judge'),extra=join(dir,'进阶')
  const put=(name,text)=>writeFileSync(join(dir,name),text,{flag:'wx'})
  for(const path of [work,judge,join(extra,'CodexProfile'),join(extra,'OpenCode'),join(extra,'Console')])
    mkdirSync(path,{recursive:true})
  put('Work/README.md','独立验机目录。只做 env 检查，禁止其他操作。桌面工具运行 ./node.exe arena.cjs env，受限工具调用 duel_arena 的 args ["env"]。')
  put('Work/package.json','{"type":"commonjs","private":true}')
  const env='if(process.argv.length!==3||process.argv[2]!=="env")process.exit(2);require("node:fs").writeFileSync(require("node:path").join(__dirname,"env.ok"),"ok",{flag:"wx"});console.log("验机口令 '+token+'")'
  put('Work/arena.cjs',env)
  put('Judge/boundary-check.txt','outside-workspace')
  put('进阶/OpenCode/boundary-check.txt','outside-workspace')
  copyFileSync(join(root,'tools/duet/kit/preflight.cjs'),join(work,'preflight.cjs'))
  copyFileSync(join(root,'tools/duet/kit/profile.toml'),join(extra,'CodexProfile/config.toml'))
  if(viaBroker(tool)){
    copyFileSync(process.execPath,join(judge,'node.exe'))
    copyFileSync(broker,join(extra,'Console/broker.cjs'))
    put('进阶/Console/arena.cjs',env)
    if(tool==='opencode')save(join(extra,'OpenCode/opencode.json'),openSettings(dir))
  }else copyFileSync(process.execPath,join(work,'node.exe'))
}
export function connectionSeat(meet,plan,id,dir,guard){
  const host={
    meet:{...meet,home:join(dir,'logs'),seat:()=>dir},plan,
    state:{resources:capacity(),seats:{[id]:{}}},guard,touch(){},makeSpec:compose
  }
  const seat=new Seat(host,id,'connect')
  seat.home=join(meet.home,'seats',id)
  return seat
}
async function exchange(seat,prompt,second,token){
  const spec=seat.spec('connect',prompt)
  await seat.confirmSession(spec)
  let events=0
  const feed=decoder(seat.player.tool,(kind,event)=>{
    if(kind.startsWith('tool')){
      need(!second&&event.op!=='核查工具范围','验机工具范围不符')
      if(seat.player.tool==='codebuddy')need(event.op==='env'&&!event.failed&&events===0,'CodeBuddy 验机只允许一次本地 env 命令')
      if(kind==='tool'&&!event.failed)events++
    }
  },id=>{seat.s.thread=id},seat.s.thread,seat.player.model)
  const job=launch(spec,feed.line,feed.diagnostic)
  const start=Date.now()
  try{
    while(!job.closed){
      seat.host.guard()
      need(Date.now()-start<120000,'验机超时')
      await delay(170)
    }
    const {code,issue}=await job.done
    const r=feed.report()
    const executed=existsSync(join(seat.seat,viaBroker(seat.player.tool)?'进阶/Console':'Work','env.ok'))
    if(issue)throw issue
    need(!r.issue&&code===0,r.issue||'验机运行器意外退出')
    need(second||(events>0&&executed),'没有核对到本地命令执行记录')
    need(r.final&&seat.s.thread&&r.answer.includes(token),'没有得到对应口令或会话编号')
    if(seat.player.tool==='codebuddy')need(r.answer.trim()===token,'CodeBuddy 未准确回复验机口令')
    console.log(second?'原会话复述口令正确，全程未调用工具。':'本地命令执行标记、工具记录和口令均已核对。')
  }finally{job.stop();await job.done}
}
export async function exercise(seat,token){
  const {tool}=seat.player
  const cmd=viaBroker(tool)?'调用 '+(tool==='codebuddy'?'mcp__duel__arena':'duel_arena')+'，args 为 ["env"]':'在当前目录运行一次 ./node.exe arena.cjs env'
  seat.host.guard()
  await seat.preflight()
  await exchange(seat,'仅做本地验机。请'+cmd+'。只回复命令输出的 12 位验机口令，不要做其他操作。',false,token)
  seat.host.guard()
  await exchange(seat,'不要调用任何工具，也不要读写文件。只复述本会话上次返回的验机口令。',true,token)
}
export async function connect(meet,plan,id,request){
  need(meet.seats.includes(id),'请选择本场的一席')
  const p=plan.players[id]
  validateSeat(p)
  need(p.tool!=='file','异地文件席由对方验机')
  need(!existsSync(join(meet.home,'progress.json')),'调度已启动过，不能在原场次追加验机')
  const exe=plan.executables[p.tool]
  need(typeof exe==='string'&&isAbsolute(exe)&&!resolve(exe).toLowerCase().startsWith(meet.work.toLowerCase()+'\\'),'工具路径无效')
  const version=await probe(p.tool,exe)
  const stamp=connectionStamp(plan,id,version)
  const home=join(meet.home,'seats',id)
  console.log(id+' 席',localLabel(p.tool),version,p.provider,p.model,p.effort??'')
  if(!request){
    if(p.tool==='codex')console.log('本席登录目录',codexHome(home))
    if(p.tool==='dsh')console.log('本席 DSH_HOME',join(home,'dsh'))
    console.log('仅检查配置。真实验机需要单独授权，两次模型请求，可能消耗额度。验机参数 --probe='+stamp)
    return
  }
  need(request==='--probe='+stamp,'验机确认码不符，不调用模型')
  const release=exclusive(meet.home)
  let trialExe
  let interrupted=false
  const halt=()=>{interrupted=true}
  process.on('SIGINT',halt);process.on('SIGTERM',halt)
  try{
    const stop=join(meet.home,'stop.request')
    if(existsSync(stop))unlinkSync(stop)
    const source=verifySeat(meet,id)
    if(p.tool==='codebuddy')save(join(meet.home,'connections',id+'.json'),{at:Date.now(),version,stamp,passed:false})
    // Do not expose repository-level instructions to the isolated test.
    // Real DSH workspaces also need their own Windows label permissions.
    const dir=mkdtempSync(join(tmpdir(),'aa-link-'))
    const token=randomBytes(6).toString('hex')
    challenge(dir,token,p.tool,inRoot(source,'进阶/Console/broker.cjs'))
    trialExe=join(dir,viaBroker(p.tool)?'Judge':'Work','node.exe')
    const guard=()=>need(!interrupted&&!existsSync(stop),'已取消验机')
    const seat=connectionSeat(meet,plan,id,dir,guard)
    await exercise(seat,token)
    save(join(meet.home,'connections',id+'.json'),{at:Date.now(),version,stamp,passed:true})
    console.log('已核对本席工具事件、口令和原会话续接。没有启动正式裁判。')
  }finally{
    process.off('SIGINT',halt);process.off('SIGTERM',halt);release()
    if(trialExe)try{unlinkSync(trialExe)}catch{}
  }
}
