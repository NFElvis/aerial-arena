import {BRAIN,bot,clamp,clone,create,HZ,sense,step,type Action} from './core.ts'

import type {Setup} from './catalog.ts'

export const exhibitionPilots=['hunter','ace'] as const

// Only precompute when a sharing link asks to start at a specific moment.
// Live matches continue to step in the game loop, including custom pilots.
export function exhibition(seed:number,config?:Setup){
  const s=create(false,seed,config),frames=[clone(s)]
  let input:[Action,Action]=[{},{}]
  while(s.winner===null){
    if(s.tick%BRAIN===0){
      input=[bot(sense(s,0),exhibitionPilots[0]),bot(sense(s,1),exhibitionPilots[1])]
    }
    step(s,input)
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
