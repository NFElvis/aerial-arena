// Offline fixtures for projectile, control and sound regression tests.
import {BRAIN,FLIGHT_TICKS,HZ,MAX_ROCKETS,bot,clone,create,sense,step,type Action,type Match} from '../src/core.ts'
import {SkyCursor} from '../src/steering.ts'
import {matchSetup,missiles} from '../src/catalog.ts'
import {trimStart} from '../src/aero.ts'
import {inbound,runs} from '../src/inbound.ts'
import {recordSight} from '../src/sight.ts'
import {specials,singlePack,type Special} from '../src/payload.ts'

export const examples=['turn','slight','straight','firstPulse','secondPulse'] as const
type Example=typeof examples[number]

// A regular seeded match. Use the same AI, input path, terrain and score code
// as live play. Share the immutable opening, then change only the blue input.
export type Approach='head'|'tail'|'cross'
export function comparison(card?:string|null,approach:Approach='tail'){
  const id=specials.find(x=>x===card)
  if(id)return decoyComparison(id,approach)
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
  return {decoys:undefined,approach:undefined,launch,from:Math.max(0,launch-72),turn:branch('turn'),slight:branch('slight'),
    straight:branch('straight'),firstPulse:branch('firstPulse'),secondPulse:branch('secondPulse')}
}

// All five films share the exact same state until their first different
// action. Plan the controls once from the original flight, then replay
// them with no knowledge of the altered branch's future.
export const maneuvers:Record<Example,string>={
  turn:'直飞',slight:'只放诱饵',straight:'变向＋诱饵',firstPulse:'只变向',secondPulse:'晚放'
}
function decoyComparison(id:Special,approach:Approach){
  const state=create(false,0,matchSetup(new URLSearchParams({map:'coast',jet:'falcon',red_jet:'falcon',
    red_pack:singlePack(id),red_missile:id,physics:'realistic'})))
  const [target,shooter]=state.p
  const head=approach!=='tail',cross=approach==='cross'
  const spacing=id==='horizon'?(head?3400:2100):(head?1650:1350)
  for(const p of state.p){
    Object.assign(p,{x:p===shooter&&cross?spacing*.12:0,y:1600+(p===shooter&&cross?90:0),
      z:p===target?-spacing:0,yaw:p===target&&head?Math.PI:0,speed:185})
    trimStart(p)
  }
  state.sight=null
  recordSight(state)
  shooter.warming=0;shooter.lock=missiles[id].lock
  const launch=1,original=clone(state)
  let turnAt=0,flareAt=0,lateAt=0
  do{
    step(original,[{},{missile:original.tick===0}])
    const time=inbound(original,0)?.time
    if(time!==undefined){
      if(!turnAt&&time<=(id==='nova'?1.45:1.04))turnAt=original.tick
      if(!flareAt&&time<=(id==='twin'||id==='horizon'?.49:.59))flareAt=original.tick
      if(!lateAt&&time<=.045)lateAt=original.tick
    }
  }while(original.tick<runs[id].ticks+24&&(original.p[1].flight||original.p[1].salvo))
  const end=original.tick+33
  function branch(key:Example){
    const frames=[clone(state)],s=clone(state)
    const fire=key==='slight'||key==='straight'?flareAt:key==='secondPulse'?lateAt:-1
    const pull=key!=='turn'&&key!=='slight'
    while(s.tick<end){
      const turn=pull&&s.tick>=turnAt&&s.tick<turnAt+65
      step(s,[{up:turn?1:0,bodyAxes:turn,flare:s.tick===fire},{missile:s.tick===0}])
      frames.push(clone(s))
    }
    return frames
  }
  return {decoys:id,launch,from:launch,approach,turnAt,flareAt,lateAt,turn:branch('turn'),slight:branch('slight'),
    straight:branch('straight'),firstPulse:branch('firstPulse'),secondPulse:branch('secondPulse')}
}
