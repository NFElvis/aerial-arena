import {readFileSync} from 'node:fs'
import {decodeSortie,reviewSortie} from '../../src/sortie.ts'
import {need,inRoot} from '../duet/files.mjs'
import {board,schedule,stats,students,archives} from './episode-arena.mjs'
import {fixtures,hash,historical,validateHomework} from './lesson-judge.mjs'
import {trace} from './episode-track.mjs'
import {coaches,leaders} from './episode.mjs'

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export const counts={mid:336,duel:192,exam:1344,masters:1152}
export function checkBoard(stage,doc,key){
  const list=schedule(stage,key)
  need(doc.stage===stage&&doc.rows.length===counts[stage]&&doc.count===list.length,'考场局数不符 '+stage)
  for(const [i,g] of list.entries()){
    const r=doc.rows[i]
    need(Object.keys(g).every(k=>same(g[k],r[k]))&&!r.faults.length,'开局或座次有误 '+stage+' #'+g.no)
    const w=r.winner
    const pts=w===2?['untouched','doubleFault'].includes(r.verdict)?0:1:['elimination','forfeit'].includes(r.verdict)?3:2
    need([0,1,2].includes(w)&&same(r.points,[w===1?0:pts,w===0?0:pts]),'逐场积分有误 '+stage+' #'+g.no)
  }
  const scores=board(doc.rows)
  if(stage==='duel')scores.Opus=stats(doc.rows,true)
  need(same(scores,doc.scores),'榜单不匹配 '+stage)
}
export async function inspect(dir,d){
  const read=n=>readFileSync(inRoot(dir,n),'utf8')
  const json=n=>JSON.parse(read(n))
  const key=json('private/key.json').key,meta=json('progress.json').meta
  need(meta.id===d.id&&meta.live===d.live&&hash(key)===d.openingCommitment,'期号或开局不一致')
  const base=historical(),official=archives()
  need(official.A===base,'原始选手版本不一致')
  let practice=0,edits=0
  const mid={Base:hash(base)},final={...mid},kits={}
  const events=type=>d.events.filter(e=>e.type===type)
  const picks=events('pick')
  need(picks.length===12&&events('identity').length===3&&events('interview').length===5,'缺少课堂环节')
  need(events('lesson').every(x=>x.role!=='教练'||x.lane!=='Self'&&x.round<4),'独立课堂出现老师发言')
  need(same(json('timeline.json'),d.events),'时间线不符')
  for(const k of students){
    const c=d.classes[k]
    let file=base
    need(c.rounds.length===4,'课数不符')
    for(const [i,r] of c.rounds.entries()){
      const n=i+1,prefix=k+'/r'+n+'-'
      const f=id=>prefix+(id?'draft-'+id:'start')
      need(r.round===n&&file===read(f(0)+'.pilot.js')&&hash(file)===r.base,'开课起点有误')
      for(const [id,dr] of r.drafts.entries()){
        const src=read(f(id)+'.pilot.js'),report=json(f(id)+'.json')
        if(id){await validateHomework(src,file,n===3);edits++}
        need(dr.id===id&&(!id||dr.parent<id)&&dr.source===hash(src)&&report.source===dr.source&&same(dr.stats,report.stats),'作业回执不符')
        const list=fixtures(4826+n)
        need(report.rows.length===48&&report.rows.every((g,j)=>Object.keys(list[j]).every(a=>g[a]===list[j][a])),'练习开局有误')
        need(report.rows.reduce((s,x)=>s+x.points,0)===dr.stats.all.points,'练习计分不符')
        practice+=report.rows.length
      }
      file=read(prefix+'selected.pilot.js')
      need(file===read(f(r.pick)+'.pilot.js')&&hash(file)===r.selected&&!r.drafts[r.pick].stats.all.penalties,'保留稿不符')
      if(n===2)mid[k]=hash(file)
      if(n===3)need(hash(file)===c.preFinal,'离场时版本有误')
    }
    final[k]=hash(file)
    kits[k]=Object.fromEntries([...file.matchAll(/^(jet|gun|pack|first): *(\S+)/gm)].map(m=>[m[1],m[2]]))
  }
  need(practice===d.practiceCount,'练习累计不符')
  for(const k of coaches){
    const e=d.letters[k],sealed=events('seal').find(x=>x.lane===k),opened=events('open').find(x=>x.lane===k)
    need(sealed.id<picks.find(x=>x.round===4).id&&opened.id>picks.at(-1).id&&hash(e.letter)===sealed.digest&&
      e.letter===json('private/'+k+'-letter.json').letter&&e.letter===opened.letter&&
      e.actual===(d.classes[k].preFinal===final[k]?'原样保留':'独立改稿'),'封信或拆信不符')
  }
  const stages={}
  for(const stage of Object.keys(counts)){
    const {rows,...record}=json(stage+'.json')
    checkBoard(stage,{...record,rows},key)
    need(same(record,d.results[stage])&&same(record.hashes,stage==='mid'?mid:final),'考场稿件不一致')
    stages[stage]=rows
  }
  const {exam,masters,duel}=d.results
  need(same(d.awards.coach,leaders(exam.scores,coaches))&&same(d.awards.best,leaders(exam.scores,students))&&
    same(d.awards.duel,leaders(duel.scores,coaches))&&same(d.awards.graduate,coaches.filter((k,i)=>masters.scores[k].opponents[['E','J'][i]].kills>0)),'颁奖不符')
  const study=d.study??[]
  const targeted=study.filter(q=>q.kind==='加练').reduce((n,q)=>n+q.clips.length,0)
  const clocks=[]
  if(d.system>=4){
    need(same(study,students.flatMap(k=>d.classes[k].rounds.flatMap(r=>r.requests)))&&d.targeted===targeted,'点播索引与课堂不匹配')
    for(const lane of students)for(const r of d.classes[lane].rounds){
      need(r.developmentBudgetMs===[30,30,40,20][r.round-1]*60000&&r.selectionBudgetMs===300000&&
        r.spentMs>=0&&r.spentMs<=r.developmentBudgetMs&&r.selectionMs>=0&&r.selectionMs<=r.selectionBudgetMs,'课堂或独立选稿超时')
      const closed=d.events.filter(e=>e.lane===lane&&e.round===r.round&&e.type==='lesson')
      const at=closed.findIndex(e=>e.role==='裁判'&&e.text?.includes('已冻结试飞稿'))
      need(at>=0&&closed.slice(at+1).every(e=>e.role!=='教练'&&e.task!=='战术室'&&!e.text?.startsWith('第'+(r.drafts.length)+'稿从第')),'选稿时收到新指导或新试飞')
      need(!r.selectedByStudent||closed.slice(at+1).some(e=>e.role==='学生'&&e.task==='交卷'&&e.text),'缺少选稿发言')
      clocks.push({lane,round:r.round,minutes:r.developmentBudgetMs/60000,selectMinutes:r.selectionBudgetMs/60000,
        spentMs:r.spentMs,selectionMs:r.selectionMs,failedMs:r.failedMs,pick:r.pick,confirmed:r.selectedByStudent})
      for(const [i,t] of r.requests.entries()){
        need(t.index===i+1&&t.lane===lane&&t.round===r.round&&closed.some(e=>e.task==='战术室'&&e.request===t.index),'点播来源异常')
        need(t.role==='学生'||t.role==='教练'&&lane!=='Self'&&r.round!==4,'无权调取本班录像')
        if(t.error)continue
        if(t.kind==='对比'){
          need(t.clips.length===2&&t.clips[0].drawId===t.clips[1].drawId&&t.clips[0].seat===t.clips[1].seat,'对比没有使用同一开局')
        }
        if(t.kind==='加练'){
          need(t.clips.length>0&&t.clips.every(f=>t.clips.some(o=>o.label===f.label&&o.drawId===f.drawId&&o.seat!==f.seat)),'加练没有换边')
        }
      }
    }
    const films=d.films.filter(f=>f.stage==='study')
    need(same(films.map(f=>f.hash),study.flatMap(t=>t.clips.map(f=>f.hash))),'点播选片缺失')
  }
  const tracks={}
  let corrections=0
  for(const f of d.films){
    need(/^replays\/[\w-]+\.sortie\.json$/.test(f.file),'选片文件名异常')
    const raw=read(f.file)
    need(hash(raw)===f.hash,'选片内容不完整')
    const rec=await decodeSortie(raw,d.judge),sc=rec.decision.score
    const show=f.stage==='study'||f.stage==='revisit'||f.stage==='duel'&&f.reason.includes('猜师父')
    const replay=reviewSortie(rec,d.judge,show)
    if(show)tracks[f.file]=trace(replay.frames)
    corrections+=replay.corrections
    need(same(sc.life,f.life)&&sc.tick===f.tick&&sc.reason===f.end&&rec.fixture.map===f.map,'选片清单和回放不符')
    if(f.stage==='study')need(f.drawId===hash(rec.fixture.draw)&&same(f.points,sc.points)&&f.winner===sc.winner,'点播回执不符')
    if(stages[f.stage]){
      const g=stages[f.stage][f.no-1]
      need(g.draw===rec.fixture.draw&&same(sc.points,g.points)&&sc.winner===g.winner&&g.tick===sc.tick,'选片场次不匹配')
    }
  }
  need(corrections===0&&d.films.filter(f=>f.stage==='revisit').length===4,'回放校验未通过')
  const check={id:d.id,mode:d.live?'模型课堂':'本地脚本',reuse:d.reuse,roleTurns:d.calls,modelCalls:d.live?d.calls:0,lessons:picks.length,edits,practice,
    ...(d.system>=4?{clocks,targeted,requests:study.length,rejected:study.filter(t=>t.error).length,
      teacherOrders:study.filter(t=>t.role==='教练').length,studentOrders:study.filter(t=>t.role==='学生').length,
      confirmed:clocks.filter(x=>x.confirmed).length,studyFilms:study.reduce((n,t)=>n+t.clips.length,0)}:{}),
    counts,assessments:Object.values(counts).reduce((a,b)=>a+b),revisited:4,films:d.films.length,corrections,
    engine:d.judge.fingerprint,judge:d.judge.toolHash,homework:final}
  return {stages,check,kits,tracks}
}
