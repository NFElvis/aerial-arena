// Only the five bundled sources can be selected by URL. Use the normal
// program worker for playback, retries and takeovers. Never write a draft.
import falcon from '../examples/aces/falcon.pilot.js' with {type:'text'}
import wisp from '../examples/aces/wisp.pilot.js' with {type:'text'}
import volt from '../examples/aces/volt.pilot.js' with {type:'text'}
import orca from '../examples/aces/orca.pilot.js' with {type:'text'}
import raven from '../examples/aces/raven.pilot.js' with {type:'text'}
import {BRAIN,bot,clone,create,sense,step,type Action} from './core.ts'
import type {Program} from './runtime.ts'
import type {Setup} from './catalog.ts'
import {defaultPack} from './payload.ts'

export const squad={falcon,wisp,volt,orca,raven}
export type AceId=keyof typeof squad
export const isAce=(id:string|null):id is AceId=>id!==null&&Object.hasOwn(squad,id)
function field(id:AceId,key:string){
  const match=squad[id].match(new RegExp('^'+key+': (\\S+)','m'))
  if(!match)throw Error('飞行员文件缺少 '+key)
  return match[1]
}
export const callsign=(id:AceId)=>field(id,'callsign')

// Keep the same query as an ordinary exhibition after resolving the card.
export function aceLink(q:URLSearchParams){
  const id=q.get('pilot')
  if(q.get('watch')!=='aces'||!isAce(id))return
  const fixed={watch:'duel',physics:'realistic',jet:field(id,'jet'),gun:field(id,'gun'),pack:field(id,'pack'),
    red_jet:'falcon',red_gun:'classic',red_pack:defaultPack,missile:'standard',red_missile:'standard'}
  for(const [key,value] of Object.entries(fixed))q.set(key,value)
  q.delete('bump')
  return id
}

export async function aceFrames(seed:number,setup:Setup,brain:Program){
  const s=create(false,seed,setup),frames=[clone(s)]
  let actions:[Action,Action]=[{},{}]
  while(s.winner===null){
    if(s.tick%BRAIN===0)actions=[await brain.request({view:sense(s,0)}),bot(sense(s,1),'ace')]
    step(s,actions)
    frames.push(clone(s))
  }
  return frames
}
