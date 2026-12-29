import {mkdirSync,readFileSync,writeFileSync,unlinkSync,existsSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {root} from './process.mjs'
import {need,inRoot} from '../duet/files.mjs'
import {persist} from '../duet/persist.mjs'
import {arena,board,stats,students,titles} from './episode-arena.mjs'
import {hash,historical} from './lesson-judge.mjs'
import {studyRoom} from './study-room.mjs'
import {teach,learner} from './lesson-flow.mjs'
import {classRules,goals,screen} from './lesson-policy.mjs'

export const coaches=students.slice(0,2)
const roles=[['Astra','teacher'],['Opus','teacher'],...students.map(x=>[x,'student'])]
const owner=(lane,role)=>role==='teacher'?lane:titles[lane]
export function options(argv){
  const [id,mode,flag]=argv
  const reuse=mode==='--offline'&&flag?.match(/^--reuse=([a-zA-Z][a-zA-Z0-9_-]{0,38})$/)?.[1]
  need(id&&/^[a-zA-Z][a-zA-Z0-9_-]{0,38}$/.test(id)&&['--offline','--live','--report'].includes(mode)&&
    (argv.length===2||argv.length===3&&(flag==='--resume'&&mode!=='--report'||reuse)),
    '用法：lesson episode 独立期号 --offline [--resume] 或 --report。仅 --live 会实际调用模型')
  return {id,live:mode==='--live',resume:flag==='--resume',report:mode==='--report',reuse:reuse||undefined}
}
export function leaders(scores,ids){
  const best=Math.max(...ids.map(k=>scores[k].points))
  return ids.filter(k=>scores[k].points===best)
}
const safeJson=x=>JSON.stringify(x,null,2)+'\n'
export function noteResult(suggestions,pick,drafts){
  const used=new Set()
  for(let i=pick;i>0;i=drafts[i].parent)used.add(i)
  return suggestions.map(x=>({...x,status:x.id===pick?'交卷版':used.has(x.id)?'由此继续改':'未选入交卷路线'}))
}
async function channel(cfg,link){
  if(!cfg.live){
    const {scripted}=await import('./episode-cast.mjs')
    return (lane,role,text,ms,meta,serial)=>link&&lane==='Opus'&&role==='teacher'?
      link.ask(serial,text,meta):scripted(lane,role,text,meta)
  }
  const {clients,lecturer,student,exchange}=await import('./lesson-model.mjs')
  const c=clients()
  need(c.doubao&&c.opencode,'本机没有完整三班需要的工具')
  return (lane,role,text,ms,meta,serial)=>{
    if(link&&lane==='Opus'&&role==='teacher')return link.ask(serial,text,meta)
    return exchange(role==='teacher'?lecturer(c.opencode,lane,text):student(c.doubao,learner,text),ms)
  }
}
export async function produce({id,key,live,stage,save,call,judge,now,parallel=false,reserveMs}){
  const base=historical(),classes={},events=[],bets=[],notes=[],letters={}
  const event=(type,data)=>events.push({id:events.length+1,type,...data})
  const log=(lane,round)=>e=>event('lesson',{lane,round,...e})
  const out={id,live,system:3,judge:judge.judge,classes,events,bets,notes,letters,openingCommitment:hash(key),practiceCount:0}
  const versions=()=>({Base:base,...Object.fromEntries(students.map(x=>[x,classes[x].file]))})

  async function special(lane,role,scene,request,{shared=false,source,context,round=1}={}){
    const c=classes[lane],file=source??c.file
    const prompt=[goals,classRules,'你是'+owner(lane,role)+'。仅根据本次材料发言；不调用工具，不公开源代码。',request,
      context??JSON.stringify(c.history.slice(-16)),
      ...(role==='teacher'?[]:['仅你能看的本班当前源码',file])].join('\n')
    for(let attempt=0;attempt<2;attempt++){
      const text=(await call(lane,role,prompt+(attempt?'\n请换成口头说法，保留约定格式。':''),role==='student'?270000:240000,{round,scene})).trim()
      if(!screen(text,[file])&&(!['identity','letter'].includes(scene)||text.split(/[｜|]/).length===3)){
        if(shared)event(scene,{lane,role,text})
        return text
      }
    }
    return '未作答'
  }
  stage('分班与取名')
  for(const lane of students){
    const c=classes[lane]={file:base,history:[],rounds:[]}
    const answer=await special(lane,'student','identity','给自己取个战机外号、描述涂装、给另外两个自己留一句话。用全角竖线隔开三项，不要额外标题。')
    const [name,paint,tag]=answer.split(/[｜|]/).map(x=>x.trim())
    c.identity={name:paint?name:titles[lane],paint:paint||'保留原装',tag:tag||''}
    c.history.push({role:'学生',task:'登场',text:answer})
    event('identity',{lane,...c.identity})
  }
  async function forecast(lane,round,scene,question,file){
    const group=lane==='Self'?['student']:['teacher','student']
    for(const role of group){
      const text=await special(lane,role,scene,question,{source:file,round})
      if(text==='跳过'||text==='未作答')continue
      bets.push({lane,round,role,scene,text})
      event('bet',{lane,round,role,scene,text})
    }
  }
  const results={},library={Astra:{},Opus:{},Self:{}}
  async function exam(name){
    const files=versions()
    stage(name)
    const rows=await judge.grade(name,key,files)
    const scores=board(rows)
    const record={stage:name,scores,count:rows.length,hashes:Object.fromEntries(Object.entries(files).map(([k,f])=>[k,hash(f)]))}
    if(name==='duel')scores.Opus=stats(rows,true)
    results[name]=record
    save(name+'.json',{...record,rows})
    return scores
  }
  for(let round=1;round<=4;round++){
    const classroom=async lane=>{
      const c=classes[lane],prefix=lane+'/r'+round+'-',solo=lane==='Self'||round===4
      const write=(key,data)=>save(prefix+key,data)
      const run=async(file,seed)=>{
        stage(titles[lane]+' · 第'+round+'阶段 · 试飞',true)
        const trial=await judge.practice(file,seed)
        out.practiceCount+=trial.rows.length
        return trial
      }
      write('start.pilot.js',c.file)
      const initial=await run(c.file,4826+round)
      write('start.json',initial)
      let trial,card
      const cards=[]
      const history=c.history
      const previous=library[lane]
      const study=judge.capture&&reserveMs===undefined?studyRoom({lane,round,previous,save,capture:judge.capture}):null
      const {report,selected}=await teach({name:lane,study,previous,round,base:c.file,initial,history,reserveMs,now:now?()=>now(lane):undefined,
        log:log(lane,round),run,save:write,
        call:(kind,prompt,ms,meta)=>call(lane,kind,prompt,ms,{...meta,scene:'teach',trial}),
        beforeFlight:async next=>{
          if(!solo){
            const suggestion=history.findLast(x=>x.role==='教练')
            card={lane,round,id:next.id,advice:suggestion?.text??'没有新建议',student:history.at(-1).text}
          }
          if([1,3].includes(round)&&next.id===1)
            await forecast(lane,round,'forecast',round===1?'试飞前押一件最可能变化的事，也可只答跳过。':'机库开门，你猜这份选择会带来什么？可只答跳过。',next.candidate)
        },
        afterFlight:m=>{
          trial=m.trial
          if(card)cards.push({...card,points:trial.stats.all.points,delta:trial.stats.all.points-initial.stats.all.points})
          for(const bet of bets.filter(b=>b.lane===lane&&b.round===round&&!b.outcome))bet.outcome=trial.stats.all
        }})
      c.file=selected
      c.rounds.push({...report,history:undefined})
      notes.push(...noteResult(cards,report.pick,report.drafts))
      event('pick',{lane,round,pick:report.pick,result:report.result})
      if(round===3)c.preFinal=hash(selected)
      save('timeline.json',events)
    }
    if(parallel){
      const jobs=await Promise.allSettled(students.map(classroom))
      const failure=jobs.find(x=>x.status==='rejected')
      if(failure)throw failure.reason
    }else for(const lane of students)await classroom(lane)
    if(round===2){
      const scoring=await exam('mid')
      const boardText=Object.entries(scoring).map(([id,row])=>titles[id]+' '+row.points+'分，'+row.win+'胜').join('，')
      event('mid',{text:boardText})
      const chat=[]
      for(const [lane,role] of roles){
        const text=await special(lane,role,'break','原装期中分已公开。说一句最意外的地方，或回应前面的人。只聊感受，不要给自习室补课。',{shared:true,round,context:[boardText,...chat].join('\n')})
        chat.push(owner(lane,role)+'：'+text)
      }
      for(const lane of students)classes[lane].history.push({role:'主持人',task:'课间',text:[boardText,...chat].join('\n')})
    }
    if(round===3){
      stage('老师封信')
      for(const lane of coaches){
        const c=classes[lane],r=c.rounds[2]
        const letter=await special(lane,'teacher','letter','老师离场，给自己写私信。第三堂保留第'+r.pick+'稿。写下最推荐哪一稿、猜学生保留还是另改、最怕栽在哪里。用全角竖线分隔三项。',{round})
        letters[lane]={letter,digest:hash(letter)}
        save('private/'+lane+'-letter.json',letters[lane])
        event('seal',{lane,digest:hash(letter)})
      }
    }
  }
  for(const lane of coaches){
    const c=classes[lane],envelope=letters[lane]
    need(hash(envelope.letter)===envelope.digest,'信封内容不一致')
    envelope.actual=hash(c.file)===c.preFinal?'原样保留':'独立改稿'
    event('open',{lane,...envelope})
  }
  save('timeline.json',events)
  await exam('duel')
  const main=await exam('exam')
  event('wall',{text:'七名考官已打完，先不揭晓总分'})
  for(const lane of students)await forecast(lane,4,'mastersBet','都已交卷。你猜这次面对两位原版师父能不能首胜？可只答跳过。')
  const master=await exam('masters')
  event('masters',{text:'三位豆包挑战原版师父'})
  out.awards={coach:leaders(main,coaches),best:leaders(main,students),duel:leaders(results.duel.scores,coaches),
    graduate:coaches.filter((k,i)=>master[k].opponents[['E','J'][i]].kills>0)}
  out.results=results
  if(reserveMs===undefined){
    out.study=students.flatMap(k=>classes[k].rounds.flatMap(r=>r.requests))
    out.targeted=out.study.filter(q=>q.kind==='加练').reduce((n,q)=>n+q.clips.length,0)
    out.system=4
  }
  out.versions=versions()
  event('revisit',{text:'四路重飞第1708局'})
  event('reveal',out.awards)
  for(const [lane,role] of roles){
    const context=JSON.stringify({wall:main[lane],challenge:master[lane],duel:results.duel.scores[lane],
      awards:out.awards,letter:letters[lane],bets:bets.filter(x=>x.lane===lane),last:classes[lane].history.slice(-4),
      earlier:events.filter(x=>x.type==='interview')})
    const text=await special(lane,role,'interview','赛后重聚。可以接前面人的话。最想收回哪句话，或者再给十分钟你还想做什么？根据真实成绩简短作答。',{round:4,context})
    event('interview',{lane,role,text})
  }
  for(const lane of students)delete classes[lane].file
  return out
}

export async function episode(argv,link=null){
  const cfg=options(argv),parent=join(root,'versions','lessons')
  if(link)need(!cfg.report&&link.invite.live===cfg.live,'教练端模式与课堂不一致')
  const linkId=link?.invite.session
  mkdirSync(parent,{recursive:true})
  const dir=inRoot(parent,cfg.id)
  const path=n=>inRoot(dir,n)
  const read=n=>JSON.parse(readFileSync(path(n),'utf8'))
  const save=(n,data)=>persist(path(n),typeof data==='string'?data:safeJson(data))
  const render=async()=>{const {renderEpisode}=await import('./episode-report.mjs');await renderEpisode(dir,read('episode.json'))}
  if(cfg.report){need(existsSync(dir)&&read('progress.json').status==='完成','未完成节目');return render()}
  let reuseDir
  if(cfg.reuse){
    reuseDir=inRoot(parent,cfg.reuse)
    const old=JSON.parse(readFileSync(inRoot(reuseDir,'progress.json'),'utf8'))
    need(old.status==='完成'&&old.meta?.episode===3&&old.meta.live===false,'只能复用已完成的本地排练')
  }
  if(!cfg.resume){need(!existsSync(dir),'请另选期号，或使用 --resume');mkdirSync(dir)}
  else need(existsSync(dir),'缺少期号')
  const lock=path('running.lock')
  if(link&&cfg.resume&&existsSync(lock)){
    // A restarted host may inherit a stale lock after a power cut.
    const owner=Number(readFileSync(lock,'utf8'))
    need(Number.isSafeInteger(owner)&&owner>0&&read('progress.json').meta.linkId===linkId,'双机课号或进程锁有误')
    let gone=false
    try{process.kill(owner,0)}catch(e){gone=e.code==='ESRCH'}
    need(gone,'原来的主持进程仍在运行')
    unlinkSync(lock)
  }
  writeFileSync(lock,String(process.pid),{flag:'wx'})
  try{
    let state
    if(cfg.resume){
      state=read('progress.json')
      need(state.meta?.episode===3&&state.meta.linkId===linkId&&state.meta.live===cfg.live&&state.status!=='完成','不能混用实课、单班和本地排练')
    }else{
      state={meta:{episode:3,studyVersion:1,linkId,id:cfg.id,live:cfg.live,reuse:cfg.reuse},started:new Date().toISOString()}
      save('private/key.json',{key:cfg.live?randomBytes(24).toString('hex'):hash('open-episode-offline-v3')})
    }
    let step=''
    function update(label,status='进行中'){
      state.step=label;state.status=status;state.updated=new Date().toISOString()
      save('progress.json',state);console.log(status,label)
    }
    try{
      update(cfg.live?'真实班':'纯本地脚本，全程不调用任何模型')
      if(reuseDir){
        // Rehearse a new edit of the show. No messages, keys or pilot files are copied.
        for(const file of readdirSync(inRoot(reuseDir,'batches'))){
          if(!/^[0-9a-f]{64}\.json$/.test(file))continue
          const raw=readFileSync(inRoot(reuseDir,'batches/'+file),'utf8'),batch=JSON.parse(raw)
          need(file===batch.key+'.json'&&batch.digest===hash(JSON.stringify(batch.rows)),'旧批次内容有误')
          save('batches/'+file,raw)
        }
      }
      const key=read('private/key.json').key
      const invoke=await channel(cfg,link)
      const turns={Astra:0,Opus:0,Self:0},elapsed={Astra:0,Opus:0,Self:0}
      let serial=0
      const deliver=async(lane,kind,input,ms,meta)=>{
        serial++
        const number=link?lane+'-'+(++turns[lane]):serial
        const file='private/answer-'+number+'.json',digest=hash(JSON.stringify([lane,kind,input]))
        link?.activity(lane,kind,meta,turns[lane])
        if(meta.selecting)update(titles[lane]+' · 第'+meta.round+'阶段 · 独立选稿')
        if(cfg.resume&&existsSync(path(file))){
          const a=read(file)
          need(digest===a.digest,'课程输入已改变，拒绝复用不同答复')
          elapsed[lane]+=a.ms??1
          if(a.timedOut)throw Error('模型响应超时')
          return a.answer
        }
        const begin=Date.now()
        try{
          const answer=await invoke(lane,kind,input,ms,meta,number)
          const duration=Math.max(1,Date.now()-begin)
          elapsed[lane]+=duration
          save(file,{digest,answer,ms:duration})
          return answer
        }catch(e){
          const duration=Math.max(1,Date.now()-begin)
          elapsed[lane]+=duration
          if(kind!=='teacher'&&e.message==='模型响应超时')save(file,{digest,timedOut:true,ms:duration})
          throw e
        }
      }
      // Classroom clocks only advance while their own model is running.
      // Serialize access to a shared Doubao account and the one judge pool.
      const queue=fn=>{
        let prev=Promise.resolve()
        return (...args)=>{
          const task=prev.then(()=>fn(...args))
          prev=task.catch(()=>{})
          return task
        }
      }
      const pupil=queue(deliver)
      const call=(lane,kind,...rest)=>(link&&kind!=='teacher'?pupil:deliver)(lane,kind,...rest)
      const data=await arena({dir,progress:(n,total)=>update(step+' '+n+'/'+total)},async judge=>{
        const panel=link?{...judge,practice:queue(judge.practice),capture:queue(judge.capture)}:judge
        const result=await produce({id:cfg.id,key,live:cfg.live,save,call,judge:panel,reserveMs:state.meta.studyVersion?undefined:(state.meta.reserveMs??0),parallel:!!link,now:lane=>elapsed[lane],stage:x=>{step=x;update(x);link?.stage(x)}})
        if(link)result.remote={lane:'Opus',messages:link.report.answers.length,parallel:true}
        if(state.meta.reuse)result.reuse=state.meta.reuse
        save('scores.json',result)
        const {finishTapes}=await import('./episode-films.mjs')
        result.films=await finishTapes({result,save,read,sourceFile:n=>readFileSync(path(n),'utf8'),judge,update})
        for(const t of result.study??[])for(const clip of t.clips)
          result.films.push({...clip,stage:'study',reason:titles[t.lane]+' 第'+t.round+'阶段 '+t.role+'点播 '+t.kind+' '+clip.label})
        delete result.versions
        return result
      })
      data.calls=serial
      save('episode.json',data)
      save('timeline.json',data.events)
      await render()
      update('全片已走完','完成')
      return data
    }catch(e){update(e.message,'中断');throw e}
  }finally{unlinkSync(lock)}
}
