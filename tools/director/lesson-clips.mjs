// Offline only. Re-run a practice pair with recording enabled and compare
// it against the complete per-side result stored by the training session.
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {encodeSortie,decodeSortie,reviewSortie} from '../../src/sortie.ts'
import {register} from '../../src/contest.ts'
import {arenas} from '../../src/catalog.ts'
import {school} from '../duet/school.mjs'
import {need,inRoot} from '../duet/files.mjs'
import {persist} from '../duet/persist.mjs'
import {recordGame} from '../invite/review.mjs'
import {root} from './process.mjs'
import {hash,paired,withJudge,fixtures} from './lesson-judge.mjs'

export async function clips(id,draft){
  need(/^[a-zA-Z][a-zA-Z0-9_-]{0,38}$/.test(id)&&Number.isSafeInteger(draft)&&draft>0,'请指定单课号和新稿编号')
  const dir=inRoot(join(root,'versions/lessons'),id)
  const raw=n=>readFileSync(inRoot(dir,n),'utf8')
  const drills=school()
  const files=['start','draft-'+draft].map(key=>{
    const src=raw('round-1-'+key+'.pilot.js'),report=JSON.parse(raw('round-1-batch-'+hash(src)+'.json'))
    need(report.source===hash(src)&&!report.stats.all.penalties,'稿件回执不符')
    return {src,report}
  })
  const delta=paired(files[0].report,files[1].report)
  const footage=[]
  await withJudge(async (path,judge)=>{
    const {runContest}=createRequire(import.meta.url)(path)
    for(const n of new Set(delta.examples.map(x=>x.id)))for(const [i,{src,report}] of files.entries()){
      const row=report.rows[n-1],{seat,map,draw,vs}=row
      const fixture=fixtures(report.seed)[n-1]
      need(Object.keys(fixture).every(k=>fixture[k]===row[k])&&judge.toolHash===report.judge.toolHash,'试飞开局或裁判不符')
      const no=i?draft:0,filename='drill-'+n+'-v'+no+'.sortie.json',target=inRoot(dir,filename)
      const pair=await Promise.all([register(src),register(drills[vs])])
      if(seat)pair.reverse()
      const args={no:n,map,draw,blue:seat?vs:'ME',red:seat?'ME':vs}
      const tape=existsSync(target)?raw(filename):await encodeSortie((await recordGame(pair,args,judge,()=>{},{run:runContest})).record)
      const rec=await decodeSortie(tape,judge)
      const sc=rec.decision.score
      need(rec.fixture.map===map&&rec.fixture.draw===draw&&rec.fixture.players.every((card,k)=>card.sha256===pair[k].card.sha256)&&
        sc.reason===row.reason&&JSON.stringify(sc.life)===JSON.stringify(row.life)&&sc.points[seat]===row.points&&
        sc.tick===Math.round(row.end*60)&&(sc.winner===2?'D':sc.winner===seat?'W':'L')===row.outcome&&
        reviewSortie(rec,judge,false).corrections===0,'选片与原回执不符')
      if(!existsSync(target))persist(target,tape)
      footage.push({file:filename,game:n,draft:no,student:seat?'红':'蓝',map:arenas[map].name,opponent:vs,
        result:row.outcome,points:row.points,seconds:row.end,selfLife:row.life[seat],otherLife:row.life[1-seat],damage:row.damage,reason:row.reason})
    }
  })
  persist(inRoot(dir,'drill-v'+draft+'.json'),JSON.stringify(footage,null,2))
  console.table(footage.map(({file,...r})=>r))
  return footage
}
