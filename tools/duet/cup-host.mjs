import {existsSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {acquireHost,decodeEntry as decodeSigned} from './organizer.mjs'
import {auditWindow} from './timed-host.mjs'
import {adjustedLimits} from './service-window.mjs'
import {mode,policy,issuedLimits,kitVersion,sample,envelope,commitment,phases} from './cup-policy.mjs'
import {loadRunner} from './open/host.mjs'
import {privateFile} from '../invite/io.mjs'
import {frozenBuild} from '../frozen.mjs'
import {exact,readJSON,inRoot,need} from './files.mjs'
import {persist} from './persist.mjs'
import {objectHash} from './seal.mjs'
import {csv} from '../invite/summary.mjs'
import {launchPage} from './scores.mjs'
import {cupScores} from './cup-scores.mjs'
import {deliver} from './cup-delivery.mjs'
import {runCupStage,checkedIndex} from './cup-round.mjs'
import {watchCup} from './cup-view.mjs'
import {accepted,readSubmission,inheritedFile} from './qualification.mjs'
const names={first:'首轮',final:'终版',compare:'改版对照'}
const same=(a,b)=>objectHash(a)===objectHash(b)
export function decodeEntry(state,bytes,id,phase){
  need(state.config.mode===mode&&state.config.seats.includes(id),'席位或规则不符')
  if(phase==='final')need(state.mid?.[id]&&state.locked.first?.[id],'尚未发放该席中场')
  const personal={...state,reports:{first:{packetHash:state.mid?.[id]}}}
  let rules=issuedLimits(state.config.limits)
  const verified=decodeSigned(personal,bytes,id,phase,v=>{
    if(v.serviceGrant)rules=adjustedLimits(rules,v.serviceGrant,v,state.signer.pub)
    return rules
  })
  return auditWindow(verified,phase,state.config.mode,rules)
}
// Derived exclusively from accepted signed returns. Include neither
// identifiers of model accounts nor the submission hash or private files.
export function receiptTable({locked,config}){
  const rows=[]
  for(const phase of ['first','final'])if(locked[phase]){
    const limit=config.limits[phase]
    for(const id of config.seats){
      const r=locked[phase][id]
      const note=phase==='first'?'首版':r.carry?'自动沿用首版':
        r.hash===locked.first[id].hash?'交卷内容与首版相同':'提交了新版'
      rows.push([id,phase==='first'?'首轮':'第二轮',limit.minutes,limit.finishAfterMinutes,
        (r.spent/1000).toFixed(3),r.used,r.reason==='deadline'?'到点':'主动',note])
    }
  }
  return csv(['席位','轮次','时限（分）','最早封卷（分）','领取至封卷（秒）','有效练习局数','收卷方式','版本情况'],rows)
}
export async function organize(op,dir,work,out=console.log,{jobs}={}){
  const statePath=privateFile(dir,'event.json')
  const host=join(work,'主办台'),proof=readJSON(join(host,'赛前承诺.txt'))
  const load=()=>{
    const s=readJSON(statePath),limits=issuedLimits(s.config.limits)
    need(s.kitVersion===proof.kitVersion&&s.kitVersion===kitVersion&&
      s.format==='aa-cup-6'&&s.config.mode===mode&&same(s.config,{...policy(s.config.seats.length,s.config.mode),limits})&&proof.session===s.session&&
      proof.mode===s.config.mode&&proof.toolHash===s.judge.toolHash&&!!s.judge.toolHash&&
      same(proof.seats,s.config.seats)&&same(proof.limits,limits)&&proof.kitHash===s.kitHash&&
      same(proof.commitments,s.commitments),'请使用同一赛号的原主办台、席位与裁判')
    return s
  }
  load()
  const unlock=['status','view'].includes(op)?null:acquireHost(dir)
  try{
    const state=load(),ids=state.config.seats
    need((await frozenBuild()).fingerprint===state.judge.fingerprint&&state.judge.runtime==='Node '+process.version+' / '+process.platform+' / '+process.arch,'请使用原主办机和同版本 Node.js 及冻结内核')
    for(const p of phases)need(commitment(state.config,p,state.keys[p])===state.commitments[p],'赛前承诺不符')
    const log=(action,info)=>{
      state.audit.push({action,...info,time:Date.now()})
      persist(statePath,JSON.stringify(state,null,2)+'\n')
    }
    const saved=(id,p)=>privateFile(dir,'returns',sample(id,p))
    const local=(id,p)=>inRoot(work,'AA-Seat-'+id+'/Return/'+sample(id,p))
    function readEntry(id,p){
      return readSubmission(state,id,p,[saved(id,p),local(id,p),inRoot(host,'收件箱/'+sample(id,p))],decodeEntry)
    }
    const meet={state,dir,log,copy(id,p){
      if(p==='first'&&state.imported)return inheritedFile(state,dir,id)
      const e=decodeEntry(state,exact(saved(id,p),1e6),id,p)
      need(e.receipt.hash===state.locked[p][id].hash,'锁定版本不符')
      return e.file
    },ready(p){
      need(p==='compare'?state.reports.final:state.locked[p],'缺少交卷')
      return ids
    }}
    function scan(p){
      const pending=[],found={}
      for(const id of ids){
        const v=readEntry(id,p)
        if(!v)pending.push(id)
        else found[id]=v
      }
      out(names[p]+' · 已收到 '+(ids.length-pending.length)+' / '+ids.length+' 席'+(pending.length?'　缺 '+pending.join('、'):''))
      return {found,pending}
    }
    async function collect(p){
      if(state.locked[p]){
        if(p==='first'&&state.imported&&!state.reports.first){
          const check=loadRunner(dir,state.judge).checkPilot
          for(const id of ids){
            const test=await check(meet.copy(id,'first'))
            need(test.valid&&test.card.sha256===state.locked.first[id].hash,id+' 席未通过新裁判复核')
          }
        }
        return
      }
      const {found,pending}=scan(p)
      need(!pending.length,'请等缺席选手封卷。异地收件箱缺 '+pending.map(id=>sample(id,p)).join('、')+'。收齐后再双击一键办赛。')
      const receipts={}
      const check=loadRunner(dir,state.judge).checkPilot
      for(const id of ids){
        const e=found[id].entry,r=e.receipt,test=await check(e.file)
        need(test.valid&&test.card.sha256===r.hash&&same(test.card.kit,r.kit),id+' 席未通过程序复查')
        receipts[id]=accepted(e)
        out(id+' 席通过 · 练习 '+e.used+' 局'+(r.carry?' · 沿用首版':''))
      }
      for(const id of ids)if(!existsSync(saved(id,p)))persist(saved(id,p),found[id].bytes)
      state.locked[p]=receipts;state.stage=p;log('locked',{phase:p})
    }
    const stage=async(p,verify=false)=>{
      if(p!=='first')need(state.reports[p==='final'?'first':'final'],'请先完成上个阶段')
      if(p!=='compare')await collect(p)
      persist(join(host,'收卷核对.csv'),receiptTable(state))
      const start=Date.now()
      const index=!verify&&state.reports[p]?checkedIndex(dir,state,p):
        await runCupStage(meet,p,{jobs,verify,progress:({done,total})=>{
          if(done===1||done===12||done%96===0||done===total)out(names[p]+' '+done+' / '+total+'　已用 '+Math.round((Date.now()-start)/1000)+' 秒')
        }})
      persist(join(host,names[p]+'成绩.html'),cupScores(index))
      out(names[p]+'已逐局核验 '+index.rows.length+' 局')
      return index
    }
    const issue=()=>deliver(meet,work,local,out)
    if(op==='status'){
      for(const p of ['first','final'])if(state.locked[p])out(names[p]+'已锁定');else if(p==='first'||state.mid)scan(p)
      return
    }
    if(op==='view'){
      need(state.reports.final,'为保护中场资料，全部终版比赛完成后才开放主办人观众席')
      const app=await watchCup(dir,state)
      persist(join(host,'打开观众席.html'),launchPage(app.origin))
      out('保留窗口，双击「打开观众席.html」。本机地址 '+app.origin+'/')
      return app
    }
    if(op==='verify'){
      need(state.reports.first,'请先完成首轮')
      for(const p of phases)if(state.reports[p])await stage(p,true)
      return
    }
    if(op==='first'||op==='auto'&&(!state.mid||!state.locked.final&&ids.some(id=>!existsSync(join(host,'发中场',envelope(id)))))){
      const index=await stage('first');issue();return index
    }
    if(op==='auto'){
      await stage('final')
      out('综合冠军已确定，在主办台「终版成绩.html」查看两轮总榜。正在处理不计分的改版对照。')
      await stage('compare')
      out('本场已完成。双击「看回放.cmd」浏览全部场次。')
      return
    }
    need(phases.includes(op),'未知赛事阶段')
    return stage(op)
  }finally{unlock?.()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [op,dir,work]=process.argv.slice(2)
  organize(op,resolve(dir),resolve(work)).catch(e=>{
    console.error('未完成。'+String(e.message??e).slice(0,440))
    process.exitCode=1
  })
}
