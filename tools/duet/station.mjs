import {join} from 'node:path'
import {existsSync} from 'node:fs'
import {sha} from '../invite/draw.mjs'
import {drills,target,practiceHint} from './roster.mjs'
import {practicePlan,fileText} from '../invite/practice.mjs'
import {sample,envelope,opposite,limits,mode,windowFor,finishState} from './timed-policy.mjs'
import {pathFor,wrap,unwrap} from './seal.mjs'
import {exact,inRoot,need,textFile} from './files.mjs'
import {readMid,installMid} from './cup-mid.mjs'
import {persist as atom} from './persist.mjs'

const fresh=()=>({start:null,deadline:null,used:0,pending:null,receipt:null,closed:null,reason:null})
export class Station{
  constructor({dir,config,run,now=Date.now}){
    this.dir=dir;this.config=config;this.run=run;this.now=now
    this.limits=config.limits??limits
    this.saving=join(dir,'Judge','station.dat')
    this.state=existsSync(this.saving)?this.read('private',exact(this.saving,4_000_000),false):
      {phase:'first',allowed:false,first:fresh(),final:fresh(),last:0}
    if(config.qualified){
      const {first}=this.read('qualified',exact(inRoot(dir,'Judge/qualified.dat'),1e6))
      need(first.closed&&first.receipt?.phase==='first'&&sha(first.file)===first.receipt.hash,'首轮交接文件不符')
      if(this.state.first.receipt)need(this.state.first.receipt.hash===first.receipt.hash,'本席首版不符')
      this.state.first={...fresh(),...first}
    }
    this.busy=false
  }
  route(tag){
    const {session,id}=this.config
    return pathFor(session,id,tag)
  }
  read(tag,packet,external=true,max=4_000_000){
    const {access,keys,organizer}=this.config
    return unwrap(packet,this.route(tag),access,external?organizer:keys.pub,max)
  }
  encode(tag,value){
    const {access,keys}=this.config
    return wrap(value,this.route(tag),access,keys.priv)
  }
  save(){
    this.state.last=Math.max(this.now(),this.state.last)
    atom(this.saving,this.encode('private',this.state))
  }
  get phase(){return this.state.phase}
  get current(){return this.state[this.phase]}
  get peers(){return this.config.roster?.filter(k=>k!==this.config.id)??[opposite(this.config.id)]}
  get mode(){return this.config.mode??mode}
  get time(){return Math.max(this.now(),this.state.last)}
  loadMid(){
    const path=inRoot(this.dir,'Inbox/'+envelope(this.config.id))
    need(existsSync(path),'中场文件还未放入本席 Inbox 文件夹')
    if(this.config.roster){
      const first=this.state.first
      need(first.closed&&first.receipt,'请先封存首版')
      const m=readMid(path,this.config,first.receipt.hash)
      need(!this.state.final.mid||this.state.final.mid===m.packetHash,'请恢复原中场包')
      this.middle=m
      return
    }
    const mid=this.read('mid',exact(path,64*1024*1024),true,64*1024*1024)
    const first=this.state.first,zip=Buffer.from(mid.packet,'base64')
    need(first.closed&&first.receipt&&mid.ownHash===first.receipt.hash,'中场材料来自另一份首版交卷')
    need(mid.rival===this.peers[0]&&mid.packetHash===sha(zip),'本次中场包不完整')
    this.middle={zip,packetHash:mid.packetHash,sources:{[mid.rival]:fileText(mid.source)}}
  }
  async resume(){
    if(this.phase==='final')this.loadMid()
    this.save()
    await this.settle()
  }
  enable(phase){
    this.tick()
    if(phase==='final'&&this.phase==='first'){
      need(this.current.closed&&this.current.receipt,'请先封存首版')
      this.loadMid();this.state.phase='final';this.state.allowed=false
    }
    need(phase===this.phase&&!this.current.closed,'当前阶段已经结束或不能退回')
    this.state.allowed=true;this.save()
  }
  // Only bytes actually read by the referee before the deadline can be
  // submitted. Never trust a file timestamp supplied by a participant.
  capture(){
    const p=this.current
    if(!this.state.allowed||p.start===null||p.closed||this.time>=p.deadline)return
    let file
    try{file=fileText(textFile(this.dir,'Work/entrant.pilot.js',131072))}catch{return}
    const hash=sha(file),received=this.time
    if(received>=p.deadline||hash===p.observed)return
    p.observed=hash
    const current=p.receipt?.hash??(this.phase==='final'?this.state.first.receipt?.hash:null)
    p.draft=hash===this.config.template||hash===current||hash===p.pending?.hash?null:{file,hash,received}
    p.rejected=null
    this.save()
  }
  async settle(){
    if(this.busy)return
    const p=this.current
    if(!p.pending&&p.draft&&(this.time>=p.deadline||this.time-p.draft.received>=1800)){
      p.pending={...p.draft,auto:true};p.draft=null;this.save()
    }
    if(p.pending){
      this.busy=true
      try{await this.validate()}finally{this.busy=false}
    }
    this.tick()
  }
  tick(){
    const r=this.current
    if(!r.closed&&r.deadline!==null&&this.time>=r.deadline&&!r.pending&&!r.draft)this.lock('deadline')
  }
  status(){
    this.tick()
    const {session,id,commitments,kitHash}=this.config,p=this.current,time=this.time
    return {id,session,mode:this.mode,stage:p.closed?'closed':this.state.allowed?this.phase:'ready',phase:this.phase,
      ...finishState(this.phase,p,time,this.limits),
      allowed:this.state.allowed&&!p.closed,now:time,deadline:p.deadline,began:p.start,closed:p.closed,reason:p.reason,
      seconds:p.closed?0:p.start===null?null:Math.max(0,Math.ceil((p.deadline-time)/1000)),
      used:p.used,remaining:null,limits:this.limits,receipt:p.receipt,firstHash:this.state.first.receipt?.hash,
      checking:!!(p.pending||p.draft),rejected:p.rejected??null,kitHash,hostRuntime:process.versions.node,commitments,
      firstPackage:this.middle?.packetHash??null,opponents:this.phase==='final'?this.peers:[]}
  }
  restoreFirst(){
    // Returning from halftime starts with the accepted first version, even
    // when the last local draft failed, or the delivery client was restarted.
    // Do this before the clock and before the automatic file reader runs.
    const name=inRoot(this.dir,'Work/entrant.pilot.js')
    const original=this.state.first.file
    if(existsSync(name)){
      const bytes=exact(name,16*1024*1024)
      const prior=sha(bytes)
      if(prior===sha(original))return
      const backup=inRoot(this.dir,'Work/history/unsubmitted-'+prior+'.pilot.js')
      if(!existsSync(backup))atom(backup,bytes)
      else need(sha(exact(backup,16*1024*1024))===prior,'本席未交草稿的备份文件已被更改')
    }
    atom(name,original)
  }
  begin(){
    const p=this.current
    this.tick()
    need(!p.closed&&this.state.allowed,'本阶段未开放或已经封卷，请先等主办人发令')
    if(this.phase==='final'&&this.config.roster){
      const {packetHash}=this.middle
      if(p.start===null){
        this.restoreFirst()
        p.start=this.time;p.deadline=windowFor(this.phase,p.start,this.limits).deadline;p.mid=packetHash;this.save()
      }
      const files=installMid(inRoot(this.dir,'Inbox/'+envelope(this.config.id)),this.dir,this.config,this.middle)
      const result={files,phase:this.phase,hash:packetHash,prior:this.state.first.file,status:this.status()}
      if(this.config.qualified){
        const kit=exact(join(this.dir,'Judge','materials.bin'),8000000)
        need(sha(kit)===this.config.materials,'开发材料与登记版本不符')
        result.development=kit.toString('base64')
      }
      return result
    }
    const zip=this.phase==='first'?exact(join(this.dir,'Judge','materials.bin'),8000000):this.middle.zip
    const hash=this.phase==='first'?this.config.materials:this.middle.packetHash
    need(sha(zip)===hash,'开发材料与登记的版本不符')
    if(p.start===null){
      if(this.phase==='final')this.restoreFirst()
      p.start=this.time;p.deadline=windowFor(this.phase,p.start,this.limits).deadline;this.save()
    }
    return {packet:zip.toString('base64'),hash,phase:this.phase,prior:this.phase==='final'?this.state.first.file:undefined}
  }
  sealPath(){return inRoot(this.dir,'Return/'+sample(this.config.id,this.phase))}
  lock(reason,requestedAt=null){
    const p=this.current,now=this.time
    need(!p.pending&&!p.draft&&!p.closed,'等待核验结束或已封卷')
    const {opensAt,deadline}=windowFor(this.phase,p.start,this.limits)
    need(deadline===p.deadline,'本轮截止时间不符')
    if(reason==='deadline')need(now>=deadline,'本轮尚未截止')
    else{
      need(reason==='pilot'&&Number.isSafeInteger(requestedAt)&&requestedAt>=opensAt&&
        requestedAt<=now&&requestedAt<deadline,'尚未进入封卷时段，请继续开发')
      if(now>=deadline)reason='deadline'
    }
    if(!p.receipt&&this.phase==='final'){
      const old=this.state.first
      p.receipt={...old.receipt,carry:true}
      p.file=old.file
    }
    p.requestedAt=reason==='pilot'?requestedAt:null
    p.closed=reason==='deadline'?deadline:now
    p.reason=reason
    try{this.save()}catch(e){p.closed=p.reason=p.requestedAt=null;throw e}
    this.export()
  }
  export(){
    // An imported receipt belongs to the original desk and is never re-signed here.
    if(this.config.qualified&&this.phase==='first')return
    const p=this.current
    if(!p.closed||!p.receipt)return
    const {id,session,kitHash,judge,commitments}=this.config
    const {start,deadline,closed,used,reason,receipt,file}=p
    const payload={session,id,phase:this.phase,mode:this.mode,start,deadline,closed,reason,requestedAt:p.requestedAt,used,kitHash,judge,commitments,receipt,file,
      firstHash:this.state.first.receipt.hash,mid:this.middle?.packetHash??null}
    if(p.serviceGrant)payload.serviceGrant=p.serviceGrant
    atom(this.sealPath(),this.encode(this.phase,payload))
  }
  async validate(){
    const p=this.current,{file,received,finish,auto}=p.pending
    const report=await this.run('check',{file})
    if(report.valid){
      const hash=sha(file)
      need(report.card.sha256===hash,'交卷与裁判指纹不符')
      p.file=file
      const repeat=p.receipt?.hash===hash
      p.receipt={phase:this.phase,received,hash,verified:this.time,version:(p.receipt?.version??0)+(repeat?0:1),kit:report.card.kit,auto:!!auto}
      p.rejected=null
    }else p.rejected=String(report.problem??'当前文件未通过检查').slice(0,300)
    p.pending=null
    // Judge the request at receipt, never at the end of a slow validation
    // or at journal recovery. An early attempt is only a checkpoint.
    if(finish&&report.valid&&received>=windowFor(this.phase,p.start,this.limits).opensAt){
      p.draft=null
      this.lock('pilot',received)
    }else{this.save();this.tick()}
    return report
  }
  async process({id,session,op,args={}}){
    need(id===this.config.id&&session===this.config.session,'请求来自其他席位或比赛')
    need(args&&typeof args==='object'&&!Array.isArray(args),'命令参数错误')
    const s=this.status()
    if(op==='env'||op==='status')return {status:s}
    if(op==='open'){
      need(['first','final'].includes(args.phase),'请选择首版或改版')
      this.enable(args.phase)
      return {status:this.status()}
    }
    if(op==='begin'){
      need(!args.phase||args.phase===this.phase,'本轮已经切换，请重试')
      return this.begin()
    }
    need(s.allowed&&s.began!==null&&s.closed===null,'本阶段尚未开始或已经封卷')
    need(!this.busy&&!this.current.pending,'正在核验，请稍后重试')
    const received=s.now
    need(received<this.current.deadline,'本阶段已截止，等待裁判锁定')
    if(op==='seal'){
      need(s.canFinish,'未封卷。距开放还有 '+s.finishInSeconds+' 秒，请继续开发。已有版本保留，开放后需重新申请。')
      const hash=s.receipt?.hash??(this.phase==='final'?s.firstHash:null)
      need(hash&&args.hash===hash,'请确认最后有效版本的完整指纹')
      this.current.draft=null;this.lock('pilot',received)
      return {status:this.status()}
    }
    need(['check','selftest','submit','finish','practice'].includes(op),'未知命令')
    const file=fileText(args.file),p=this.current
    let data
    this.busy=true
    try{
      if(op==='submit'||op==='finish'){
        const hash=sha(file)
        need(hash!==this.config.template,'请先把占位模板改成自己的程序')
        p.draft=null;p.observed=hash
        p.pending={file,received,hash,finish:op==='finish'&&s.canFinish};this.save()
        data=await this.validate()
        if(op==='finish'&&!s.canFinish&&data.valid&&!p.closed)data.earlyFinish=true
      }else if(op==='selftest'){
        // Like check, this has no write path to the submitted file, receipt
        // or practice counter. Never pass through rivals, draws or actions.
        data=await this.run(op,{file,trace:args.trace===true})
      }else if(op==='check'){
        data=await this.run(op,{file,inspect:true})
      }else{
        const games=practicePlan(args,24).length
        const vs=args.vs??target
        need(drills.includes(vs)||vs==='self'||/^v1-[A-P]$/.test(vs),practiceHint)
        let rival
        if(vs.startsWith('v1-')){
          need(this.phase==='final'&&this.peers.includes(vs.slice(3)),'仅在第二轮可挑战对手首版')
          rival=this.middle.sources[vs.slice(3)]
        }
        // Only documented controls cross the broker. Never accept a program
        // supplied as a substitute for a coach or a sealed opponent.
        const {map,seed,pairs,lane}=args
        const practice={map,seed,pairs,lane,vs,file,other:vs==='self'?fileText(args.other):undefined,
          trace:args.trace===true,tapes:args.tapes===true}
        data=await this.run('practice',{args:practice,rival,judge:this.config.judge})
        if(data.valid){
          need(data.rows.length===games,'练习未完成')
          p.used+=games;this.save()
        }
      }
    }finally{this.busy=false;this.tick()}
    return {data,status:this.status()}
  }
}
