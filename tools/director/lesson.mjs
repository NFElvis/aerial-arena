import {join} from 'node:path'
import {mkdirSync,existsSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {clients,exchange,lecturer,student,instructors} from './lesson-model.mjs'
import {root} from './process.mjs'
import {clean} from './events.mjs'
import {need,inRoot} from '../duet/files.mjs'
import {persist} from '../duet/persist.mjs'
import {historical,hash,practice,summary,replayCase,lateOnly} from './lesson-judge.mjs'
import {teach,learner} from './lesson-flow.mjs'
import {studyRoom} from './study-room.mjs'
import {lessons} from './lesson-policy.mjs'

const help=[
  'lesson link simulate 期号 [--reuse=旧期号]  两个本机进程全流程排练，模拟掉线和自动恢复',
  'lesson link host 期号 本机内网地址 --offline 或 --live  等待远程教练，未配对不开课',
  '三堂辅导 30 / 30 / 40 分钟，独立阶段 20 分钟，每阶段另计 5 分钟选稿。双方可点播、对比和加练。',
  'lesson episode 期号 --offline     三班全流程本地排练，绝不启动模型。可加 --resume 续跑',
  'lesson episode 期号 --report      从已完成记录重建节目单和看板，不调用模型',
  'lesson episode 新期号 --offline --reuse=旧期号  复排，只复用相同裁判、程序和赛程的本地比赛',
  'lesson episode 期号 --live        三班正式录制，使用真实模型额度，两位老师必须可用',
  '调度台 · 双教练特别篇。以下是单班入口，未指定 --live 不调用模型。',
  'lesson rehearse 课号             本地脚本走一课，真实裁判，无模型费用',
  'lesson run 课号 Astra --live      豆包读取自己的源码，Astra 辅导，使用模型额度',
  'lesson run 课号 Opus --live       需要本机已有该教练权限，不会尝试其他模型',
  'lesson run 课号 Self --live       独立自学，只调用豆包',
  'lesson clips 课号 稿号            对照开课版补录得分变化最大的两组试飞回放',
  'lesson view 课号                  只读核对单课堂历史、改稿、课后回放并生成网页',
  'lesson status 课号                查看本机进度，不发起模型调用',
  'lesson replay 课号                在本机复飞第 626、1708 局，输出原稿与首课候选回放',
  'run 可另加 --course 运行三堂课及独立改稿。中断后可加 --resume。仅豆包接收自己的完整源码。'
]
export function parse(argv){
  const [op,id,lane,...flags]=argv
  need(/^[A-Za-z][A-Za-z0-9_-]{0,38}$/.test(id??'')&&id,'请用英文和数字填写独立课号')
  if(op==='status'||op==='rehearse'||op==='replay'){
    need(argv.length===2,'离线模式只需课号')
    return {op,id,lane:'Script',live:false,rounds:1}
  }
  need(op==='run'&&['Astra','Opus','Self'].includes(lane)&&flags.includes('--live')&&
    flags.every(x=>['--live','--course','--resume'].includes(x))&&new Set(flags).size===flags.length,
    '请明确指定班级和 --live，或运行 lesson --help')
  return {op,id,lane,live:true,rounds:flags.includes('--course')?4:1,resume:flags.includes('--resume')}
}
// A scripted production rehearsal. No CLI discovery, accounts or external calls.
function mock(kind,prompt){
  const first=prompt.includes('第1稿从第0稿改出')
  const second=prompt.includes('第2稿从第1稿改出')
  if(kind==='code'){
    need(prompt.includes('/* @aerial-pilot')&&prompt.includes('function pilot(view)'),'排练学生缺少完整程序')
    if(first)need(!prompt.includes('&& view.inRange!==false'),'学生没有拿到第一稿')
    return JSON.stringify([first?{from:'aimErr<0.04',to:'aimErr<0.06'}:
      {from:'&& view.inRange!==false',to:''}])
  }
  if(prompt.includes('点播单')&&kind==='teacher'&&!first&&!prompt.includes('查一次换弹'))return '查一次换弹，再决定怎么讨论。【回放 下626 17.7 18.3 0.1】'
  if(prompt.includes('点播单')&&kind==='student'&&first&&!prompt.includes('看看左右两稿'))return '看看左右两稿都做了什么。【对比 0 1 16 10 12 0.5】'
  if(prompt.includes('点播单')&&kind==='teacher'&&first&&!prompt.includes('我来定地图'))return '我来定地图，去峰林换边打。【加练 1 天柱峰林 pressure 1】'
  if(kind==='teacher'){
    need(!prompt.includes('AA_MEM')&&!prompt.includes('@aerial-pilot'),'源码误发')
    if(second)return '两稿都飞过了，哪一稿更像你想要的打法？'
    if(first)return '开火次数多了，但也得看看有没有打中。还想试试别的想法吗？'
    if(prompt.includes('那两盏灯'))return '你可以试试。准星提示看当下，提前瞄准看下一刻。'
    return '说说 inRange 和你自己算的提前位置，180 米时要看的是同一个点吗？'
  }
  if(prompt.includes('先读自己的源码'))return '我翻了自己的开炮条件，怎么瞄准都要过两关。'
  if(prompt.includes('先聊聊，再决定'))return second?'这次我想比较两个改稿的结果。':'第一次改动跑完了，看看这个分数。'
  if(second)return '我还是喜欢第一稿。【收工1】'
  if(first)return '我再动一下自己的瞄准判断。【试飞1】'
  if(!prompt.includes('那两盏灯'))return '那两盏灯会不会在互相打架？【聊】'
  return '我去试飞一次。【试飞0】'
}
export function writeReport(dir,meta,rows){
  const body=['# '+(meta.live?meta.lane+' 班课堂实录':'本地脚本排练 · 非模型课堂'), '',
    meta.live?'豆包 2.2 Turbo 可以查看自己的完整程序。仅公开对话和战报进入课堂。':'师生发言和改动均为固定脚本，分数来自首届裁判。','',
    '本期练习使用首届 0.35.5 规则。每批四名陪练、六图、红蓝互换。起点和作业开局完全配对。','','## 公开课堂记录','']
  for(const e of rows){
    if(e.type==='turn'){
      const who=e.role==='教练'?(meta.live?meta.lane:'教练脚本'):e.role==='学生'?(meta.live?'豆包':'学生脚本'):'裁判'
      body.push('**'+who+' · '+e.task+'**　'+(e.text??'自动退回，'+e.reason),'')
    }
    if(e.type==='done'){
      body.push('### 本课结论','',e.result+'。'+(meta.live?'学生有效工时 '+(e.spentMs/1000).toFixed(1)+' 秒。':''),'')
      if(e.selectionBudgetMs)body.push('本阶段学习上限 '+e.developmentBudgetMs/60000+' 分钟。另有 '+e.selectionBudgetMs/60000+' 分钟选稿，实际选稿 '+(e.selectionMs/1000).toFixed(1)+' 秒。无有效输出等待 '+(e.failedMs/1000).toFixed(1)+' 秒，不扣时。','')
      if(e.drafts)body.push(...e.drafts.map(d=>'第 '+d.id+' 稿'+(d.id?'（从第 '+d.parent+' 稿修改）':'')+'　'+d.stats.all.points+' 分，'+d.stats.all.win+' 胜 '+d.stats.all.draw+' 平 '+d.stats.all.loss+' 负'+(d.id===e.pick?'　最终选择':'')),'')
      if(e.comparison)body.push('第 '+e.latest+' 稿与开课版相比，得分提高的开局 '+e.comparison.better+' 局，持平 '+e.comparison.equal+' 局，降低 '+e.comparison.worse+' 局。','')
    }
    if(e.type==='halt')body.push('中断记录 · '+e.message,'')
  }
  persist(join(dir,'课堂实录.md'),body.join('\n')+'\n')
}
export async function lesson(argv){
  if(!argv.length||argv[0]==='--help'){console.log(help.join('\n'));return}
  if(argv[0]==='clips'){
    need(argv.length===3,'请提供课号和稿号')
    return (await import('./lesson-clips.mjs')).clips(argv[1],Number(argv[2]))
  }
  if(argv[0]==='view'){
    need(argv.length===2&&/^[A-Za-z][A-Za-z0-9_-]{0,38}$/.test(argv[1]),'请填写一个单堂课号')
    return (await import('./lesson-view.mjs')).viewClass(argv[1])
  }
  if(argv[0]==='link')return (await import('./link.mjs')).linkCommand(argv.slice(1))
  if(argv[0]==='episode')return (await import('./episode.mjs')).episode(argv.slice(1))
  const cfg=parse(argv),parent=join(root,'versions','lessons')
  mkdirSync(parent,{recursive:true})
  const dir=inRoot(parent,cfg.id)
  const file=n=>inRoot(dir,n)
  const json=n=>JSON.parse(readFileSync(file(n),'utf8'))
  if(cfg.op==='replay'){
    need(existsSync(dir)&&existsSync(file('round-1-candidate.pilot.js')),'第一课尚无候选作业')
    const candidate=readFileSync(file('round-1-candidate.pilot.js'),'utf8')
    const writeOnce=(target,data)=>{
      if(existsSync(target))need(readFileSync(target,'utf8')===data,'已有不同回放，未覆盖')
      else writeFileSync(target,data,{flag:'wx'})
    }
    for(const no of [626,1708]){
      const {data,tapes}=await replayCase(candidate,no)
      for(const [i,name] of ['original','candidate'].entries()){
        const target=file('case-'+no+'-'+name+'.sortie.json')
        writeOnce(target,tapes[i])
      }
      persist(file('case-'+no+'.json'),JSON.stringify(data,null,2))
      console.log(no,'首个操作差异步',data.diffTick,'原版和试飞版蓝红机况',data.before.score.life,data.after.score.life)
    }
    if(!candidate.includes('return adjust(view,lessonBase1(view),lessonMemo1);'))return
    const extra=await lateOnly(candidate)
    writeOnce(file('extra-626-late-only.sortie.json'),extra.tape)
    writeOnce(file('extra-626-late-only.pilot.js'),extra.file)
    writeOnce(file('extra-626-late-only.json'),JSON.stringify(extra.data,null,2))
    console.log('第 626 局课后对照 · 发射前动作一致 · 首个差异步',extra.data.diffTick)
    return
  }
  if(cfg.op==='status'){
    need(existsSync(dir),'没有找到该课号')
    const r=json('progress.json')
    console.log(r.meta.id,r.meta.lane,r.status,'·',r.step,'\n',file('课堂实录.md'));return
  }
  const client=cfg.live?clients():null
  if(cfg.live)need((client.opencode||cfg.lane==='Self')&&client.doubao,'没有找到试课所需的 OpenCode 或豆包命令')
  const version=cfg.resume&&existsSync(dir)?json('progress.json').meta?.version:4
  need([2,3,4].includes(version),'课堂版本不匹配')
  const meta={id:cfg.id,lane:cfg.lane,live:cfg.live,rounds:cfg.rounds,version,
    learner,teacher:instructors[cfg.lane]??null,reviewer:'local',base:hash(historical())}
  if(cfg.resume)need(existsSync(dir),'没有可续接的课程')
  else{need(!existsSync(dir),'课号已存在，请另选课号或使用 --resume');mkdirSync(dir)}
  const lock=file('running.lock')
  writeFileSync(lock,String(process.pid),{flag:'wx'})
  try{
    let state={meta,events:[],status:'准备',step:'初始化'}
    if(cfg.resume){
      const old=json('progress.json')
      need(JSON.stringify(meta)===JSON.stringify(old.meta)&&old.status==='中断','只续接同班同版本的未完成课堂')
      state=old
    }
    const save=(name,x)=>persist(file(name),typeof x==='string'?x:JSON.stringify(x,null,2)+'\n')
    const startEvent=state.events.filter(e=>e.type==='turn'||e.type==='done')
    state.clocks??={}
    let count=0
    function update(step,status='进行中',event){
      state.status=status;state.step=step
      if(event){
        if(['turn','done'].includes(event.type)&&count++<startEvent.length){
          const prev=startEvent[count-1]
          need(event.type===prev.type&&event.task===prev.task&&event.text===prev.text&&event.reason===prev.reason,'已完成的记录不同，停止续接')
        }else state.events.push({at:new Date().toISOString(),...event})
      }
      console.log(status+' · '+step)
      save('progress.json',state);writeReport(dir,meta,state.events)
    }
    const history=[],previousDrafts={}
    let base=historical()
    let serial=0
    try{
      update('已开课')
      for(let round=1;round<=cfg.rounds;round++){
        const seed=4826+round,prefix='round-'+round+'-'
        const store=(n,v)=>save(prefix+n,v)
        let cachedTime=0
        const call=async(kind,input,ms,request={})=>{
          need(['student','teacher','code'].includes(kind),'未知课堂角色')
          const id=prefix+'reply-'+(++serial)+'.json'
          const key=hash(JSON.stringify([kind,input]))
          if(cfg.resume&&existsSync(file(id))){
            const cached=json(id)
            need(cached.key===key,'已保存的任务不匹配，停止恢复')
            if(kind==='student'||kind==='code')cachedTime+=cached.elapsed??0
            if(cached.timeout)throw Error('模型响应超时')
            return cached.answer
          }
          const label={teacher:'老师答复',student:'学生发言',code:'学生独立编程'}[kind]
          update('第'+round+'课 · '+(request.selecting?'学生选稿':label)+' '+serial)
          const isPupil=kind==='student'||kind==='code'
          const remaining=version===4?ms:[15,15,20,10][round-1]*60000-(state.clocks[round]??0)
          if(isPupil)need(remaining>0,'本课学生有效时间已耗尽')
          const started=Date.now()
          const previous=isPupil&&version!==4?Math.max(0,(state.clocks[round]??0)-cachedTime):0
          let answer,elapsed
          try{
            answer=cfg.live?await exchange(isPupil?
              student(client.doubao,learner,input):lecturer(client.opencode,cfg.lane,input),
              isPupil?Math.min(remaining,ms):ms):mock(kind,input)
          }catch(e){
            if(isPupil&&e.message==='模型响应超时')
              store('reply-'+serial+'.json',{key,timeout:true,previous,elapsed:Date.now()-started+previous})
            throw e
          }finally{
            elapsed=Math.max(1,Date.now()-started)
            if(isPupil&&version===4)cachedTime+=elapsed
            else if(isPupil){
              state.clocks[round]=(state.clocks[round]??0)+Date.now()-started
              cachedTime=state.clocks[round]
            }
          }
          store('reply-'+serial+'.json',{key,answer,previous,elapsed:elapsed+previous})
          return answer
        }
        const run=async(source,s)=>{
          const key=hash(source),id=prefix+'batch-'+key+'.json'
          if(cfg.resume&&existsSync(file(id))){
            const r=json(id)
            need(r.source===key&&r.seed===s,'已保存的练习无效')
            return r
          }
          update('第'+round+'课 · '+(source===base?'课前':'课后')+' 48 局')
          const result=await practice(source,s)
          save(id,result);console.log(summary(result))
          return result
        }
        store('start.pilot.js',base)
        const initial=await run(base,seed)
        const study=version===4?studyRoom({lane:cfg.lane,round,save,previous:previousDrafts}):null
        const {selected,report}=await teach({name:cfg.lane,history,round,base,initial,run,call,save:store,study,previous:previousDrafts,reserveMs:version===4?undefined:version===3?90000:0,now:()=>cachedTime,
          log:event=>update(event.task+(event.reason?' · '+event.reason:''),'进行中',{type:'turn',round,...event})})
        if(version===4){
          state.clocks[round]=report.spentMs
          state.selections??={}
          state.selections[round]=report.selectionMs
        }else if(state.clocks[round]){
          report.spentMs=state.clocks[round]
          store('report.json',report)
        }
        base=selected
        const {history:_,...result}=report
        update('第'+round+'课 · '+report.result,'进行中',{type:'done',...result})
      }
      update('所有课堂已结束','完成')
      console.log(file('课堂实录.md'))
    }catch(e){
      const message=clean(e.message,150)
      update(message,'中断',{type:'halt',message})
      throw e
    }
  }finally{unlinkSync(lock)}
}
