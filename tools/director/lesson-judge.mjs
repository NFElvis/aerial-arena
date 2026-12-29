// First Cup practice runs in the same sealed interpreter as the 06.5 seats.
// Never import, eval or run a submitted pilot in the host.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Worker} from 'node:worker_threads'
import {createRequire} from 'node:module'
import {encodeSortie,decodeSortie,reviewSortie} from '../../src/sortie.ts'
import {recordGame} from '../invite/review.mjs'
import {register} from '../../src/contest.ts'
import {buildTool} from '../duet/pack.mjs'
import {portable} from '../engine/artifact.mjs'
import {school} from '../duet/school.mjs'
import {opponents} from '../duet/roster.mjs'
import {describe,accumulator} from '../duet/feedback.mjs'
import {frozenBuild} from '../frozen.mjs'
import {practicePlan} from '../invite/practice.mjs'
import {root} from './process.mjs'
import {need} from '../duet/files.mjs'

export const hash=x=>createHash('sha256').update(x).digest('hex')
const archive=file=>readFileSync(join(root,'cups/01',file),'utf8')
export function historical(phase='final'){
  need(['first','final'].includes(phase),'无此起点')
  const e=JSON.parse(archive('entries.json')).find(p=>p.phase===phase&&p.seat==='A')
  const file=archive('pilots/A-Doubao/A-'+phase+'.pilot.js')
  need(hash(file)===e.sha256,'豆包公开交卷有变化')
  return file
}
export async function validateHomework(file,original,allowKit=false){
  need(typeof file==='string'&&file.length<=32768,'作业超出长度')
  const header=s=>s.slice(0,s.indexOf('*/')+2)
  const fixed=s=>allowKit?header(s).replace(/^(jet|gun|pack|first):.*$/gm,''):header(s)
  need(fixed(file)===fixed(original),'不允许替换身份或装备')
  const a=await register(original),b=await register(file)
  need(allowKit||JSON.stringify(a.card.kit)===JSON.stringify(b.card.kit),'装备有变化')
}
export function fixtures(seed){
  return opponents.flatMap(vs=>practicePlan({vs,seed,map:'all',pairs:1}).map(g=>({
    vs,map:g.map,seat:g.swap,draw:g.draw
  })))
}
function batch(path,vs,file,seed,judge,coaches){
  return new Promise((resolve,reject)=>{
    const runner=new Worker(path,{workerData:{coaches:{[vs]:coaches[vs]}},execArgv:[]})
    let closed=false
    const end=(err,data)=>{
      if(closed)return
      closed=true
      clearTimeout(timer)
      runner.terminate().then(()=>err?reject(err):resolve(data),reject)
    }
    const timer=setTimeout(()=>end(Error('练习超时，未采纳结果')),180000)
    runner.on('error',()=>end(Error('陪练进程异常')))
    runner.on('exit',()=>end(Error('陪练提前结束')))
    runner.on('message',m=>{
      if(m.beat)return
      if(!m.data?.valid||m.data.rows.length!==12)return end(Error('裁判拒收练习程序'))
      end(null,m.data.rows)
    })
    runner.postMessage({op:'practice',payload:{args:{vs,seed,file,map:'all',pairs:1},judge}})
  })
}
export async function withJudge(fn){
  const build=await frozenBuild(),engine=JSON.parse(archive('results/engine.json'))
  const bundle=await buildTool('practice-worker.mjs',null,portable())
  const runtime='Node '+process.version+' / '+process.platform+' / '+process.arch
  need(engine.fingerprint===build.fingerprint&&hash(bundle)===engine.toolHash&&runtime===engine.runtime,
    '必须使用首届裁判和相同环境 Node 24.22.2 Windows x64')
  const judge={...build,runtime,toolHash:engine.toolHash}
  const dir=mkdtempSync(join(tmpdir(),'aa-lesson-')),path=join(dir,'judge.cjs')
  try{
    writeFileSync(path,bundle,{flag:'wx'})
    return await fn(path,judge)
  }finally{unlinkSync(path);rmdirSync(dir)}
}
export async function practice(file,seed){
  await validateHomework(file,historical(),true)
  return withJudge(async(path,judge)=>{
    const coaches=school()
    const results=await Promise.allSettled(opponents.map(vs=>batch(path,vs,file,seed,judge,coaches)))
    const failure=results.find(x=>x.status==='rejected')
    if(failure)throw failure.reason
    const runs=results.flatMap(x=>x.value)
    return practiceReport(file,seed,judge,runs)
  })
}
export function practiceReport(file,seed,judge,runs){
  need(runs.length===48,'练习场数不符')
  const stats=accumulator()
  const rows=fixtures(seed).map((g,i)=>{
      const r=runs[i]
      need(r.map===g.map&&g.seat===r.me&&!r.faults.some(x=>x!==r.me),'陪练或赛程异常')
      const feedback=describe(r)
      for(const k of ['all',g.vs])stats.add(k,{...r,feedback})
      return {...g,id:i+1,points:r.points[r.me],outcome:r.outcome,life:r.life,
        end:r.seconds,damage:feedback.dealt,received:feedback.taken,first:feedback.first,reason:r.reason}
  })
  return {source:hash(file),seed,judge,stats:stats.report(),rows}
}
// Re-fly the public opening with both pilots free to react. This is not a
// frozen-input film and does not alter any official entry or score.
export async function replayCase(candidate,number=626,{allowKit=false}={}){
  const start=historical()
  await validateHomework(candidate,start,allowKit)
  need([626,1708].includes(number),'仅复飞课堂两局')
  const [no,map,draw,blue,red,reference]=JSON.parse(archive('results/final/openings.json'))[number-1]
  need(no===number&&red==='A'&&blue===(no===626?'E':'J'),'课堂场号不符')
  const e=JSON.parse(archive('entries.json')).find(x=>x.seat===blue&&x.phase==='final')
  const opponent=archive(blue==='E'?'pilots/E-Astra/E-final.pilot.js':'pilots/J-Opus/J-final.pilot.js')
  need(hash(opponent)===e.sha256,'公开对手原稿不符')
  return withJudge(async(path,judge)=>{
    const {runContest}=createRequire(import.meta.url)(path)
    async function fly(file){
      const pair=await Promise.all([opponent,file].map(x=>register(x)))
      const {record,report}=await recordGame(pair,{no,map,draw,blue,red},judge,()=>{},{run:runContest})
      const tape=await encodeSortie(record)
      need(reviewSortie(await decodeSortie(tape,judge),judge,false).corrections===0,'回放需要校正')
      const {actions,checkpoints,decision}=record
      need(!decision.failures.length,'试飞有程序违规')
      return {actions,tape,summary:{score:decision.score,events:report.events,content:hash(JSON.stringify([actions,checkpoints,decision]))}}
    }
    const before=await fly(start),after=await fly(candidate)
    need(before.summary.content===reference,'原稿没有复现公开判决')
    const first=before.actions.find((a,i)=>JSON.stringify(a)!==JSON.stringify(after.actions[i]))
    const diffTick=first?.[0]??after.actions[before.actions.length]?.[0]??null
    return {tapes:[before.tape,after.tape],data:{no,map,source:hash(candidate),diffTick,before:before.summary,after:after.summary}}
  })
}
// Director-only counterfactual. Until the recorded Swift leaves, call the
// student's function with a copy so its memory advances but its output is muted.
export async function lateOnly(candidate){
  const seam='return adjust(view,lessonBase1(view),lessonMemo1);'
  need(candidate.split(seam).length===2,'没有找到独立作业接入点')
  const file=candidate.replace(seam,
    'var raw=lessonBase1(view); if (view.time*60<=1093){adjust(view,JSON.parse(JSON.stringify(raw)),lessonMemo1);return raw;}return adjust(view,raw,lessonMemo1);')
  const {data,tapes}=await replayCase(file,626)
  const [a,b]=tapes.map(t=>JSON.parse(t).record)
  const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y)
  const early=s=>s.actions.filter(x=>x[0]<=1093)
  const samples=s=>s.checkpoints.filter(x=>x.tick<=1093)
  const events=s=>s.events.filter(x=>x[1]<=1093)
  need(events(data.before).some(x=>x[1]===1093&&x[3]==='launch'&&x[4]==='A'&&x[6]==='swift')&&
    same(early(a),early(b))&&same(samples(a),samples(b))&&same(events(data.before),events(data.after)),
    '发射前的动作或状态不匹配，拒绝作为延后生效对照')
  return {file,tape:tapes[1],data}
}
export function paired(before,after){
  need(before.rows.length===48&&after.rows.length===48&&before.seed===after.seed,'练习必须各 48 局')
  const differences=before.rows.map((b,i)=>{
    const a=after.rows[i]
    need(['map','seat','draw','vs','id'].every(k=>b[k]===a[k]),'两批开局未配对')
    return {id:b.id,vs:b.vs,map:b.map,delta:a.points-b.points,
      damage:a.damage-b.damage,was:b.outcome,now:a.outcome}
  })
  const better=differences.filter(x=>x.delta>0).length,worse=differences.filter(x=>x.delta<0).length
  return {better,worse,equal:48-better-worse,examples:differences.sort((x,y)=>x.delta-y.delta||x.damage-y.damage).filter((_,i)=>!i||i===47)}
}
export function summary(result){
  const r=result.stats.all
  return [r.win+'胜'+r.draw+'平'+r.loss+'负，'+r.points+'分，先伤敌'+r.first+'局，零伤敌'+r.zeroDamage+'局，前30秒场均造成'+r.meanDamage30+'，场均造成/承受'+r.meanDamage+'/'+r.meanReceived+'，撞地'+r.ground+'，接触'+r.contacts+'，判罚'+r.penalties,
    ...(r.gun?['机炮发射'+r.gun.shots+'次、命中'+r.gun.hits+'次']:[]),
    ...opponents.map(vs=>vs+' '+result.stats[vs].points+'分')].join('，')
}
