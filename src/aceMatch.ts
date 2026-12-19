import {BRAIN,HZ,bot,clone,create,sense,step,type Action,type Match,type Slot} from './core.ts'
import type {Setup} from './catalog.ts'
import type {Program} from './runtime.ts'
import {crew,isOpponent,isCompetitive,roster,type Opponent} from './challengers.ts'
import type {SceneMark} from './chapters.ts'

// Only label an action in its verified flight. No guessed commentary for a
// practice branch, a different opponent, another map or an ordinary duel.
export function featureChapter(marks:SceneMark[],pilots:[string,string],s:Match){
  const [id,rival]=pilots
  if(!isOpponent(id))return marks
  const {showcase:clip,signature}=crew[id]
  const at=Math.round(clip.at*HZ)
  if(clip.rival!==rival||s.seed!==clip.seed||s.p[0].map!==clip.map||at>=s.tick)return marks
  const keep=marks.filter(m=>m.label==='终局'||m.label!=='机动'&&Math.abs(m.at-at)>=HZ*1.6)
  keep.push({at,label:signature,focus:0})
  return keep.sort((a,b)=>a.at-b.at)
}

type Brain=Pick<Program,'request'>

// A drill is only scored against its own original, never against a local
// win/loss record. A later jump on the timeline is an ordinary takeover.
export function drillResult(id:Opponent,seat:Slot|null,branch:number|undefined,end:Match,original?:Match){
  if(seat!==1||branch!==crew[id].showcase.at*HZ||original?.winner!==0||end.winner===null)return
  if(end.winner===1)return '反败为胜'
  if(end.winner===2)return '扳成平局'
  const delta=end.tick-original.tick
  if(Math.abs(delta)<HZ/10)return '与原局几乎同时出局'
  return (delta>0?'比原局多飞 ':'比原局早出局 ')+(Math.abs(delta)/HZ).toFixed(1)+' 秒'
}

// Rebuild only the decisions the other ace has actually made. A fork at
// tick 13 continues the command from tick 12 until tick 18. A fork at 12
// leaves that decision to the live loop. No look-ahead and no VM snapshots.
export async function recoverPilot(brain:Brain,frames:Match[],seat:Slot,at:number){
  let last:Action={}
  for(let start=0;start<at;start+=32*BRAIN){
    const history=[]
    for(let t=start;t<Math.min(at,start+32*BRAIN);t+=BRAIN)history.push(sense(frames[t],seat))
    last=await brain.request({history})
  }
  return at%BRAIN?last:undefined
}

export async function aceFrames(seed:number,setup:Setup,blue:Brain,red?:Brain){
  const s=create(false,seed,setup),frames=[clone(s)]
  let actions:[Action,Action]=[{},{}]
  while(s.winner===null){
    if(s.tick%BRAIN===0){
      const a=sense(s,0),b=sense(s,1)
      actions=await Promise.all([blue.request({view:a}),red?red.request({view:b}):bot(b,'ace')])
    }
    step(s,actions)
    frames.push(clone(s))
  }
  return frames
}

type Score={wins:number,losses:number,draws:number}
type RatedRun={challenge?:Opponent,pilots:[string,string],takenAt?:number,scored?:boolean}
const clean=(n:unknown)=>typeof n==='number' && Number.isSafeInteger(n) && n>=0 && n<1e9?n:0
// Keep earlier challenges visible without awarding a victory against today's pilots.
const key=(id:Opponent)=>(isCompetitive(id)?'competitive351.':'ace351.')+id
export function scorebook(read:(key:string,fallback:string)=>string,save:(key:string,value:string)=>boolean){
  const local=new Map<Opponent,Score>()
  function stored(name:string):Score{
    try{
      const s=JSON.parse(read(name,'{}'))
      return {wins:clean(s?.wins),losses:clean(s?.losses),draws:clean(s?.draws)}
    }catch{return {wins:0,losses:0,draws:0}}
  }
  function score(id:Opponent){
    const memory=local.get(id)
    return memory?{...memory}:stored(key(id))
  }
  function previous(id:Opponent){
    if(isCompetitive(id))return
    for(const prefix of ['ace350.','ace340.','ace324.']){
      const p=stored(prefix+id)
      if(p.wins+p.losses+p.draws)return p
    }
  }
  function award(run:RatedRun,winner:Match['winner']){
    const id=run.challenge
    if(!isOpponent(id)||run.scored||winner===null||run.takenAt!==undefined||
        run.pilots[0]!=='user'||run.pilots[1]!==id)return
    run.scored=true
    const result=score(id)
    result[winner===0?'wins':winner===1?'losses':'draws']++
    const stored=save(key(id),JSON.stringify(result))
    if(stored)local.delete(id)
    else local.set(id,result)
    return result
  }
  const cleared=()=>roster.filter(id=>score(id).wins>0).length
  return {score,previous,award,cleared,volatile:()=>local.size>0}
}
export function recordLine(s:Score){
  return s.wins+' 胜　'+s.losses+' 负　'+s.draws+' 平'
}
