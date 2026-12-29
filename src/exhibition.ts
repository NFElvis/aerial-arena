import {sense} from './e6/observe.ts'
import type {FlightStep} from './flightStep.ts'
import {BRAIN,bot,clamp,clone,create,HZ,step,type Action} from './core.ts'
import {trimStart} from './aero.ts'
import {recordSight} from './sight.ts'

import type {Setup} from './catalog.ts'

export const exhibitionPilots=['hunter','ace'] as const
// Two reproducible flight checks. Only set the opening, then use the same
// simulation, interpolation and result handling as an ordinary match.
export function crossingClip(wing:boolean){
  const s=create(false,0,{map:'coast',physics:'realistic'})
  for(const i of [0,1] as const){
    const p=s.p[i]
    Object.assign(p,{x:wing?i*11:0,y:1700,z:i?-555:555,yaw:i*Math.PI})
    trimStart(p)
  }
  s.sight=null
  recordSight(s)
  const frames=[clone(s)]
  while(s.winner===null&&s.tick<6*HZ){
    step(s,[{},{}])
    frames.push(clone(s))
  }
  return frames
}
export const difficulties=['rookie','hunter','ace'] as const
type Difficulty=typeof difficulties[number]
const level=(value:string|null,fallback:Difficulty):Difficulty=>difficulties.find(p=>p===value)??fallback
function openingSeed(query:URLSearchParams){
  const value=query.get('seed')??''
  return /^\d+$/.test(value)&&Number.isSafeInteger(Number(value))?Number(value):1237
}
export function playerOpening(query:URLSearchParams){
  return {seed:openingSeed(query),opponent:level(query.get('level'),'rookie')}
}

// A shared opening must use the same seats for live play, precomputed
// frames and the opponent left in the match after a takeover.
export function duelOpening(query:URLSearchParams){
  const blue=level(query.get('blue'),exhibitionPilots[0])
  const red=level(query.get('red'),exhibitionPilots[1])
  const pilots=query.get('swap')==='1'?[red,blue] as const:[blue,red] as const
  return {seed:openingSeed(query),pilots}
}

// Only precompute when a sharing link asks to start at a specific moment.
// Live matches continue to step in the game loop, including custom pilots.
export function exhibition(seed:number,config?:Setup,pilots:ReturnType<typeof duelOpening>['pilots']=exhibitionPilots,simulate:FlightStep=step){
  const s=(simulate.create??create)(false,seed,config),frames=[clone(s)]
  let input:[Action,Action]=[{},{}]
  while(s.winner===null){
    if(s.tick%BRAIN===0){
      const pilot=simulate.bot??bot
      input=[pilot(sense(s,0),pilots[0]),pilot(sense(s,1),pilots[1])]
    }
    simulate(s,input)
    frames.push(clone(s))
  }
  return frames
}

export function clipPosition(query:URLSearchParams|undefined,initial:number,last:number){
  const frame=Number(query?.get('frame'))
  if(query?.has('frame')&&Number.isInteger(frame)){
    return {tick:clamp(frame,0,last),paused:true}
  }
  const sec=Number(query?.get('at'))
  return {tick:query?.has('at')&&Number.isFinite(sec)?clamp(Math.round(sec*HZ),0,last):initial,
    paused:false}
}
