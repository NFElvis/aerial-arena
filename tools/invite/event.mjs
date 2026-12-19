import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {frozenBuild} from '../frozen-351.mjs'
import {sha} from './draw.mjs'
import {commitment,nonce,phases,policy} from './schedule.mjs'
import {fileText,practicePlan} from './practice.mjs'
import {install,privateFile,put,read,save} from './io.mjs'
import {runAlone} from './lane.mjs'

export class Notice extends Error{}
function requireRule(flag,msg){if(!flag)throw new Notice(msg)}
function checked(fn){try{return fn()}catch(e){throw new Notice(e.message)}}
const active=stage=>stage==='first'||stage==='final'
const blank=()=>({began:null,deadline:null,closed:null,used:0,reserved:0,pending:null,receipt:null,history:[]})

export async function openEvent(dir,options){
  const build=await frozenBuild()
  const {name,count=4,mode='official',kitHash,revision,now,run}=options
  const judge={...build,runtime:'Node '+process.version+' / '+process.platform+' / '+process.arch}
  const path=privateFile(dir,'event.json')
  let state
  if(existsSync(path)){
    state=read(path)
    requireRule(state.format==='invite-1'&&state.name===name&&state.config.mode===mode&&state.config.seats.length===count,
      '同名赛事已存在，请核对模式和人数')
    requireRule(state.judge.fingerprint===judge.fingerprint&&state.judge.runtime===judge.runtime&&
      kitHash===state.kitHash&&revision===state.revision,'主办机、工具或选手包与封存版本不一致，请切回原版')
    for(const key of phases)requireRule(commitment(state.config,key,state.keys[key])===state.commitments[key],'赛程承诺不符')
  }else{
    const config=policy(count,mode),keys=Object.fromEntries(phases.map(k=>[k,nonce()]))
    state={format:'invite-1',name,config,judge,revision,kitHash,keys,session:nonce().slice(0,16),stage:'ready',
      commitments:Object.fromEntries(phases.map(k=>[k,commitment(config,k,keys[k])])),
      admin:nonce(),players:{},reports:{},audit:[],port:null}
    for(const id of config.seats)state.players[id]={token:nonce(),first:blank(),final:blank()}
    install(path,JSON.stringify(state,null,2)+'\n')
  }
  const event=new Meet(dir,state,now,run)
  await event.recover()
  return event
}

