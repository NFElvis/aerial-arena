import {existsSync,readFileSync,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {join} from 'node:path'
import {availableParallelism} from 'node:os'
import {Lane} from './lane.mjs'
import {plan,commitment} from './schedule.mjs'
import {sha} from './draw.mjs'
import {privateFile,publicFile,read,save,put} from './io.mjs'
import {archive} from './archive.mjs'
import {fileName} from './verify.mjs'
import {eventColumns,analyse} from './review.mjs'
import {overview,csv,readme,scoresCSV} from './summary.mjs'
import {decodeSortie,reviewSortie} from '../../src/sortie.ts'
import {register} from '../../src/contest.ts'

const phasePath=(dir,phase)=>publicFile(dir,phase)
export const packetPath=(dir,phase)=>publicFile(dir,phase+'.zip')
function resume(path,log,game,judge,hashes){
  if(!existsSync(log)||!existsSync(path))return false
  const info=read(log)
  return info.draw===game.draw&&info.sources===hashes&&info.judge===judge.fingerprint&&
    info.digest===sha(readFileSync(path))&&existsSync(log+'.gz')&&info.raw===sha(readFileSync(log+'.gz'))
}
async function play(lane,meet,game,files,base){
  const {judge,session}=meet.state
  const tape=fileName(game.no),path=join(base,tape)
  const log=privateFile(meet.dir,game.phase,'results',String(game.no)+'.json')
  const sources=files.map(s=>sha(s)).join('/')
  if(resume(path,log,game,judge,sources)){
    const text=readFileSync(path,'utf8')
    const r=await decodeSortie(text,judge)
    reviewSortie(r,judge,false)
    return {...analyse(r,game),path:tape,sha256:sha(text)}
  }
  let got
  for(let attempt=1;attempt<=2;attempt++){
    try{got=await lane.run({kind:'contest',game,files,namespace:session,judge});break}
    catch(e){
      meet.log('host-fault',{phase:game.phase,no:game.no,attempt,reason:e.message.slice(0,140)})
      if(attempt===2)throw Error('第 '+game.no+' 局未完成，检查主办机后按原赛程补赛。'+e.message)
    }
  }
  const raw=gzipSync(got.original,{level:2})
  put(log+'.gz',raw)
  const digest=sha(got.anonymous)
  put(path,got.anonymous)
  save(log,{draw:game.draw,sources,judge:judge.fingerprint,digest,raw:sha(raw)})
  return {summary:got.summary,events:got.events,path:tape,sha256:digest}
}

export async function runStage(meet,phase,bundle,{jobs=4,progress=()=>{}}={}){
  const seats=meet.ready(phase)
  const {name,judge,keys,config,commitments,session,kitHash}=meet.state,key=keys[phase]
  if(commitments[phase]!==commitment(config,phase,key))throw Error('开局承诺已改变')
  const games=plan(config,phase,key,seats)
  const participants=phase==='compare'?seats.flatMap(id=>[id+'1',id+'2']):seats
  const source={},kits={}
  const out=phasePath(meet.dir,phase)
  let next=0,blocked
  const job=meet.job={phase,total:games.length,done:0,step:'prepare'}
  meet.issue=''
  try{
    for(const id of participants){
      const k=phase==='compare'?id[1]==='1'?'first':'final':phase
      source[id]=meet.copy(id[0],k)
      kits[id]=(await register(source[id])).card.kit
    }
    mkdirSync(out,{recursive:true})
    meet.log('running',{phase,count:games.length,seats})
    const rows=Array(games.length)
    job.step='play'
    async function queue(){
      const lane=new Lane()
      try{
        while(!blocked&&next<games.length){
          const i=next++,g=games[i]
          const item=await play(lane,meet,g,[source[g.blue],source[g.red]],out)
          rows[i]=item;job.done++;progress({...job})
        }
      }catch(e){blocked??=e}
      finally{await lane.close()}
    }
    await Promise.all(Array.from({length:Math.max(1,Math.min(availableParallelism(),jobs,games.length))},queue))
    if(blocked)throw blocked
    if(job.done!==job.total)throw Error('仍有未完成的换边对局')
    job.step='archive'
    const roster=rows.map(r=>({...r.summary,path:r.path,sha256:r.sha256}))
    const scores=overview(roster,seats,phase)
    // A deterministic mirrored schedule must never split identical files.
    const same=new Map()
    for(const {id,...totals} of scores.board??[]){
      const key=sha(source[id]),value=JSON.stringify(totals)
      if(same.has(key)&&same.get(key)!==value)throw Error('相同程序在共同开局的积分不一致，暂停发布')
      same.set(key,value)
    }
    const index={format:'arena-invitation-1',name,phase,session,config,seats,kits,judge,kitHash,key,
      commit:commitments[phase],scores,rows:roster}
    save(join(out,'index.json'),index)
    put(join(out,'overview.csv'),scoresCSV(roster))
    put(join(out,'events.csv'),csv(eventColumns,rows.flatMap(r=>r.events)))
    put(join(out,'README.md'),readme(index))
    put(join(out,'verify.cjs'),bundle.verify)
    put(join(out,'NOTICE.txt'),bundle.notice)
    const paths=['README.md','index.json','events.csv','overview.csv','verify.cjs','NOTICE.txt',...roster.map(r=>r.path)]
    const packetHash=await archive(out,paths,packetPath(meet.dir,phase))
    const report={phase,games:games.length,events:rows.reduce((n,r)=>n+r.events.length,0),
      packetHash,board:scores.board,highlights:scores.highlights,matrix:scores.matrix}
    meet.state.reports[phase]=report
    meet.state.stage=phase==='first'?'intermission':'complete'
    meet.log('published',{phase,games:games.length,packetHash})
    return report
  }catch(e){
    meet.issue=String(e.message).slice(0,200)
    throw e
  }finally{meet.job=null}
}
