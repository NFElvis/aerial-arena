// AA-Duel-01/02 launch organizer.mjs directly from disk. Keep that entry
// point and policy byte-stable for issued matches. V3 reuses their envelope
// checks and lock, then audits the request time separately from the draft.
import {existsSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {acquireHost,decodeEntry as decodeSigned} from './organizer.mjs'
import {mode,policy,limits,ids,opposite,sample,envelope,windowFor,commitment} from './timed-policy.mjs'
import {sha} from '../invite/draw.mjs'
import {phases} from '../invite/schedule.mjs'
import {privateFile,publicFile} from '../invite/io.mjs'
import {runStage,packetPath} from '../invite/round.mjs'
import {frozenBuild} from '../frozen.mjs'
import {checkPilot} from '../invite/practice.mjs'
import {watch} from '../invite/watch.mjs'
import {exact,readJSON,inRoot,need} from './files.mjs'
import {persist} from './persist.mjs'
import {wrap,pathFor,objectHash} from './seal.mjs'
import {scorecard,launchPage} from './scores.mjs'

const run=promisify(execFile)
const names={first:'首轮',final:'终版',compare:'改版对照'}
const same=(a,b)=>objectHash(a)===objectHash(b)
export function decodeEntry(state,bytes,id,phase){
  need(state.config?.mode===mode&&same(state.config.limits,limits),'交卷规则版本不符')
  const v=decodeSigned(state,bytes,id,phase)
  return auditWindow(v,phase,mode)
}
export function auditWindow(v,phase,edition,rules=limits){
  const {opensAt,deadline}=windowFor(phase,v.start,rules)
  need(v.mode===edition&&deadline===v.deadline,'交卷时段不符')
  if(v.reason==='pilot'){
    // A valid draft may have been submitted long before the window.
    need(Number.isSafeInteger(v.requestedAt)&&v.requestedAt>=opensAt&&v.requestedAt<=v.closed&&
      v.closed<deadline&&(v.receipt.carry||v.receipt.received<=v.requestedAt&&v.receipt.verified<=v.closed),
      '封卷申请不在允许时段，拒收该份交卷')
  }else need(v.requestedAt===null&&v.closed===deadline,'到点封卷记录不符')
  return v
}
export async function organize(op,dir,work,out=console.log,{jobs=4}={}){
  const statePath=privateFile(dir,'event.json')
  const load=()=>{
    const s=readJSON(statePath)
    need(s.format==='arena-duet-3'&&same(s.config,policy()),'这不是第三版双席赛，请使用原主办台。')
    return s
  }
  // Check the session before creating even a lock in the supplied folder.
  const session=load().session
  const host=join(work,'主办台')
  const proof=readJSON(join(host,'赛前承诺.txt'))
  need(proof.session===session&&proof.mode===mode&&same(proof.limits,limits),'赛号或交卷时段不匹配')
  const release=op==='view'||op==='status'?null:acquireHost(dir)
  try{
    const state=load()
    need(state.session===session&&state.kitHash===proof.kitHash&&same(state.commitments,proof.commitments),
      '主办台与登记材料不匹配')
    need((await frozenBuild()).fingerprint===state.judge.fingerprint&&
      state.judge.runtime==='Node '+process.version+' / '+process.platform+' / '+process.arch,
      '请使用原主办机、相同 Node.js 和冻结内核')
    for(const key of phases)need(commitment(state.config,key,state.keys[key])===state.commitments[key],'赛前承诺不一致')
    const log=(action,entry)=>{
      state.audit.push({action,...entry,time:Date.now()})
      persist(statePath,JSON.stringify(state,null,2)+'\n')
    }
    const folder=id=>'AA-Seat-'+id
    const saved=(id,p)=>privateFile(dir,'returns',sample(id,p))
    const local=(id,p)=>inRoot(work,folder(id)+'/Return/'+sample(id,p))
    const decode=(id,p,path)=>decodeEntry(state,exact(path,1e6),id,p)
    const readEntry=(id,p)=>{
      const name=sample(id,p),archive=saved(id,p),home=local(id,p),inbox=inRoot(host,'收件箱/'+name)
      const path=[archive,home,inbox].find(f=>existsSync(f))
      if(!path)return null
      const bytes=exact(path,1e6),entry=decodeEntry(state,bytes,id,p)
      if(path===home&&existsSync(inbox))need(same(entry,decode(id,p,inbox)),id+' 席的本机和异地交卷不一致')
      return {bytes,entry}
    }
    const copy=(id,p)=>{
      const entry=decode(id,p,saved(id,p))
      need(entry.receipt.hash===state.locked[p][id].hash,'交卷与锁定版本不一致')
      return entry.file
    }
    const meet={state,dir,log,copy,ready(p){
      need(p==='compare'?state.reports.final:state.locked[p],'缺少完整交卷')
      return ids
    }}
    const collect=async p=>{
      if(state.locked[p])return
      const accepted={},files={}
      for(const id of ids){
        const received=readEntry(id,p)
        need(received,'还没收到 '+sample(id,p)+'。仅保存合格稿不等于封卷。异地请把文件放入收件箱。')
        const {bytes,entry:e}=received,r=e.receipt
        const checked=await checkPilot(e.file)
        need(checked.valid&&checked.card.sha256===r.hash&&same(checked.card.kit,r.kit),id+' 席程序未通过复查')
        accepted[id]={hash:r.hash,version:r.version,carry:!!r.carry,spent:e.closed-e.start,used:e.used,
          reason:e.reason,requestedAt:e.requestedAt}
        files[id]=bytes
        out(id+' 席核验通过 · '+(e.reason==='deadline'?'到点自动封卷':'主动封卷')+' · 练习 '+e.used+' 局'+(r.carry?' · 沿用首版':''))
      }
      // No partial lock. Resume any already archived copies after an interruption.
      for(const id of ids){
        const path=saved(id,p)
        if(!existsSync(path))persist(path,files[id])
        else need(exact(path,1e6).equals(files[id]),'已有其他版本的交卷，停止覆盖')
      }
      state.locked[p]=accepted;state.stage=p;log('locked',{phase:p})
    }
    const mid=id=>join(host,'发中场',envelope(id))
    const deliver=()=>{
      const bytes=readFileSync(packetPath(dir,'first')),packetHash=state.reports.first.packetHash
      need(sha(bytes)===packetHash,'中场包不完整')
      for(const id of ids){
        const rival=opposite(id),ownHash=state.locked.first[id].hash
        const files={packet:bytes.toString('base64'),packetHash,rival,ownHash,source:copy(rival,'first')}
        const sealed=wrap(files,pathFor(session,id,'mid'),state.seats[id].access,state.signer.priv)
        persist(mid(id),sealed)
        if(existsSync(local(id,'first'))){
          need(decode(id,'first',local(id,'first')).receipt.hash===ownHash,'本地席位与首轮版本不符')
          persist(inRoot(work,folder(id)+'/Inbox/'+envelope(id)),sealed)
          out(id+' 席 · 中场已经自动送达。')
        }else out('请把「发中场」内的 '+envelope(id)+' 送回 '+id+' 席原目录的 Inbox。')
      }
      out('确认两席收到中场后，再给原会话发第二轮提示词。')
    }
    const verify=async p=>{
      const report=state.reports[p],path=publicFile(dir,p)
      need(report&&sha(readFileSync(packetPath(dir,p)))===report.packetHash,'复盘包无法核验')
      const audit=privateFile(dir,'verify.cjs')
      need(sha(readFileSync(audit))===state.verifierHash,'复核程序版本不符')
      const {stdout}=await run(process.execPath,[audit,state.commitments[p]],{cwd:path,windowsHide:true})
      need(stdout.includes('已复核'),'复核失败')
      const index=readJSON(join(path,'index.json'))
      need(index.session===session&&index.kitHash===state.kitHash&&index.rows.length===report.games,'赛果不属于本场')
      persist(join(host,names[p]+'成绩.html'),scorecard(index))
      log('verified',{phase:p,games:report.games})
      out(names[p]+'已逐局复核 '+report.games+' 局。请在主办台里打开成绩网页。')
      return index
    }
    const done=p=>state.audit.some(a=>a.action==='verified'&&a.phase===p)
    const stage=async p=>{
      if(p!=='first')need(done(p==='final'?'first':'final'),'请先完成上一阶段并复核')
      if(p!=='compare')await collect(p)
      if(!state.reports[p]){
        const bundle={verify:readFileSync(privateFile(dir,'verify.cjs')),notice:readFileSync(privateFile(dir,'NOTICE.txt'))}
        need(sha(bundle.verify)===state.verifierHash,'复核程序版本不符')
        await runStage(meet,p,bundle,{jobs,progress:j=>{
          if(j.done%12===0||j.done===j.total)out(names[p]+' '+j.done+' / '+j.total)
        }})
      }
      const index=await verify(p)
      if(p==='first')deliver()
      return index
    }
    if(op==='status'){
      for(const p of ['first','final'])for(const id of ids){
        const msg=state.locked[p]?'已锁定':p==='final'&&!done('first')?'尚未开始':
          readEntry(id,p)?'文件及封卷时段验证通过':'等待文件'
        out(sample(id,p)+'　'+msg)
      }
      return
    }
    if(op==='verify'){
      need(state.reports.first,'还没有已完成的比赛')
      for(const p of phases)if(state.reports[p])await verify(p)
      return
    }
    if(op==='view'){
      const app=await watch({dir,port:0})
      persist(join(host,'打开观众席.html'),launchPage(app.origin))
      out('保持本窗口，打开「打开观众席.html」或点成绩页的场号。备用地址 '+app.origin+'/')
      return app
    }
    if(op==='auto'){
      if(!done('first')||!state.locked.final&&ids.some(id=>!existsSync(mid(id))))return await stage('first')
      if(!done('final'))await stage('final')
      if(!done('compare'))await stage('compare')
      out('本场已完成。终版决定冠军，改版对照只供复盘。双击「看回放.cmd」进入观众席。')
      return
    }
    need(phases.includes(op),'未知的赛事阶段')
    return await stage(op)
  }finally{release?.()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [op,dir,work]=process.argv.slice(2)
  organize(op,resolve(dir),resolve(work)).catch(e=>{
    console.error('未完成。'+(e.code?'请检查交卷文件、目录与运行环境。':String(e.message??e).slice(0,250)))
    process.exitCode=1
  })
}
