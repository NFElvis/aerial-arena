import {BRAIN,FLIGHT_TICKS,HZ,MAX_ROCKETS,bot,clone,create,sense,step,type Action,type Match} from './core.ts'
import {SkyCursor} from './steering.ts'
import {matchSetup,missiles} from './catalog.ts'
import {trimStart} from './aero.ts'
import {recordSight} from './sight.ts'
import {specials,singlePack,type Special} from './payload.ts'

export const examples=['turn','slight','straight','firstPulse','secondPulse'] as const
type Example=typeof examples[number]

// A regular seeded match. Use the same AI, input path, terrain and score code
// as live play. Share the immutable opening, then change only the blue input.
export function comparison(card?:string|null){
  const id=specials.find(x=>x===card)
  if(id)return decoyComparison(id)
  const state=create(false,6)
  const opening=[clone(state)]
  let red:Action={}
  while(state.p[1].rockets===MAX_ROCKETS&&state.tick<HZ*22&&state.winner===null){
    if(state.tick%BRAIN===0)red=bot(sense(state,1),'ace')
    step(state,[{},red])
    opening.push(clone(state))
  }
  if(!state.p[1].flight)throw Error('对照片段缺少来袭事件')
  const launch=state.tick
  function branch(example:Example){
    const frames:Match[]=opening.slice(),s=clone(state),cursor=new SkyCursor()
    let other=red
    for(let j=0;j<FLIGHT_TICKS+33&&s.winner===null;j++){
      if(s.tick%BRAIN===0)other=bot(sense(s,1),'ace')
      if(j===41&&(example==='turn'||example==='slight'))
        cursor.move(s.p[0],example==='turn'?1020:96,22,860,1)
      const blue=cursor.guide(s.p[0])
      if((example==='firstPulse'&&j===9)||(example==='secondPulse'&&j===48))blue.flare=true
      step(s,[blue,other])
      frames.push(clone(s))
    }
    return frames
  }
  return {decoys:undefined,launch,from:Math.max(0,launch-72),turn:branch('turn'),slight:branch('slight'),
    straight:branch('straight'),firstPulse:branch('firstPulse'),secondPulse:branch('secondPulse')}
}

// A controlled opening after lock. Initialisation is for this optional
// demo only. All five continuations use the live engine and the same pack.
export const pulseTimes:Record<Example,number>={turn:0,slight:18,straight:42,firstPulse:66,secondPulse:72}
function decoyComparison(id:Special){
  const state=create(false,0,matchSetup(new URLSearchParams({map:'coast',jet:'falcon',red_jet:'falcon',
    red_pack:singlePack(id),red_missile:id,physics:'realistic'})))
  const [target,shooter]=state.p
  for(const p of state.p){
    Object.assign(p,{x:0,y:1600,z:p===target?(id==='horizon'?-2100:-1350):0,yaw:0,speed:185})
    trimStart(p)
  }
  state.sight=null
  recordSight(state)
  shooter.warming=0;shooter.lock=missiles[id].lock
  const launch=1
  function branch(key:Example){
    const frames=[clone(state)],s=clone(state)
    const pulse=pulseTimes[key]
    for(let t=1;t<=missiles[id].flight+(id==='twin'?22:0)+32;t++){
      step(s,[{flare:!!pulse&&t===launch+pulse},{missile:t===launch}])
      frames.push(clone(s))
    }
    return frames
  }
  return {decoys:id,launch,from:launch,turn:branch('turn'),slight:branch('slight'),
    straight:branch('straight'),firstPulse:branch('firstPulse'),secondPulse:branch('secondPulse')}
}
