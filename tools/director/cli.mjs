import {resolve,join} from 'node:path'
import {existsSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {kitVersion} from '../duet/cup-policy.mjs'
import {directorVersion} from './version.mjs'
import {pathToFileURL} from 'node:url'
import {guard} from './process.mjs'
import {need} from '../duet/files.mjs'
import {download,portable} from './agy-portable.mjs'
import {tools,probe,discover,localLabel} from './adapters.mjs'
import {readPlan,homeFor,openMeet,dirFor,initPlan,inspectPlan} from './meet.mjs'
import {Director,readProgress,stopRequest,running} from './director.mjs'
import {writeBoard} from './dashboard.mjs'
import {clean} from './events.mjs'
import {connect} from './connection.mjs'
import {wakeSeat} from './service.mjs'
const help=[
 '苍穹竞技场 · 选手包 '+kitVersion+' · 赛事调度台 '+directorVersion+'　默认不启动裁判或选手',
 '  lesson --help          双教练课堂 · 三班整期排练、选片、单班试课，独立于首届赛事',
 '  doctor                 本机检查，仅查询版本和帮助',
 '  init 赛号 工作区       建立空报名表及只读看板，不启动比赛',
 '  panel 赛号 工作区      首次建表，之后只刷新和打开看板',
 '  status 赛号            检查进度与席位。查看看板不影响比赛',
 '  wake 赛号 席号          仅跳过该席正在等待的网关重连倒计时',
 '  link 赛号 席号        查看单席验机方式，另加 --probe=专用码 才会调用模型',
 '  check 赛号             校验完整报名表，生成这份名单的确认码',
 '  run 赛号 --confirm=码  正式发令或恢复，会使用指定模型的账号与额度',
 '  stop 赛号              停止本场调度，已开始的裁判计时不会暂停',
 '  install-agy            下载并校验本项目专用 Windows x64 便携程序'
]
import {resourceText} from './fairness.mjs'
export async function main(argv){
  const [command,name,arg]=argv
  if(command==='lesson')return (await import('./lesson.mjs')).lesson(argv.slice(1))
  if(command==='--version'){console.log(help[0]);return}
  if(!command||command==='--help'){console.log(help.join('\n'));return}
  if(command==='doctor'){
    const paths=discover()
    console.log('主办机',process.platform,process.arch,process.version)
    need(process.platform==='win32'&&process.arch==='x64'&&process.versions.node.startsWith('24.'),'请使用 Windows x64 和 Node.js 24')
    guard()
    const checks=await Promise.all(tools.map(async k=>{
      if(!paths[k]?.length)return [k,'未检测到']
      try{return [k,await probe(k,paths[k][0]),true]}catch(e){return [k,e.message]}
    }))
    for(const [k,info,ok] of checks){
      console.log(localLabel(k),info,ok?'· 本机命令可用':'· 尚不可用')
      if(!ok&&paths[k]?.length)process.exitCode=1
    }
    console.log('只需安装本场使用的工具。此检查不登录、不发令，不代表账号可用或模型已授权。')
    return
  }
  if(command==='install-agy'){
    await download();console.log('本机文件校验通过',portable);return
  }
  need(name&&argv.length<=(command==='link'||command==='panel'?4:3),'请指定赛号，详见 --help')
  const home=homeFor(name)
  if(command==='stop'){
    need(running(home),'没有正在运行的调度器')
    stopRequest(home)
    console.log('已请求停止本场调度。已启动的裁判计时不会暂停。');return
  }
  if(command==='init'||command==='panel'){
    need(arg&&(!argv[3]||argv[3]==='--no-open'),'请指定主办工作区')
    const meet=await openMeet(dirFor(name),resolve(arg),home)
    need(meet.meta.name===name,'赛号与目录不一致')
    const roster=join(home,'lineup.json')
    if(command==='init'||!existsSync(roster)){
      initPlan(meet)
      console.log('已创建空报名表，尚未发令')
    }
    const {plan,meet:bound}=await readPlan(name)
    need(meet.work===bound.work,'报名表已绑定其他目录')
    const state=readProgress(meet,plan)
    if(!running(home)){
      if(state.status==='运行中')state.status='已中断'
      writeBoard(meet,plan,state)
    }
    const view=join(home,'index.html')
    console.log('报名表',roster,'\n看板',view)
    console.log('操作说明',resolve(home,'../../../tools/director/README.md'))
    if(command==='panel'&&!argv[3]&&process.platform==='win32'){
      const app=spawn(join(process.env.SystemRoot,'explorer.exe'),[view],{stdio:'ignore',windowsHide:true})
      app.on('error',()=>console.log('请双击上方看板文件。'))
      app.unref()
    }
    return
  }
  need(['status','run','check','link','wake'].includes(command),'未知操作，请用 --help')
  if(command==='run')need(/^--confirm=[a-f0-9]{16}$/.test(arg??''),'没有本次发令确认码，未启动比赛')
  const {meet,plan}=await readPlan(name,{viewOnly:command==='status'})
  if(command==='link')return connect(meet,plan,arg,argv[3])
  const state=readProgress(meet,plan)
  if(command==='wake'){
    need(running(home),'主调度器未运行，不能另开选手')
    wakeSeat(meet,state,arg)
    console.log(arg+' 席 · 已通知原调度器立即重连，实际恢复以收到正常工具结果为准。')
    return
  }
  if(command==='status'){
    const live=running(home)
    if(!live){
      if(state.status==='运行中')state.status='已中断'
      writeBoard(meet,plan,state)
    }
    console.log(state.status,'·',state.stage,'·',name,meet.legacy?'· 旧计时，仅供查看':'')
    const {first,final}=meet.meta.config.limits
    console.log('首轮 '+first.minutes+' 分钟，满 '+first.finishAfterMinutes+' 分钟可交卷 · 第二轮 '+final.minutes+' 分钟，满 '+final.finishAfterMinutes+' 分钟可交卷')
    for(const id of meet.seats){
      const s=state.seats[id],p=plan.players[id],route=p.tool?localLabel(p.tool):'未报名'
      console.log(id,route,s.status,'· 已练',(s.first?.used??0)+(s.final?.used??0),'局',s.problem??'')
    }
    console.log(join(home,'index.html'))
    return
  }
  need(!running(home),'本场调度器正在工作，请用 status 查看')
  need(process.platform==='win32'&&process.arch==='x64','该版本需在 Windows x64 办赛')
  const {approval,versions,budget}=await inspectPlan(meet,plan)
  if(command==='check'){
    console.log('席位与本机程序校验通过，未发令。请核对渠道、模型、用量。')
    for(const id of meet.seats){
      const p=plan.players[id]
      console.log(id,p.label||'',localLabel(p.tool),versions[p.tool]||'',p.provider||'',p.model||'',p.effort||'')
    }
    console.log(resourceText(budget))
    console.log('同时开发',plan.concurrency,'席，每轮额外叫回上限',plan.recalls,'次，采访',plan.interviews?'开':'关')
    console.log('仅在明确批准正式发令后使用确认码',approval)
    return
  }
  need(arg==='--confirm='+approval,'报名表、工具版本或确认码不符，未发令')
  await new Director(meet,plan,{versions}).run()
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main(process.argv.slice(2)).catch(e=>{
    console.error('调度未完成 · '+clean(e.message,250));process.exitCode=1
  })
}