// A single host serializes all mutations. Pilot execution and tournament
// batches run in separate workers. Before the first await of any request,
// record its reservation or its immutable receipt-time copy.
export class Meet{
  constructor(dir,state,now=Date.now,run=runAlone){
    this.dir=dir;this.state=state;this.now=now;this.run=run;this.busy=new Set()
    this.job=null;this.issue=''
  }
  persist(){save(privateFile(this.dir,'event.json'),this.state)}
  log(action,detail={}){
    this.state.audit.push({time:this.now(),action,...detail})
    this.persist()
  }
  frozenPath(id,hash){
    requireRule(this.state.config.seats.includes(id)&&/^[a-f0-9]{64}$/.test(hash),'封存标识无效')
    return privateFile(this.dir,'entries',id,hash+'.pilot.js')
  }
  copy(id,phase){
    const p=this.state.players[id]?.[phase]
    requireRule(p?.closed!==null&&p?.receipt,'没有封存成功的交卷')
    return this.source(id,p.receipt.hash)
  }
  source(id,hash){
    const text=readFileSync(this.frozenPath(id,hash),'utf8')
    if(sha(text)!==hash)throw Error('交卷文件与回执不符，停止运行')
    return text
  }
  async recover(){
    for(const id of this.state.config.seats)for(const phase of ['first','final']){
      const p=this.state.players[id][phase]
      if(p.reserved){
        const count=p.reserved;p.reserved=0
        this.log('interrupted-practice-refund',{id,phase,count})
      }
      if(p.pending)await this.validate(id,phase)
      if(p.receipt)this.source(id,p.receipt.hash)
    }
    this.tick()
  }
  eligible(phase=this.state.stage){
    return this.state.config.seats.filter(id=>phase==='first'||!!this.state.players[id].first.receipt)
  }
  tick(){
    const phase=this.state.stage
    if(!active(phase))return
    for(const id of this.eligible()){
      const p=this.state.players[id][phase]
      if(p.closed===null&&p.deadline!==null&&this.now()>=p.deadline&&!p.pending)this.lock(id,phase,'deadline')
    }
  }
  lock(id,phase,reason){
    const p=this.state.players[id][phase]
    requireRule(!p.pending&&p.closed===null,'交卷仍在核验或已经封卷')
    if(!p.receipt&&phase==='final'&&this.state.players[id].first.receipt){
      p.receipt={...this.state.players[id].first.receipt,carry:true}
    }
    p.closed=reason==='deadline'?p.deadline:this.now();p.lock=reason
    this.log('sealed',{id,phase,reason,hash:p.receipt?.hash??null})
  }
  startPhase(){
    const stage=this.state.stage
    requireRule(stage==='ready'||stage==='intermission','当前阶段不能发包')
    const phase=stage==='ready'?'first':'final'
    if(phase==='final')requireRule(this.state.reports.first,'中场资料尚未核准')
    this.state.stage=phase;this.log('release',{phase})
  }
  status(id){
    this.tick()
    const {stage,config,session,kitHash,commitments}=this.state,p=this.state.players[id]
    requireRule(p,'席位无效')
    const phase=stage==='complete'||stage==='final'?'final':'first'
    const v=p[phase],limit=config.limits[phase],now=this.now()
    return {id,session,mode:config.mode,stage,phase,kitHash,commitments,now,
      connected:p.connected??null,runtime:p.runtime??null,hostRuntime:process.versions.node,
      qualified:phase==='first'||!!p.first.receipt,began:v.began,deadline:v.deadline,
      seconds:v.closed!==null?0:v.deadline===null?null:Math.max(0,Math.ceil((v.deadline-now)/1000)),
      closed:v.closed,reason:v.lock??null,checking:!!v.pending,busy:this.busy.has(id),
      receipt:v.receipt,remaining:limit.practice-v.used-v.reserved,used:v.used,reserved:v.reserved,
      limits:config.limits,opponents:phase==='final'?this.eligible('final').filter(k=>k!==id):[],
      firstPackage:this.state.reports.first?.packetHash??null}
  }
  begin(id){
    const s=this.status(id)
    requireRule(active(s.stage)&&s.qualified&&s.closed===null,'此席尚未开放或本阶段已封卷')
    const p=this.state.players[id][s.phase]
    if(p.began===null){
      p.began=this.now();p.deadline=p.began+s.limits[s.phase].minutes*60000
      this.log('begin',{id,phase:s.phase,deadline:p.deadline})
    }
    return this.status(id)
  }
  async validate(id,phase){
    const p=this.state.players[id][phase],pending=p.pending
    const file=this.source(id,pending.hash)
    const report=await this.run({kind:'check',file})
    if(report.valid){
      requireRule(report.card.sha256===pending.hash,'提交校验与裁判解析不一致')
      p.receipt={...pending,version:p.history.length+1,verified:this.now(),kit:report.card.kit}
      p.history.push(p.receipt)
    }
    p.pending=null
    this.log(report.valid?'accepted':'rejected',{id,phase,hash:pending.hash})
    this.tick()
    return report
  }
  async action(id,op,args={}){
    const s=this.status(id),phase=s.phase
    requireRule(active(s.stage)&&s.qualified&&s.began!==null&&s.closed===null,'请先领取当期材料，已封卷的席位不能继续修改或练习')
    const p=this.state.players[id][phase]
    requireRule(!this.busy.has(id)&&!p.pending,'该席已有任务进行中')
    if(op==='seal'){
      const last=p.receipt??(phase==='final'?this.state.players[id].first.receipt:null)
      requireRule(last&&last.hash===args.hash,'请确认最后一份有效交卷的完整指纹')
      this.lock(id,phase,'pilot');return {valid:true}
    }
    requireRule(['practice','check','submit'].includes(op),'无效的参赛操作')
    const file=checked(()=>fileText(args.file))
    const received=this.now()
    requireRule(received<p.deadline,'超过收卷截止时间')
    this.busy.add(id)
    try{
      if(op==='check')return await this.run({kind:'check',file})
      if(op==='submit'){
        const hash=sha(file)
        install(this.frozenPath(id,hash),file)
        p.pending={phase,received,hash}
        this.log('received',{id,phase,hash})
        try{return await this.validate(id,phase)}
        catch(e){
          // Actual infrastructure interruption, not a rejection. A restart
          // will recheck the byte-identical file accepted before cutoff.
          this.issue='待恢复的提交，请重启赛务台核验'
          throw e
        }
      }
      const list=checked(()=>practicePlan(args,this.state.config.practiceBatch))
      requireRule(list.length<=s.remaining,'本轮练习余额不足')
      let rival
      const vs=args.vs??'track'
      if(typeof vs==='string'&&vs.startsWith('v1-')){
        requireRule(phase==='final'&&s.opponents.includes(vs.slice(3)),'仅改版阶段可对练其他人的固定首版')
        rival=this.copy(vs.slice(3),'first')
      }
      p.reserved=list.length;this.persist()
      try{
        const result=await this.run({kind:'practice',args,rival,judge:this.state.judge})
        if(result.valid){
          if(result.rows.length!==list.length)throw Error('未完成整批练习')
          p.used+=p.reserved
        }
        return result
      }finally{p.reserved=0;this.persist()}
    }finally{this.busy.delete(id);this.tick()}
  }
  ready(phase){
    this.tick()
    requireRule(phases.includes(phase)&&this.state.stage===(phase==='compare'?'complete':phase),'比赛阶段不匹配')
    requireRule(!this.job&&!this.state.reports[phase]&&!this.busy.size,'任务未结束或已有赛果')
    const ids=this.eligible(phase)
    if(phase!=='compare'){
      for(const id of ids){
        const p=this.state.players[id][phase]
        requireRule(p.closed!==null&&!p.pending,'仍有选手未封卷')
      }
    }
    const activeIds=ids.filter(id=>this.state.players[id].first.receipt)
    requireRule(activeIds.length>=2,'有效首版不足两人，不能发榜')
    return activeIds
  }
  overview(){
    this.tick()
    const {name,stage,session,config,judge,kitHash,commitments,reports,audit}=this.state
    return {name,stage,session,config,judge,kitHash,commitments,reports,job:this.job,issue:this.issue,
      active:this.busy.size,players:config.seats.map(id=>this.status(id)),audit:audit.slice(-12)}
  }
}
