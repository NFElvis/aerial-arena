import {existsSync,readFileSync,copyFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {publicFile} from '../invite/io.mjs'
import {scoresCSV} from '../invite/summary.mjs'
import {sha} from '../invite/draw.mjs'
import {fileName} from '../invite/verify.mjs'
import {inRoot,newID,need} from './files.mjs'
import {envelope} from './cup-policy.mjs'
import {checkedIndex,eventsOf} from './cup-round.mjs'
import {writeMid} from './cup-mid.mjs'

export function personalIndex(index,id){
  const {name,session,phase,seats,scores,judge,kitHash}=index
  need(phase==='first'&&seats.includes(id),'中场席位不符')
  const rows=index.rows.filter(r=>r.blue===id||r.red===id)
  const pilot=scores.pilots.find(p=>p.id===id)
  const maps=Object.fromEntries(Object.entries(scores.maps).map(([k,m])=>[k,{name:m.name,board:m.board.filter(p=>p.id===id)}]))
  const highlights=scores.highlights.filter(h=>h.pair.includes(id))
  // An overall board is public. No foreign timelines, per-pilot reports,
  // other-pair CSV rows, private season keys, or global highlight links.
  return {format:index.format,name,session,phase,seats,owner:id,judge,kitHash,
    scores:{board:scores.board,pilots:[pilot],maps,highlights},rows}
}
export function* items(dir,index){
  const {rows,owner}=index
  yield ['README.md','# '+owner+' 席首轮资料\n\n首轮得分率占综合成绩 30%，终版得分率占 70%。下表为首轮积分榜。逐局报告、事件表、分图数据和回放只含本席参赛场次，共 '+rows.length+' 局。场号沿用全场编号，不要求连续。先读 overview.csv 的 path 列，或用 review halftime/index.json --pilot='+owner+'。\n']
  yield ['index.json',JSON.stringify(index)]
  yield ['overview.csv',scoresCSV(rows)]
  yield ['events.csv',eventsOf(dir,'first',rows)]
  for(const r of rows){
    need((r.blue===owner||r.red===owner)&&r.path===fileName(r.no),'本席录像目录不符')
    const text=readFileSync(publicFile(dir,'first',r.path),'utf8')
    need(sha(text)===r.sha256,'录像校验失败 #'+r.no)
    yield [r.path,text]
  }
}
export function deliver(meet,work,local,out){
  const {dir,state,copy}=meet
  const {config:{seats},session,kitHash}=state
  const index=checkedIndex(dir,state,'first')
  const first=Object.fromEntries(seats.map(id=>[id,copy(id,'first')]))
  const hashes={}
  for(const id of seats){
    const sources=Object.fromEntries(seats.filter(k=>k!==id).map(k=>[k,first[k]]))
    const config={id,session,kitHash,access:state.seats[id].access}
    const path=join(work,'主办台','发中场',envelope(id))
    const personal=personalIndex(index,id)
    const hash=writeMid(path,config,state.signer.priv,state.locked.first[id].hash,sources,items(dir,personal))
    need(!state.mid||state.mid[id]===hash,'中场内容已变，请核对原始数据')
    hashes[id]=hash
    if(state.imported||existsSync(local(id,'first'))){
      const dest=inRoot(work,'AA-Seat-'+id+'/Inbox/'+envelope(id))
      const next=dest+'.'+newID()+'.part'
      copyFileSync(path,next);renameSync(next,dest)
      out(id+' 席 · '+personal.rows.length+' 局个人回放已自动送达')
    }else out(id+' 席 · 将「发中场」里的 '+envelope(id)+' 交给该席，放回原目录 Inbox')
  }
  state.mid=hashes
  meet.log('distributed',{count:seats.length})
  out('所有选手收到自己的中场文件后，请在原会话发第二轮提示词。')
}
