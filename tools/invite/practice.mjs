import {register,opening,programSeat,runContest} from '../../src/contest.ts'
import {HZ,LIMIT,EXTRA} from '../../src/contestRules.ts'
import {sense} from '../../src/core.ts'
import {recordSight} from '../../src/sight.ts'
import {arenaIds} from '../../src/catalog.ts'
import {builtinPilot} from '../builtin-pilot.mjs'
import {coaches,targets} from './schedule.mjs'
import {gameReport,recordGame,publicTape} from './review.mjs'
import {practiceDraw} from './draw.mjs'

export const maxBytes=131072
export function fileText(file){
  if(typeof file!=='string'||file.length>32768||Buffer.byteLength(file)>maxBytes)throw Error('提交限单个 .pilot.js 文件，含文件头最多 32768 个字符')
  if(!file.trim())throw Error('飞行员文件为空')
  return file
}
const targetScript=weave=>`/* @aerial-pilot
id: test.${weave?'weave':'track'}
callsign: 航迹靶
author: 练习
jet: falcon
gun: classic
pack: MMMMSSLB
engine: 0.35.5
rules: arena-1v1-r7
*/
function pilot(v){
  const t=v.time
  return {right:${weave?'Math.sin(t*1.46)*.55':'t<14?0:.31'},up:v.clearance<235?.5:0,thrust:.24}
}
`
const target=k=>register(targetScript(k==='weave'))
const fail=e=>String(e?.message??'程序无法运行').slice(0,200)
export async function checkPilot(file){
  let entry
  try{entry=await register(fileText(file))}
  catch(e){return {valid:false,step:'file',problem:fail(e)}}
  const tests=[],card=entry.card,other=await target('weave')
  for(const index of [0,1]){
    const obs=['initial','contact','noContact','damaged','extra']
    const draw=practiceDraw('pillars',578,1)
    const s=opening({map:'pillars',players:[card,card],draw})
    let seat
    try{
      seat=await programSeat(entry.source,draw,index)
      const me=s.p[index],foe=s.p[1-index]
      for(const scene of obs){
        if(scene==='contact'){
          Object.assign(me,{x:0,y:3150,z:240})
          Object.assign(foe,{x:0,y:3150,z:-240})
          s.sight=null;recordSight(s)
        }else if(scene==='noContact'){
          foe.z=45000;s.sight=null;recordSight(s)
        }else if(scene==='damaged'){
          me.life=24;me.engine=1;me.port=.65;me.wing=.65;me.ammo=0;me.reload=45;me.flares=0
        }else if(scene==='extra'){
          s.tick=LIMIT+6;s.court={end:LIMIT+EXTRA,last:[LIMIT-10,LIMIT-6]}
        }
        const v=sense(s,index)
        if(scene==='contact'&&!v.visible||scene==='noContact'&&v.visible)throw Error('自检失联场景初始化失败')
        seat.tick(v)
        tests.push({kind:scene,seat:index,valid:true})
      }
    }catch(e){
      if(e?.event?.type==='host_abort'||!e.kind&&!e.event)throw e
      return {valid:false,step:'probe',problem:fail(e),code:e.event?.type??e.kind,seat:index,
        scenario:seat?obs[tests.length%obs.length]:'load',tests}
    }finally{seat?.dispose()}
  }
  // Acceptance requires the actual competition loader and a complete
  // mirrored pair, not just a syntactic check or a successful HTTP call.
  const draw=practiceDraw('coast',186,2)
  for(const seat of [0,1]){
    const d=await runContest(seat?[other,entry]:[entry,other],'coast',draw)
    const bad=d.failures.find(f=>f.seat===seat)
    const row={kind:'trial',seat,valid:!bad,seconds:d.score.tick/HZ,usage:d.usage[seat]}
    tests.push(row)
    if(bad)return {valid:false,step:'trial',seat,problem:bad.detail,code:bad.code,tick:bad.tick,tests}
    if(d.failures.length)throw Error('固定自检靶故障，请报告主办人')
  }
  return {valid:true,card,tests}
}
export function practicePlan(args,limit=24){
  const {seed=1,map='coast',pairs=1,lane,vs='track'}=args
  const maps=map==='all'?[...arenaIds]:[map]
  if(typeof vs!=='string'||!maps.every(m=>arenaIds.includes(m))||!Number.isSafeInteger(pairs)||pairs<1||
    !Number.isSafeInteger(seed)||seed<0||!Number.isSafeInteger(seed+pairs)||2*maps.length*pairs>limit)
    throw Error('地图、编号或组数无效，每批至多 '+limit+' 局')
  const list=[]
  for(const arena of maps)for(let k=0;k<pairs;k++){
    const draw=practiceDraw(arena,seed+k,lane)
    for(const swap of [0,1])list.push({no:list.length+1,map:arena,draw,seed:seed+k,swap,
      lane:1+((parseInt(draw.slice(0,2),16)>>1)&3),phase:'practice',
      blue:swap?vs:'ME',red:swap?'ME':vs})
  }
  return list
}
export async function train({args,rival,judge},beat=()=>{},school){
  const list=practicePlan(args)
  const {vs='track',file,other,trace=false,tapes=false}=args
  let a,b
  try{
    a=await register(fileText(file))
    if(vs==='self')b=await register(fileText(other))
    else if(school&&Object.hasOwn(school,vs))b=await register(school[vs])
    else if(!school&&targets.includes(vs))b=await target(vs)
    else if(!school&&Object.hasOwn(coaches,vs))b=await register(builtinPilot(coaches[vs]))
    else if(/^v1-[A-P]$/.test(vs)&&rival)b=await register(rival)
    else throw Error('未开放该陪练')
  }catch(e){return {valid:false,problem:fail(e)}}
  const stats={games:0,wins:0,draws:0,losses:0,penalties:0,points:0,contact:0,crashes:0}
  const rows=[],recordings=[]
  for(const g of list){
    const me=g.swap
    const pair=me?[b,a]:[a,b],options={detail:trace,training:!!school}
    // A station still runs one game at a time. Skip action and checkpoint
    // allocation unless the player asked for a verified copy.
    let report,decision,record
    if(tapes){
      const game=await recordGame(pair,g,judge,beat,options)
      record=game.record;decision=record.decision;report=game.report
    }else{
      const live=gameReport(g,options)
      decision=await runContest(pair,g.map,g.draw,{frame:live.frame,progress:beat})
      report=live.finish(decision)
    }
    const {summary,events}=report
    const mine=decision.failures.find(f=>f.seat===me)
    const outcome=mine?'L':summary.winner===null?'D':summary.winner==='ME'?'W':'L'
    stats.games++;stats[outcome==='W'?'wins':outcome==='D'?'draws':'losses']++
    stats.penalties+=Number(!!mine);stats.contact+=Number(summary.contact)
    stats.crashes+=Number(summary.stats[me].ground>0)
    stats.points+=summary.points[me]
    const {draw,...row}=summary
    rows.push({...row,me,outcome,...(mine?{problem:mine.detail}:{}),...(trace?{events}: {})})
    if(tapes)recordings.push(await publicTape(record,g,'practice',judge))
    beat()
  }
  return {valid:true,stats,card:a.card,vs,rows,recordings}
}
