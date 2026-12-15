import {BRAIN,FLIGHT_TICKS,HZ,MAX_ROCKETS,bot,clone,create,sense,step,type Action,type Match} from './core.ts'
import {SkyCursor} from './steering.ts'

export const examples=['turn','slight','straight','firstPulse','secondPulse'] as const
type Example=typeof examples[number]

// A regular seeded match. Use the same AI, input path, terrain and score code
// as live play. Share the immutable opening, then change only the blue input.
export function comparison(){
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
      if(j===41&&(example==='turn'||example==='slight'||example==='secondPulse'))
        cursor.move(s.p[0],example==='turn'?1020:example==='secondPulse'?620:96,22,860,1)
      const blue=cursor.guide(s.p[0])
      if((example==='firstPulse'&&j===9)||(example==='secondPulse'&&j===48))blue.flare=true
      step(s,[blue,other])
      frames.push(clone(s))
    }
    return frames
  }
  return {launch,from:Math.max(0,launch-72),turn:branch('turn'),slight:branch('slight'),
    straight:branch('straight'),firstPulse:branch('firstPulse'),secondPulse:branch('secondPulse')}
}
