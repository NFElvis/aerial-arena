// Standalone two-turn proof. Uses no competition directory, signed seat,
// organizer key or pilot. Only an explicit --live may use model credits.
import {existsSync,mkdtempSync,writeFileSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {challenge,connectionSeat,exercise} from './connection.mjs'
import {probe,validateSeat} from './adapters.mjs'
import {codeBuddyBin,codeBuddyModels,codeBuddyBase} from './codebuddy.mjs'
import {basicEnv} from './process.mjs'
import {clean} from './events.mjs'
import {buildTool} from '../duet/pack.mjs'
import {need} from '../duet/files.mjs'

export async function runChecks(args){
  const [flag,...selected]=args
  if(flag==='--login'&&selected.length===0){
    const cli=codeBuddyBase(codeBuddyBin)
    const env=basicEnv(cli.env)
    delete env.CI
    console.log('仅登录腾讯国内站。请选择 Chinese Site，如已在聊天窗口请输入 /login。完成后输入 /exit。')
    const result=spawnSync(cli.exe,[...cli.args,'--setting-sources','project','--strict-mcp-config',
      '--settings','{"disableAllHooks":true}','--permission-mode','dontAsk'],{
      cwd:mkdtempSync(join(tmpdir(),'aa-codebuddy-login-')),env,stdio:'inherit',shell:false})
    need(result.status===0,'登录窗口已关闭，请核对是否已完成官方授权')
    return
  }
  need(!flag||flag==='--live','支持 --login 或 --live 和可选的模型编号')
  const models=selected.length?[...new Set(selected)]:codeBuddyModels
  need(models.every(m=>codeBuddyModels.includes(m)),'必须指定允许的模型，不能改用自动选择或预览版')
  const version=await probe('codebuddy',codeBuddyBin)
  console.log('CodeBuddy Code '+version+' · 国内站 · 独立验机')
  if(!flag){
    console.log('本机程序检查完成。没有调用模型、写入报名表或启动比赛。')
    console.log('登录后用 --live 验证 '+models.join('、')+'，每个模型最多两轮交互，会使用账号积分。')
    return
  }
  let halted=false,failed=false
  const stop=()=>{halted=true}
  const guard=()=>need(!halted,'已取消本次独立验机')
  const bytes=await buildTool('broker.mjs')
  process.on('SIGINT',stop);process.on('SIGTERM',stop)
  const seen=new Set()
  try{
    for(const model of models){
      guard()
      const player={tool:'codebuddy',model,provider:'codebuddy-cn'}
      validateSeat(player)
      const plan={players:{T:player},executables:{codebuddy:codeBuddyBin}}
      const dir=mkdtempSync(join(tmpdir(),'aa-codebuddy-'))
      const exe=join(dir,'Judge','node.exe')
      const broker=join(dir,'broker.cjs')
      const token=randomBytes(6).toString('hex')
      console.log('开始核验',model)
      try{
        writeFileSync(broker,bytes,{flag:'wx'})
        challenge(dir,token,player.tool,broker)
        const seat=connectionSeat({home:dir},plan,'T',dir,guard)
        await exercise(seat,token)
        need(!seen.has(seat.s.thread),'不同模型返回了同一会话，拒绝通过')
        seen.add(seat.s.thread)
        console.log('通过',model,'· 已核对模型、工具、口令和原会话')
      }catch(error){
        failed=true
        console.error('未通过',model,clean(error.message,150))
        if(halted||/登录失效|额度不足|限流|网关拒绝/.test(error.message)){
          console.error('账号或服务暂不可用，剩余型号不再提交请求。')
          break
        }
      }finally{
        for(const p of [exe,broker])if(existsSync(p))unlinkSync(p)
      }
    }
  }finally{process.off('SIGINT',stop);process.off('SIGTERM',stop)}
  if(failed)process.exitCode=1
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  runChecks(process.argv.slice(2)).catch(e=>{console.error(clean(e.message,180));process.exitCode=1})
