import {sense} from './e6/observe.ts'
import type {FlightStep} from './flightStep.ts'
import {BRAIN,bot,clone,create,step,type Action,type Match,type Slot} from './core.ts'
import type {Setup} from './catalog.ts'
import type {Program} from './runtime.ts'
import {isOpponent,isCompetitive,roster,type Opponent} from './challengers.ts'
import {isSkyId,type SkyId} from './skyCup.ts'

type Brain=Pick<Program,'request'>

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

export async function aceFrames(seed:number,setup:Setup,blue:Brain,red?:Brain,simulate:FlightStep=step){
  const s=(simulate.create??create)(false,seed,setup),frames=[clone(s)]
  let actions:[Action,Action]=[{},{}]
  while(s.winner===null){
    if(s.tick%BRAIN===0){
      const a=sense(s,0),b=sense(s,1)
      actions=await Promise.all([blue.request({view:a}),red?red.request({view:b}):(simulate.bot??bot)(b,'ace')])
    }
    simulate(s,actions)
    frames.push(clone(s))
  }
  return frames
}

type Score={wins:number,losses:number,draws:number}
export type Challenge=Opponent|SkyId
type RatedRun={challenge?:Challenge,pilots:[string,string],takenAt?:number,scored?:boolean}
const clean=(n:unknown)=>typeof n==='number' && Number.isSafeInteger(n) && n>=0 && n<1e9?n:0
// Keep earlier challenges visible without awarding a victory against today's pilots.
const legacyKey=(id:Challenge)=>(isSkyId(id)?'skyCup.':isCompetitive(id)?'competitive351.':'ace351.')+id
export function scorebook(read:(key:string,fallback:string)=>string,save:(key:string,value:string)=>boolean,revision=''){
  // Original Cup matches still use the first-cup rules and player record.
  const key=(id:Challenge)=>!revision||isSkyId(id)?legacyKey(id):revision+'.'+legacyKey(id)
  const local=new Map<Challenge,Score>()
  function stored(name:string):Score{
    try{
      const s=JSON.parse(read(name,'{}'))
      return {wins:clean(s?.wins),losses:clean(s?.losses),draws:clean(s?.draws)}
    }catch{return {wins:0,losses:0,draws:0}}
  }
  function score(id:Challenge){
    const memory=local.get(id)
    return memory?{...memory}:stored(key(id))
  }
  function previous(id:Opponent){
    if(revision==='R13'){
      const prior=stored('E8.'+legacyKey(id))
      if(prior.wins+prior.losses+prior.draws)return prior
    }
    if(revision){
      const prior=stored(legacyKey(id))
      if(prior.wins+prior.losses+prior.draws)return prior
    }
    if(isCompetitive(id))return
    for(const prefix of ['ace350.','ace340.','ace324.']){
      const p=stored(prefix+id)
      if(p.wins+p.losses+p.draws)return p
    }
  }
  function award(run:RatedRun,winner:Match['winner']){
    const id=run.challenge
    if(!(isOpponent(id)||isSkyId(id))||run.scored||winner===null||run.takenAt!==undefined||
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
