// Read only the original signed first submissions. Never inherit a running
// clock, a second-round draft, an account or a previous opponent packet.
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {sha} from '../invite/draw.mjs'
import {exact,inRoot,need,readJSON,rootOnly} from './files.mjs'
import {commitment,kitVersion,phases,sample} from './cup-policy.mjs'
import {objectHash,unwrap,pathFor} from './seal.mjs'
import {loadRunner} from './open/host.mjs'

const same=(a,b)=>objectHash(a)===objectHash(b)
export function accepted(e){
  const r=e.receipt
  return {hash:r.hash,version:r.version,carry:!!r.carry,used:e.used,reason:e.reason,
    spent:e.closed-e.start,requestedAt:e.requestedAt}
}
export function readSubmission(state,id,phase,paths,decode){
  const files=paths.filter(path=>existsSync(path))
  if(!files.length)return null
  try{
    const bytes=exact(files[0],1e6),entry=decode(state,bytes,id,phase)
    for(const f of files.slice(1))need(same(entry,decode(state,exact(f,1e6),id,phase)),'本机和异地交卷冲突')
    return {bytes,entry}
  }catch(e){throw Error(id+' 席 '+sample(id,phase)+' · '+e.message)}
}

export async function readFirst(source,config,judge,decode){
  const dir=rootOnly(source.dir),work=rootOnly(source.work)
  const old=readJSON(inRoot(dir,'private/event.json')),proof=readJSON(inRoot(work,'主办台/赛前承诺.txt'))
  need(old.format==='aa-cup-6'&&old.kitVersion===kitVersion&&proof.kitVersion===kitVersion&&
    same(config,old.config)&&proof.name===old.name&&proof.session===old.session&&same(proof.seats,config.seats)&&
    proof.mode===config.mode&&same(proof.limits,config.limits)&&old.kitHash===proof.kitHash&&
    old.judge.toolHash===proof.toolHash&&same(old.commitments,proof.commitments)&&
    old.judge.fingerprint===judge.fingerprint&&old.judge.runtime===judge.runtime,'旧赛、时限、内核或主办台不匹配')
  need(!old.imported&&!old.locked.final&&!old.reports.final&&!old.reports.compare,'只接受原始赛场，终轮锁定后不能补赛')
  for(const p of phases)need(commitment(config,p,old.keys[p])===old.commitments[p],'旧场开局不符')
  const input={},missing=[]
  for(const id of config.seats){
    const f=sample(id,'first')
    const pair=readSubmission(old,id,'first',[inRoot(dir,'private/returns/'+f),
      inRoot(work,'AA-Seat-'+id+'/Return/'+f),inRoot(work,'主办台/收件箱/'+f)],decode)
    if(!pair){missing.push(id);continue}
    const {bytes,entry:e}=pair
    if(old.locked.first)need(same(accepted(e),old.locked.first[id]),id+' 席已封存版本不符')
    const {start,deadline,closed,reason,requestedAt,used,receipt,file}=e
    input[id]={bytes,first:{start,deadline,closed,reason,requestedAt,used,receipt,file}}
  }
  need(!missing.length,'缺少首卷 '+missing.join('、')+'。没有创建重赛目录。')
  const check=loadRunner(dir,old.judge).checkPilot
  for(const [id,{first}] of Object.entries(input)){
    const valid=await check(first.file)
    need(valid.valid&&valid.card.sha256===first.receipt.hash&&same(valid.card.kit,first.receipt.kit),id+' 席未通过原裁判复核')
  }
  return {input,keys:old.keys,origin:{name:old.name,session:old.session,kitHash:old.kitHash,toolHash:old.judge.toolHash,
    files:Object.fromEntries(config.seats.map(id=>[id,sha(input[id].bytes)]))}}
}

// The signed original stays byte-for-byte intact, even when station identities
// change. The new organiser attests only to custody of that specific program.
export function inheritedFile(state,dir,id){
  const digest=state.imported.files[id]
  const bytes=exact(inRoot(dir,'private/returns/'+sample(id,'first')),1e6)
  need(sha(bytes)===digest,id+' 席首卷与导入记录不符')
  const packet=exact(inRoot(dir,'private/qualified/'+id+'.dat'),1e6)
  const origin=unwrap(packet,pathFor(state.session,id,'qualified'),state.seats[id].access,state.signer.pub)
  need(origin.digest===digest&&sha(origin.first.file)===state.locked.first[id].hash&&same(accepted(origin.first),state.locked.first[id]),
    id+' 席首卷交接记录不符')
  return origin.first.file
}
