import {existsSync,unlinkSync} from 'node:fs'
import {join,relative} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {objectHash} from '../duet/seal.mjs'
import {need,inRoot} from '../duet/files.mjs'
import {organize} from '../duet/cup-host.mjs'
import {envelope} from '../duet/cup-policy.mjs'
import {persist} from '../duet/persist.mjs'
import {root,guard} from './process.mjs'
import {compose} from './adapters.mjs'
import {checkReturn,verifySeat,validatePlan,eventAt,save,load,exclusive,observe,identity,verifyCodeBuddyLinks} from './meet.mjs'
import {clean} from './events.mjs'
import {Seat} from './seat.mjs'
import {highlights,message,saveReview} from './stories.mjs'
import {writeBoard} from './dashboard.mjs'
import {queuesFor,resources,resourceText,fairnessReport} from './fairness.mjs'

const progress=home=>join(home,'progress.json')
const flag=home=>join(home,'stop.request')
export function initial(meet,plan){
  return {format:1,event:meet.meta.name,binding:objectHash(plan),status:'待命',stage:'报名',
    seats:Object.fromEntries(meet.seats.map(id=>[id,{status:'等待发令'}])),log:[]}
}
export function readProgress(meet,plan){
  const p=progress(meet.home)
  if(!existsSync(p))return initial(meet,plan)
  const state=load(p)
  need(state.format===1&&state.binding===objectHash(plan),'报名表改动过，不能用新名单接管原有比赛')
  return state
}
export function stopRequest(home){
  need(existsSync(join(home,'director.lock')),'没有正在运行的调度器')
  persist(flag(home),'stop')
}
export function running(home){
  const p=join(home,'director.lock')
  if(!existsSync(p))return false
  const {pid}=load(p)
  if(!Number.isInteger(pid)||pid<=0)return false
  try{process.kill(pid,0);return true}catch(e){return e.code!=='ESRCH'}
}
const label={first:'首轮',final:'第二轮',interview:'赛后采访'}
const publicError=e=>clean(e.code?'本机文件或权限异常 '+e.code:e.message,180)||'调度异常'

