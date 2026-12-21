import {existsSync,readFileSync,writeFileSync,unlinkSync,statSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sha} from '../invite/draw.mjs'
import {commitment,phases} from '../invite/schedule.mjs'
import {exact,readJSON,inRoot,need} from './files.mjs'
import {persist as put} from './persist.mjs'
import {privateFile,publicFile} from '../invite/io.mjs'
import {sample,envelope,limits,policy,opposite,ids,mode} from './policy.mjs'
import {wrap,unwrap,pathFor,objectHash} from './seal.mjs'
import {runStage,packetPath} from '../invite/round.mjs'
import {frozenBuild} from '../frozen.mjs'
import {checkPilot} from '../invite/practice.mjs'
import {watch} from '../invite/watch.mjs'
import {scorecard,launchPage} from './scores.mjs'
const run=promisify(execFile)
// The original invitation host fingerprints all of tools/invite. Keep that
// signed version untouched. Every replaceable file of this event, including
// the organiser's private index, uses the same retry path as its seats.
const save=(path,data)=>put(path,JSON.stringify(data,null,2)+'\n')
function install(path,bytes){
  if(!existsSync(path))put(path,bytes)
  else need(exact(path,1e6).equals(bytes),'已存在内容不同的封存文件，停止覆盖')
}
const title={first:'首轮',final:'终版',compare:'改版对照'}
export function decodeEntry(state,bytes,id,phase,checkedLimits){
  const {pub,access}=state.seats[id]
  const v=unwrap(bytes,pathFor(state.session,id,phase),access,pub,1_000_000)
  need(v.id===id&&v.phase===phase&&v.session===state.session&&v.kitHash===state.kitHash&&
    objectHash(v.judge)===objectHash(state.judge)&&objectHash(v.commitments)===objectHash(state.commitments),
    '选手提交与本场的赛制、版本或身份不符')
  const {start,closed,deadline,reason,receipt,file,used}=v
  need(!v.serviceGrant||checkedLimits,'此赛制不接受补时证明')
  const cap=(checkedLimits?checkedLimits(v):(state.config?.limits??limits))[phase]
  need([start,closed,deadline,used,receipt.received,receipt.verified,receipt.version].every(Number.isSafeInteger)&&
    start>0&&deadline===start+cap.minutes*60000&&closed>=start&&closed<=deadline&&
    ['pilot','deadline'].includes(reason)&&(reason!=='deadline'||closed===deadline)&&
    used>=0&&used%2===0&&(cap.practice===null||used<=cap.practice)&&receipt.version>0,'时限、练习数或封存记录不合格')
  need(typeof file==='string'&&file.length<=32768&&sha(file)===receipt.hash,'交卷文件校验失败')
  if(phase==='first'){
    need(!receipt.carry&&v.firstHash===receipt.hash&&v.mid===null,'首版记录不符')
  }else{
    need(v.firstHash===state.locked.first[id].hash&&v.mid===state.reports.first.packetHash,'中场材料或首版指纹不同')
    if(receipt.carry)need(receipt.hash===v.firstHash&&receipt.phase==='first','只允许沿用本席首版')
  }
  if(!receipt.carry)need(receipt.phase===phase&&receipt.received>=start&&receipt.received<deadline&&
    receipt.verified>=receipt.received&&receipt.received<=closed,'收卷时间记录不符')
  return v
}
const dossier=(dir,id,phase)=>privateFile(dir,'returns',sample(id,phase))
// A second double click must not run a competing copy of the same round.
// Only the organiser touches this path. A crashed run can resume its logs.
export function acquireHost(dir){
  const file=privateFile(dir,'host.lock')
  const busy=()=>{throw Error('主办台正在执行比赛或复核，请等原窗口完成。若刚关掉窗口，请等几秒重试。')}
  const owner=String(process.pid)
  const claim=()=>writeFileSync(file,owner,{flag:'wx',mode:0o600})
  try{claim()}catch(e){
    if(e.code!=='EEXIST')throw e
    const prior=readFileSync(file,'utf8')
    if(!/^\d+$/.test(prior)){
      if(Date.now()-statSync(file).mtimeMs<8000)busy()
    }else{
      let alive=true
      try{process.kill(Number(prior),0)}catch(error){
        if(error.code==='ESRCH')alive=false
      }
      if(alive)busy()
    }
    if(readFileSync(file,'utf8')!==prior)busy()
    unlinkSync(file)
    try{claim()}catch{busy()}
  }
  return ()=>{if(readFileSync(file,'utf8')===owner)unlinkSync(file)}
}
export async function organize(op,dir,work,out=console.log){
  const unlock=op==='verify'||op==='auto'||phases.includes(op)?acquireHost(dir):null
  try{return await runHost(op,dir,work,out)}finally{unlock?.()}
}
async function runHost(op,dir,work,out){
  const stateFile=privateFile(dir,'event.json'),state=readJSON(stateFile)
  const host=join(work,'主办台'),inbox=join(host,'收件箱')
  need(state.format==='arena-duet-1'&&objectHash(state.config)===objectHash(policy(2,state.config.mode)),'双席试赛配置不符')
  need((await frozenBuild()).fingerprint===state.judge.fingerprint&&
    state.judge.runtime==='Node '+process.version+' / '+process.platform+' / '+process.arch,'请用原主办机、相同 Node.js 和冻结内核')
  for(const p of phases)need(commitment(state.config,p,state.keys[p])===state.commitments[p],'赛前承诺不一致')
  const session=state.session
  const log=(action,entry)=>{state.audit.push({action,...entry,time:Date.now()});save(stateFile,state)}
  const local=(id,phase)=>inRoot(work,'AA-Seat-'+id+'/Return/'+sample(id,phase))
  const arrived=(id,phase)=>{
    const name=sample(id,phase),sent=inRoot(inbox,name)
    if(existsSync(dossier(dir,id,phase)))return dossier(dir,id,phase)
    if(state.config.mode!==mode||!existsSync(local(id,phase)))return sent
    const here=local(id,phase)
    if(existsSync(sent)){
      const contents=p=>objectHash(decodeEntry(state,exact(p,1e6),id,phase))
      need(contents(sent)===contents(here),id+' 席本机与异地有两份不同的交卷，请确认该席只启用一次。')
    }
    return here
  }
  const deliver=()=>{
    const bytes=readFileSync(packetPath(dir,'first'))
    const packetHash=state.reports.first.packetHash
    need(sha(bytes)===packetHash,'中场资料不完整，停止分发')
    const packet=bytes.toString('base64')
    for(const id of ids){
      const rival=opposite(id)
      const value={packet,packetHash,rival,ownHash:state.locked.first[id].hash,source:match.copy(rival,'first')}
      const ready=wrap(value,pathFor(session,id,'mid'),state.seats[id].access,state.signer.priv)
      put(join(host,'发中场',envelope(id)),ready)
      if(state.config.mode===mode&&existsSync(local(id,'first'))){
        const v=decodeEntry(state,exact(local(id,'first'),1e6),id,'first')
        need(v.receipt.hash===value.ownHash,'本地席位不是刚才参赛的那份工作区')
        put(inRoot(work,'AA-Seat-'+id+'/Inbox/'+envelope(id)),ready)
        out(id+' 席 · 中场已经放回本机原目录，不需要拷贝。')
      }else out(id+' 席 · 请把「发中场」内的 '+envelope(id)+' 发回该席的 Inbox。')
    }
    out('双方各自收到中场后，把改版指令发给原会话。')
  }
  if(op==='auto'){
    need(state.config.mode===mode,'自动办赛只服务通用包')
    const done=phase=>state.audit.some(e=>e.action==='verified'&&e.phase===phase)
    if(!done('first'))return runHost('first',dir,work,out)
    if(!state.locked.final&&ids.some(id=>!existsSync(join(host,'发中场',envelope(id)))))return runHost('first',dir,work,out)
    if(!done('final'))await runHost('final',dir,work,out)
    if(!done('compare'))await runHost('compare',dir,work,out)
    out('本场已完成。终版成绩决定冠军，改版对照仅供复盘。双击「看回放.cmd」进入观众席。')
    return
  }
  const match={
    state,dir,log,
    ready(phase){
      need(phase==='compare'?state.reports.final:state.locked[phase],'请先核验所需的交卷')
      return ids
    },
    copy(id,phase){
      const v=decodeEntry(state,exact(dossier(dir,id,phase),1e6),id,phase)
      need(state.locked[phase][id].hash===v.receipt.hash,'提交和已锁定版本不一致')
      return v.file
    }
  }
  const collect=async phase=>{
    if(state.locked[phase])return
    const rows={}
    for(const id of ids){
      const name=sample(id,phase)
      const file=arrived(id,phase)
      need(existsSync(file),'还没收到 '+name+'。本机请等选手交卷，异地请把文件放进「主办台 / 收件箱」。')
      const bytes=exact(file,1e6),body=decodeEntry(state,bytes,id,phase)
      const report=await checkPilot(body.file)
      need(report.valid&&report.card.sha256===body.receipt.hash&&objectHash(report.card.kit)===objectHash(body.receipt.kit),
        id+' 席交卷未通过主办台复查')
      rows[id]={bytes,receipt:{hash:body.receipt.hash,version:body.receipt.version,carry:!!body.receipt.carry,
        spent:body.closed-body.start,used:body.used}}
      out(id+' 席核验通过 · '+body.receipt.hash.slice(0,12)+' · 练习 '+body.used+' 局'+(body.receipt.carry?' · 沿用首版':''))
    }
    // Never freeze half a pairing on an invalid return.
    for(const id of ids)install(dossier(dir,id,phase),rows[id].bytes)
    state.locked[phase]=Object.fromEntries(ids.map(id=>[id,rows[id].receipt]))
    state.stage=phase;log('locked',{phase})
  }
  const verify=async phase=>{
    const file=publicFile(dir,phase,'index.json'),packet=packetPath(dir,phase)
    const report=state.reports[phase]
    need(report&&sha(readFileSync(packet))===report.packetHash,'本次复盘包无法核验')
    const audit=privateFile(dir,'verify.cjs')
    const {stdout}=await run(process.execPath,[audit,state.commitments[phase]],{cwd:publicFile(dir,phase),windowsHide:true})
    need(stdout.includes('已复核'),'复核失败')
    const index=readJSON(file)
    need(index.session===session&&index.kitHash===state.kitHash&&index.rows.length===report.games,'比赛资料不属于本场')
    put(join(host,title[phase]+'成绩.html'),scorecard(index))
    log('verified',{phase,games:report.games})
    out(title[phase]+'已逐局复核 '+report.games+' 局。请在主办台目录打开成绩网页。')
    return index
  }
  if(op==='view'){
    const app=await watch({dir,port:0})
    put(join(host,'打开观众席.html'),launchPage(app.origin))
    out('准备完毕。现在可以双击主办台里的「打开观众席.html」或从成绩网页点击场号。')
    out('观众席只在这台电脑运行，保留本窗口。备用地址 '+app.origin+'/')
    return app
  }
  if(op==='status'){
    for(const p of ['first','final'])for(const id of ids){
      let status
      if(state.locked[p])status='已锁定'
      else if(p==='final'&&!state.reports.first)status='尚未开始'
      else{
        const file=arrived(id,p)
        if(!existsSync(file))status='等待文件'
        else{decodeEntry(state,exact(file,1e6),id,p);status='文件验证通过'}
      }
      out(sample(id,p)+'　'+status)
    }
    return
  }
  if(op==='verify'){
    need(state.reports.first,'尚无已完成场次，请先运行首轮比赛。')
    for(const p of phases)if(state.reports[p])await verify(p)
    return
  }
  need(phases.includes(op),'未知的赛事阶段')
  if(op!=='first')need(state.audit.some(e=>e.action==='verified'&&e.phase===(op==='final'?'first':'final')),'请先完成前一阶段的比赛和复核')
  if(op!=='compare')await collect(op)
  if(!state.reports[op]){
    const bundle={verify:readFileSync(privateFile(dir,'verify.cjs')),notice:readFileSync(privateFile(dir,'NOTICE.txt'))}
    await runStage(match,op,bundle,{jobs:4,progress:j=>{
      if(j.done%12===0||j.done===j.total)out(title[op]+' '+j.done+' / '+j.total)
    }})
  }
  const index=await verify(op)
  if(op==='first')deliver()
  return index
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [op,dir,work]=process.argv.slice(2)
 organize(op,resolve(dir),resolve(work)).catch(e=>{
   console.error('未完成。'+(e.code?'请检查交回的两个文件、目录与运行环境。':String(e.message??e).slice(0,250)))
   process.exitCode=1
 })
}
