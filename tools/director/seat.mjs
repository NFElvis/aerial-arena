import {existsSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {inRoot,need} from '../duet/files.mjs'
import {launch,root} from './process.mjs'
import {authorizedService,interruptionHistory,issueServiceGrant,waitForGateway} from './service.mjs'
import {decoder} from './events.mjs'
import {Recorder,readLog} from './record.mjs'
import {gatewayAccounting} from './fairness.mjs'
import {message} from './stories.mjs'
import {checkReturn,observe,verifySeat} from './meet.mjs'

export function listedSession(raw,sid){
  let data
  try{data=JSON.parse(raw)}catch{return false}
  const list=Array.isArray(data)?data:data?.sessions
  return !!sid&&Array.isArray(list)&&list.some(s=>(s.id??s.sessionID??s.session_id)===sid)
}
const waitBeat=300
const fresh=p=>existsSync(p)&&Date.now()-statSync(p).mtimeMs<3800
async function close(job){
  if(!job)return
  job.stop();await job.done
}

export class Seat {
  constructor(director,id,phase){
    this.host=director
    this.meet=director.meet
    this.plan=director.plan
    this.id=id
    this.phase=phase
    this.seat=this.meet.seat(id)
    this.work=inRoot(this.seat,'Work')
    this.home=join(this.meet.home,'seats',id)
    this.s=director.state.seats[id]
    this.player=this.plan.players[id]
    this.record=new Recorder(this.meet.home,id,phase,this.work,()=>{this.last=Date.now()})
    this.set({phase})
  }
  set(fields){
    Object.assign(this.s,fields)
    this.host.touch()
  }
  bind(sid){
    for(const [id,s] of Object.entries(this.host.state.seats))
      need(id===this.id||s.thread!==sid,'不同席位返回同一会话，已拦截')
    this.s.thread=sid
    this.host.persist()
  }
  async judgeStart(){
    const heartbeat=inRoot(this.seat,'Work/relay/live')
    if(fresh(heartbeat))await delay(3900)
    this.host.guard()
    need(!fresh(heartbeat),'该席已有裁判，请勿同时手动办赛')
    // The released controller needs the first round's signed extension even
    // when a one-off host outage did not opt this seat into gateway retries.
    const priorGrant=this.phase==='final'&&this.s.firstCompensationMs>0
    const grant=(this.serviceRecovery||priorGrant)&&issueServiceGrant(this)
    const spec={exe:process.execPath,cwd:this.seat,args:grant?
      [join(root,'tools/duet/controller.mjs'),'--service-grant',grant]:[inRoot(this.seat,'Judge/station.cjs')]}
    let ready=false
    this.judge=launch({...this.host.judgeSpec(spec),cpuRate:this.host.state.resources.judgeRate??this.host.state.resources.rate},line=>{
      if(line.includes('裁判已就绪'))ready=true
    })
    const at=Date.now()
    while(!ready){
      this.host.guard()
      need(!this.judge.closed&&Date.now()-at<80000,'裁判未能就绪，请检查已签名材料和本机权限')
      await delay(110)
    }
    this.record.attach()
  }
  read(){
    const state=observe(this.meet,this.id),p=state[this.phase]
    const now=Math.max(state.last??0,Date.now())
    need(this.phase!=='first'||state.phase==='first','裁判已在下一轮')
    if(p.start&&!this.round.began)this.record.add('start',{began:p.start,deadline:p.deadline})
    if(p.rejected&&!this.round.rejected)this.record.add('warning',{text:'当前稿未通过核验，已保留上一份合格稿'})
    if(p.closed&&!this.round.closed)this.record.add('locked',{reason:p.reason,used:p.used})
    const next={began:p.start,deadline:p.deadline,used:p.used,closed:p.closed,version:p.receipt?.version,
      rejected:!!p.rejected,carry:!!p.receipt?.carry,hash:p.receipt?.hash}
    if(JSON.stringify(next)!==JSON.stringify(this.round)){
      this.last=Date.now()
      this.s[this.phase]=this.round=next;this.host.touch()
    }
    this.record.scan(p)
    return {p,finished:p.closed||p.deadline&&now>=p.deadline}
  }
  async preflight(){
    if(this.player.tool!=='codex')return
    const spec=this.spec('preflight','')
    const args=['-c','windows.sandbox=mxc','sandbox','--include-managed-config','--permission-profile','air-seat',
      '-C',this.work,'--',inRoot(this.work,'node.exe'),'preflight.cjs']
    const proc=launch({...spec,args,input:''})
    const at=Date.now()
    try{
      while(!proc.closed){
        this.host.guard()
        need(Date.now()-at<45000,'Codex 文件隔离检查超时')
        await delay(180)
      }
      need((await proc.done).code===0,'Codex 文件隔离检查失败，禁止降级运行')
    }finally{await close(proc)}
  }
  spec(role,prompt){
    const s=this.player
    const spec=this.host.makeSpec({...s,exe:this.plan.executables[s.tool]},
      {id:this.id,seat:this.seat,home:this.home,session:this.s.thread,phase:this.phase,role,prompt})
    return {...spec,cpuRate:this.host.state.resources.toolRate??this.host.state.resources.rate}
  }
  async confirmSession(spec){
    if(!this.s.thread||this.player.tool!=='opencode'||this.host.testHarness)return
    // OpenCode run --session can manufacture a missing id. Check this
    // project's own index first. Do not export history or keep session titles.
    let data=''
    const lookup=launch({...spec,input:'',args:['session','list','--standalone','--max-count','300','--format','json']},
      line=>{if(data.length<2_000_000)data+=line+'\n'})
    const start=Date.now()
    try{
      while(!lookup.closed){
        this.host.guard()
        need(Date.now()-start<30000,'OpenCode 会话索引检查超时')
        await delay(120)
      }
      need((await lookup.done).code===0&&listedSession(data,this.s.thread),'未在本席找到 OpenCode 原会话，停止续接')
    }finally{await close(lookup)}
  }
  async runAgent(role,brief){
    const interview=this.phase==='interview'
    this.host.guard()
    const prompt=message(this.phase,role,this.meet.seats.length,brief,this.meet.meta.kitVersion??'06',!!this.meet.meta.imported)
    const spec=this.spec(role,prompt)
    await this.confirmSession(spec)
    if(!interview&&this.read().finished)return {error:'截止'}
    const feed=decoder(this.player.tool,(type,o)=>{
      if(interview&&type.startsWith('tool'))throw Error('采访出现工具调用，已中止')
      if(o.op==='核查工具范围')throw Error('请求超出比赛工具范围')
      if(!interview||type!=='message')this.record.add(type,o)
    },sid=>this.bind(sid),this.s.thread,this.player.model,{interview})
    const at=this.last=Date.now()
    const task=this.phase+'Calls'
    this.s[task]=(this.s[task]??0)+1
    this.set({status:interview?'采访中':role==='open'?'领取材料':role==='recall'?'已叫回':'恢复会话'})
    this.record.add('call',{role,attempt:this.s[task]})
    this.host.persist()
    this.host.guard()
    const job=launch(spec,feed.line,feed.diagnostic)
    let reason
    try{
      while(!job.closed){
        this.host.guard()
        const now=Date.now()
        if(interview){
          if(now-at>120000){reason='采访超时';break}
        }else{
          need(!this.judge.closed,'本席裁判中断')
          const {p,finished}=this.read()
          if(finished){reason='截止';break}
          if(!p.start&&now-at>180000){reason='三分钟未领取材料';break}
          if(p.start&&now-this.last>this.plan.idleMinutes*60000){reason='长时间没有可见进展';break}
          if(p.start&&this.s.status!=='开发中')this.set({status:'开发中'})
          if(p.deadline&&p.deadline-now<waitBeat){
            await delay(Math.max(0,p.deadline-now))
            reason='截止';break
          }
        }
        await delay(waitBeat)
      }
    }finally{await close(job)}
    const {code,issue}=await job.done
    if(issue)throw issue
    const report=feed.report()
    const broken=this.player.tool==='codebuddy'&&!report.final
    const error=report.issue||reason||(code!==0||broken?'运行器意外退出':!report.frames?'无法识别运行器事件':'')
    if(!interview&&error&&error!=='截止'){
      const kind=['限流','连接中断','长时间没有可见进展','运行器意外退出','登录失效','网关拒绝请求','工作目录隔离准备失败','三分钟未领取材料'].includes(error)?error:'工具异常'
      const incidents=this.s.incidents??=[]
      incidents.push({phase:this.phase,kind,at:Date.now()})
      this.host.touch()
    }
    this.record.add('exit',{result:error||'已返回',ms:Date.now()-at})
    return {...report,error}
  }
  callBudget(){
    const phase=this.phase
    const rows=readLog(this.record.log)
    const count=gatewayAccounting(rows,phase,this.s[phase+'Calls']??0)
    if(this.serviceRecovery){
      const {reconnects}=interruptionHistory(rows,phase,this.s[phase]?.began,Date.now())
      this.s[phase+'ServiceRecoveries']=reconnects
      count.charged-=reconnects.filter(a=>!count.refused.includes(a)).length
    }
    this.s[phase+'GatewayMisses']=count.refused
    this.host.touch()
    return count
  }
  async run(){
    const {id,phase,meet}=this
    verifySeat(meet,id)
    this.serviceRecovery=authorizedService(this)
    this.round=this.s[phase]??{}
    this.set({status:'启动裁判',problem:''})
    try{
      await this.judgeStart()
      let current=this.read()
      if(!current.finished){
        const qualified=phase==='final'&&meet.meta.imported&&meet.meta.locked.first?.[id]?.hash===observe(meet,id).first.receipt?.hash
        need(this.s.thread||(!current.p.start&&(phase==='first'||qualified)),
          '找不到原会话，拒绝创建替代会话')
        if(!this.host.testHarness)await this.preflight()
      }
      const calls=phase+'Calls'
      let emptyFailures=0
      while(!current.finished){
        this.host.guard()
        const used=this.s[calls]??0
        need(this.callBudget().charged<=this.plan.recalls,'叫回次数已用完，请检查该席')
        const role=!used||!this.s.thread?'open':current.p.start?'recall':'restart'
        const result=await this.runAgent(role)
        // A valid byte-level receipt takes precedence over a CLI exit code.
        current=this.read()
        if(current.finished)break
        if(this.serviceRecovery&&result.error==='网关拒绝请求'&&this.s.thread){
          this.callBudget()
          this.record.detach()
          await close(this.judge)
          const retryAfter=Math.min(180000,30000*2**Math.min(emptyFailures++,3))
          await waitForGateway(this,retryAfter)
          this.host.guard()
          await this.judgeStart()
          this.set({problem:''})
          current=this.read()
          continue
        }
        const empty=result.error==='网关拒绝请求'&&this.callBudget().refused.includes(this.s[calls])
        emptyFailures=empty?emptyFailures+1:0
        need(emptyFailures<3,'网关连续拒绝无输出请求，保留原会话等待连接恢复')
        need(empty||!result.error||['连接中断','限流','长时间没有可见进展','运行器意外退出'].includes(result.error),result.error)
        need(this.s.thread,'没有收到可续接的会话编号')
        const wait=empty?60000*emptyFailures:result.error==='限流'?30000:result.error?6000:1600
        this.set({status:empty?'等待网关恢复':'等待叫回'})
        const until=Date.now()+wait
        while(!current.finished&&Date.now()<until){
          this.host.guard();await delay(waitBeat);current=this.read()
        }
      }
      this.set({status:'核验交卷'})
      const end=Date.now()+125000
      for(;;){
        this.host.guard()
        const {p}=this.read()
        if(p.closed){
          need(p.receipt,'到点没有合格首版')
          const result=checkReturn(meet,id,phase)
          if(result){
            need(result.receipt.hash===p.receipt.hash,'交卷与裁判保存稿不一致')
            this.record.scan(p,true)
            this.set({status:'已封卷'})
            return
          }
        }
        need(Date.now()<end&&!this.judge.closed,'裁判没有完成交卷核验')
        await delay(waitBeat)
      }
    }finally{
      this.record.detach()
      await close(this.judge)
    }
  }
  async interview(brief){
    // Read the sealed results only. No referee, no clock, no re-entry.
    if(this.s.interviewCalls||this.s.interviewed)return
    if(!this.s.thread){this.set({status:'采访缺席',interviewed:true});return}
    verifySeat(this.meet,this.id)
    const r=await this.runAgent('interview',brief)
    need(!r.error&&r.answer&&r.final,r.error||'没有可用的采访答复')
    this.record.add('interview',{text:r.answer})
    this.set({status:'已采访',interviewed:true})
  }
}