export class Director{
  constructor(meet,plan,{fixture,print=console.log,versions={}}={}){
    if(fixture)need([meet.work,meet.dir,meet.home].every(p=>
      /^director-[a-zA-Z0-9]+[\\/][a-z]+$/.test(relative(join(root,'.cache','duet'),p))),'仅允许独立演练目录')
    this.meet=meet
    this.plan=plan
    this.print=print
    this.testHarness=!!fixture
    this.versions=versions
    this.judgeSpec=fixture?.judge??(p=>p)
    this.makeSpec=fixture?.agent??compose
    this.stopping=false
  }
  touch(){this.dirty=true}
  persist(){
    this.state.updated=Date.now()
    save(progress(this.meet.home),this.state)
    this.dirty=false
  }
  view(){
    if(this.dirty)this.persist()
    writeBoard(this.meet,this.plan,this.state,this.testHarness)
  }
  tell(text){
    this.state.log.push({at:Date.now(),text:clean(text,240)})
    this.state.log=this.state.log.slice(-160)
    this.print(text);this.touch()
  }
  stop(){this.stopping=true}
  guard(){
    if(this.failed)throw this.failed
    need(!this.stopping&&!existsSync(flag(this.meet.home)),'主办人停机，已开始的裁判计时不会暂停')
  }
  stage(stage){
    this.guard()
    this.state.stage=stage;this.tell(stage);this.view()
  }
  async followRecovery(id,phase){
    if(phase!=='first'||!this.plan.lanes)return false
    const dir=inRoot(this.meet.home,'resume-'+id)
    if(!existsSync(dir)||!running(dir))return false
    const memo=inRoot(dir,'checkpoint.json'),slot=this.state.seats[id]
    const thread=slot.thread,owner=load(inRoot(dir,'director.lock')).pid
    const sync=()=>{
      const entry=load(memo),r=entry.seat
      need(entry.binding===this.state.binding&&thread&&r.thread===thread&&r.phase===phase&&
        r.firstCalls>=(slot.firstCalls??0),'接续会话或报名表不一致')
      if(!identity(r,slot)){Object.assign(slot,r);this.touch()}
    }
    sync()
    this.tell(id+' 席 · 原会话仍在运行，只同步进度，核验封卷后再交接本队列')
    while(running(dir)){
      this.guard()
      sync()
      let lock
      try{lock=load(inRoot(dir,'director.lock'))}catch(e){if(e.code!=='ENOENT')throw e}
      if(lock)need(lock.pid===owner,'接续进程已变化')
      await delay(1250)
    }
    sync()
    const result=checkReturn(this.meet,id,phase)
    const official=observe(this.meet,id)[phase]
    need(result&&official.closed&&result.receipt.hash===official.receipt?.hash&&
      official.start===result.start&&official.deadline===result.deadline&&official.used===result.used&&
      slot[phase]?.hash===result.receipt.hash&&slot.thread===thread,'原会话结束，尚未核对到有效交卷')
    this.received(id,phase,result)
    this.persist()
    return true
  }
  async pool(phase,pending){
    let failed
    const worker=async queue=>{
      while(queue.length&&(!failed||this.plan.lanes)){
        this.guard()
        const id=queue.shift()
        const s=this.state.seats[id]
        try{
          this.tell(id+' 席 · '+label[phase])
          if(await this.followRecovery(id,phase)){
            this.tell(id+' 席 · 已接收原裁判封卷')
            continue
          }
          const seat=new Seat(this,id,phase)
          if(phase==='interview')await seat.interview(this.state.results[id])
          else await seat.run()
          this.tell(id+' 席 · '+s.status)
        }catch(e){
          if(phase!=='interview')(s.incidents??=[]).push({phase,kind:'调度中断，核对主办日志',at:Date.now()})
          s.problem=publicError(e)
          s.status=phase==='interview'?'未获采访':'待处理'
          this.tell(id+' 席 · '+s.status+' · '+s.problem)
          // Only the failed lane must wait. The other accounts keep handing
          // off seats. A shared queue has no known account boundaries.
          if(phase!=='interview'){
            failed??=Error(id+' 席 · '+s.problem)
            return
          }
        }
      }
    }
    const all=await Promise.allSettled(queuesFor(this.plan,pending).map(worker))
    this.guard()
    if(failed)throw failed
    const rejected=all.find(x=>x.status==='rejected')
    if(rejected)throw rejected.reason
  }
  async collect(phase){
    const {meet,plan,state}=this
    this.stage(label[phase]+'开发')
    const pending=[],remote=[]
    for(const id of meet.seats){
      const s=state.seats[id]
      const external=plan.players[id].tool==='file'
      const r=checkReturn(meet,id,phase,external)
      s.phase=phase
      if(!r){
        if(external){s.status='等待异地交卷';remote.push(id)}
        else{verifySeat(meet,id);s.status='排队中';pending.push(id)}
      }else this.received(id,phase,r)
    }
    // A crashed host should prioritize seats whose clocks are already running.
    pending.sort((a,b)=>Number(!!state.seats[b][phase]?.began)-Number(!!state.seats[a][phase]?.began))
    this.touch()
    await this.pool(phase,pending)
    if(remote.length)this.stage('等待异地'+label[phase]+'交卷')
    while(remote.length){
      this.guard()
      for(const id of [...remote]){
        const r=checkReturn(meet,id,phase,true)
        if(!r)continue
        this.received(id,phase,r);remote.splice(remote.indexOf(id),1)
        this.tell(id+' 席 · 已核对异地交卷')
      }
      if(remote.length)await delay(1500)
    }
  }
  received(id,phase,r){
    const s=this.state.seats[id]
    s[phase]={began:r.start,deadline:r.deadline,used:r.used,closed:r.closed,
      hash:r.receipt.hash,carry:!!r.receipt.carry,version:r.receipt.version}
    s.status='已封卷';s.problem='';this.touch()
  }
  async championship(){
    const {meet,plan,state}=this
    let current=eventAt(meet.dir)
    const host=async op=>{
      this.guard()
      await organize(op,meet.dir,meet.work,line=>{
        this.guard()
        this.tell(line)
      })
      current=eventAt(meet.dir)
      state.results=highlights(meet)
      state.counts=Object.fromEntries(Object.entries(current.reports).map(([k,r])=>[k,r.games]))
      for(const phase of ['first','final'])for(const [id,r] of Object.entries(current.locked[phase]??{})){
        state.seats[id][phase]??={used:r.used,version:r.version,hash:r.hash,closed:true,carry:!!r.carry}
      }
      this.touch()
    }
    if(!current.locked.first)await this.collect('first')
    if(!current.mid||!current.locked.final&&meet.seats.some(id=>!existsSync(inRoot(meet.work,'主办台/发中场/'+envelope(id))))){
      this.stage('首轮互打与中场分发')
      await host('first')
      need(current.mid,'中场未发放')
      const file=meet.seats.filter(id=>plan.players[id].tool==='file')
      if(file.length)this.tell('异地席 '+file.join('、')+' · 请分别转交主办台「发中场」中的本席文件')
    }else if(!state.results){state.results=highlights(meet);this.touch()}
    if(!current.locked.final)await this.collect('final')
    if(!current.reports.compare){
      this.stage('决赛与改版对照')
      await host('auto')
      need(current.reports.final&&current.reports.compare,'决赛或改版对照尚未结束')
    }
    this.guard()
    state.results=highlights(meet)
    state.counts=Object.fromEntries(Object.entries(current.reports).map(([k,r])=>[k,r.games]))
    save(join(meet.home,'review.json'),{event:meet.meta.name,counts:state.counts,seats:state.results})
    if(plan.interviews){
      this.stage('赛后采访')
      const local=[]
      for(const id of meet.seats){
        const s=state.seats[id]
        if(plan.players[id].tool==='file'){
          persist(join(meet.home,'interviews',id+'.txt'),message('interview','interview',meet.seats.length,state.results[id]))
          s.status='可转交采访题'
        }else if(!s.interviewCalls&&!s.interviewed)local.push(id)
        else if(!s.interviewed)s.status='未获采访'
      }
      await this.pool('interview',local)
    }
    this.guard()
    persist(join(meet.home,'公平性核对.md'),fairnessReport(plan,state))
    saveReview(meet,plan,state,this.testHarness)
    state.stage='终场复盘';state.status='已完成'
    this.tell('已核验决赛及改版对照，主办台可看回放。')
  }
  async run(){
    const {meet,plan}=this
    validatePlan(meet,plan)
    verifyCodeBuddyLinks(meet,plan,this.versions)
    const unlock=exclusive(meet.home)
    let timer
    const signal=()=>this.stop()
    try{
      this.state=readProgress(meet,plan)
      if(this.state.status==='已完成'){this.view();return this.state}
      const budget=resources(plan)
      need(!this.state.resources||objectHash(budget)===objectHash(this.state.resources),'处理器或并行预算变化，拒绝接续原赛')
      const tools=objectHash(this.versions)
      need(!this.state.tools||tools===this.state.tools,'自动席工具版本已变，拒绝在另一运行环境续赛')
      this.state.tools=tools
      this.state.resources=budget
      this.tell(resourceText(budget))
      this.persist()
      if(existsSync(flag(meet.home)))unlinkSync(flag(meet.home))
      process.on('SIGINT',signal);process.on('SIGTERM',signal)
      guard()
      this.state.status='运行中'
      this.touch()
      timer=setInterval(()=>{
        try{this.view()}catch(e){this.failed=e}
      },3000)
      await this.championship()
      return this.state
    }catch(e){
      if(this.state){
        this.state.status='已停止'
        this.tell(publicError(e))
        for(const s of Object.values(this.state.seats))if(['开发中','领取材料','已叫回','采访中','核验交卷','恢复会话','等待叫回','启动裁判'].includes(s.status))s.status='已停止'
      }
      throw e
    }finally{
      clearInterval(timer)
      process.off('SIGINT',signal);process.off('SIGTERM',signal)
      try{if(this.state)this.view()}finally{unlock()}
    }
  }
}
