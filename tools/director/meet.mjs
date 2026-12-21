import {join,resolve,isAbsolute} from 'node:path'
import {existsSync,mkdirSync,readFileSync,statSync,unlinkSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {root,verifyCapacity} from './process.mjs'
import {resources,capacity} from './fairness.mjs'
import {discover,validateSeat,probe} from './adapters.mjs'
import {persist} from '../duet/persist.mjs'
import {sample,mode,policy,limits,issuedLimits,kitVersion} from '../duet/cup-policy.mjs'
import {decodeEntry} from '../duet/cup-host.mjs'
import {inRoot,rootOnly,need,exact} from '../duet/files.mjs'
import {checkText,objectHash,unwrap,pathFor} from '../duet/seal.mjs'
import {sha} from '../invite/draw.mjs'
import {safeLabel} from '../invite/io.mjs'
import {frozenBuild} from '../frozen.mjs'
export const save=(p,data)=>persist(p,JSON.stringify(data,null,2)+'\n')
export const load=p=>JSON.parse(exact(p,12000000).toString('utf8').replace(/^\uFEFF/,''))
export const identity=(a,b)=>objectHash(a)===objectHash(b)
export const homeFor=name=>join(root,'versions','director',safeLabel(name))
export const dirFor=name=>join(root,'versions','duets',safeLabel(name))
export function eventAt(dir){return load(inRoot(dir,'private/event.json'))}

export async function openMeet(dir,work,home,{viewOnly=false}={}){
  dir=rootOnly(dir);work=rootOnly(work)
  const meta=eventAt(dir),cert=load(inRoot(work,'主办台/赛前承诺.txt')),seats=meta.config.seats
  need(meta.kitVersion===cert.kitVersion&&meta.kitVersion===kitVersion,'调度器和选手包版本不匹配，旧赛请用原版本工具')
  const rules=issuedLimits(meta.config.limits)
  need(viewOnly||rules===limits,'这套材料使用旧计时，请查看原记录或使用新版赛号')
  need(meta.format==='aa-cup-6'&&meta.config.mode===mode&&identity(meta.config,{...policy(seats.length),limits:rules})&&
    cert.mode===mode&&cert.name===meta.name&&cert.session===meta.session&&identity(cert.seats,seats)&&
    identity(rules,cert.limits)&&identity(meta.commitments,cert.commitments)&&cert.kitHash===meta.kitHash&&
    meta.judge.toolHash===cert.toolHash&&meta.judge.fingerprint===(await frozenBuild()).fingerprint&&
    meta.judge.runtime==='Node '+process.version+' / '+process.platform+' / '+process.arch,
    '比赛、引擎或主办目录不匹配')
  return {dir,work,home,meta,seats,legacy:rules!==limits,seat:id=>inRoot(work,'AA-Seat-'+id)}
}
export function initPlan(meet,paths=discover()){
  const {home,work,meta,seats}=meet
  const file=join(home,'lineup.json')
  need(!existsSync(file),'已有报名表，原内容未改动')
  mkdirSync(home,{recursive:true})
  const plan={format:1,event:meta.name,work,session:meta.session,kitHash:meta.kitHash,
    concurrency:Math.min(2,capacity().max),recalls:3,interviews:true,idleMinutes:10,
    executables:Object.fromEntries(Object.entries(paths).map(([k,v])=>[k,v[0]??''])),
    players:Object.fromEntries(seats.map(id=>[id,{label:'',tool:'',provider:'',model:'',effort:''}]))}
  save(file,plan)
  return plan
}
export async function readPlan(name,options){
  const home=homeFor(name)
  const plan=load(inRoot(home,'lineup.json'))
  need(plan.event===name&&isAbsolute(plan.work),'赛事编号或主办目录不符')
  const meet=await openMeet(dirFor(name),plan.work,home,options)
  return {meet,plan}
}
export function validatePlan(meet,p){
  need(!meet.legacy,'旧计时材料仅供查看')
  need(p.format===1&&p.event===meet.meta.name&&p.session===meet.meta.session&&p.kitHash===meet.meta.kitHash&&
    identity(Object.keys(p.players).sort(),meet.seats),'席号、赛号或资料不匹配')
  for(const [key,min,max] of [['concurrency',1,8],['recalls',0,8],['idleMinutes',2,60]])
    need(Number.isInteger(p[key])&&p[key]>=min&&p[key]<=max,key+' 超出范围')
  need(typeof p.interviews==='boolean','请指定是否进行赛后采访')
  for(const id of meet.seats){
    const row=p.players[id]
    try{
      need(Object.keys(row).every(k=>['label','tool','model','effort','provider'].includes(k)),'只填写选手信息，请勿粘贴登录或密钥')
      validateSeat(row)
    }catch(e){throw Error(id+' 席 · '+e.message)}
  }
  const {local,remote}=resources(p)
  if(local&&remote)need(p.recalls===3,'混合比赛请使用统一的每轮 3 次额外叫回上限')
}
export const connectionStamp=(plan,id,version)=>objectHash({type:'connect-only',id,version,plan}).slice(0,16)
export function verifyCodeBuddyLinks(meet,plan,versions){
  for(const id of meet.seats){
    if(plan.players[id].tool!=='codebuddy')continue
    const file=inRoot(meet.home,'connections/'+id+'.json')
    const receipt=existsSync(file)?load(file):null
    need(versions.codebuddy&&receipt?.passed===true&&receipt.version===versions.codebuddy&&
      receipt.stamp===connectionStamp(plan,id,versions.codebuddy),
      id+' 席 CodeBuddy 尚未通过本场双轮验机，先用 link 核验模型、工具与原会话')
  }
}
export async function inspectPlan(meet,plan){
  validatePlan(meet,plan)
  const versions={}
  for(const {tool:k} of Object.values(plan.players)){
    if(k==='file'||versions[k])continue
    const exe=plan.executables[k]
    need(typeof exe==='string'&&isAbsolute(exe)&&!resolve(exe).toLowerCase().startsWith(meet.work.toLowerCase()+'\\'),
      k+' 需要主办机上的程序绝对路径')
    versions[k]=await probe(k,exe)
  }
  verifyCodeBuddyLinks(meet,plan,versions)
  for(const id of meet.seats)if(plan.players[id].tool!=='file')verifySeat(meet,id)
  const budget=resources(plan)
  if(budget.local)for(const rate of new Set([budget.toolRate??budget.rate,budget.judgeRate??budget.rate]))
    await verifyCapacity(rate)
  return {versions,budget,approval:objectHash({plan,versions,budget}).slice(0,16)}
}

export function verifySeat(meet,id){
  const {meta}=meet,dir=meet.seat(id)
  const cert=checkText(exact(inRoot(dir,'Judge/certificate.dat'),42000).toString('utf8'),meta.signer.pub)
  const local=load(inRoot(dir,'Judge/station.json'))
  need(cert.kitVersion===meta.kitVersion&&local.kitVersion===meta.kitVersion&&cert.id===id&&cert.session===meta.session&&cert.mode===mode&&cert.kitHash===meta.kitHash&&
    cert.pub===meta.seats[id].pub&&cert.pub===local.keys.pub&&local.organizer===meta.signer.pub&&
    cert.files['Judge/pilot-worker.cjs']===meta.judge.toolHash&&identity(local.judge,meta.judge),
    id+' 席签名与主办台不匹配')
  for(const [file,digest] of Object.entries(cert.files)){
    // Do not execute a workstation's pre-existing Work/node.exe.
    need(sha(exact(inRoot(dir,file),120000000))===digest,id+' 席材料损坏 · '+file)
  }
  need(cert.files['Judge/station.cjs']&&cert.files['Work/arena.cjs'],'缺少 06 裁判证明')
  return dir
}
// Read signed private progress without calling Station.status(), tick() or
// opening the next phase. The referee alone owns the game clock and receipts.
export function observe(meet,id){
  const file=inRoot(meet.seat(id),'Judge/station.dat')
  if(!existsSync(file))return {phase:'first',first:{used:0},final:{used:0}}
  const {session,seats}=meet.meta,{access,pub}=seats[id]
  return unwrap(exact(file,4000000),pathFor(session,id,'private'),access,pub,4000000)
}
export function checkReturn(meet,id,phase,external=false){
  const rel=sample(id,phase)
  const path=external?inRoot(meet.work,'主办台/收件箱/'+rel):inRoot(meet.seat(id),'Return/'+rel)
  if(!existsSync(path))return null
  return decodeEntry(eventAt(meet.dir),exact(path,1000000),id,phase)
}

export function exclusive(home){
  const file=join(home,'director.lock')
  const key=createHash('sha256').update(String(process.pid)+Date.now()).digest('hex')
  const lock=JSON.stringify({pid:process.pid,key})
  const acquire=()=>writeFileSync(file,lock,{flag:'wx',mode:0o600})
  try{acquire()}catch(e){
    if(e.code!=='EEXIST')throw e
    const prior=load(file)
    let running=true
    if(Number.isInteger(prior.pid)&&prior.pid>0)try{process.kill(prior.pid,0)}catch(err){running=err.code!=='ESRCH'}
    need(!running&&Date.now()-statSync(file).mtimeMs>4000&&identity(load(file),prior),'本场调度器正在运行或刚刚退出')
    unlinkSync(file);acquire()
  }
  return ()=>{if(existsSync(file)&&readFileSync(file,'utf8')===lock)unlinkSync(file)}
}
