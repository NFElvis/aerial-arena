// Only bundled sources can be selected by URL. The old jet-named ids
// keep the original Astra programs, cards and recordings reproducible.
import falcon from '../examples/aces/falcon.pilot.js' with {type:'text'}
import wisp from '../examples/aces/wisp.pilot.js' with {type:'text'}
import volt from '../examples/aces/volt.pilot.js' with {type:'text'}
import orca from '../examples/aces/orca.pilot.js' with {type:'text'}
import raven from '../examples/aces/raven.pilot.js' with {type:'text'}
import body from '../examples/challenge/flight.template.js' with {type:'text'}
import voyager from '../examples/challengers/voyager.pilot.js' with {type:'text'}
import {assemble,crew,isOpponent,roster,type Challenger,type Competitive} from './challengers.ts'
import {defaultPack} from './payload.ts'
import {HZ} from './contestRules.ts'

const active=Object.fromEntries(roster.map(id=>[id,assemble(id,body)])) as Record<Challenger,string>
const competitive={voyager} satisfies Record<Competitive,string>
export const squad={falcon,wisp,volt,orca,raven,...active,...competitive}
export type AceId=keyof typeof squad
export const isAce=(id:string|null):id is AceId=>id!==null&&Object.hasOwn(squad,id)
function optional(id:AceId,key:string){
  return squad[id].match(new RegExp('^'+key+': (\\S+)','m'))?.[1]
}
function field(id:AceId,key:string){
  const value=optional(id,key)
  if(!value)throw Error('飞行员文件缺少 '+key)
  return value
}
export const callsign=(id:AceId)=>field(id,'callsign')

export function aceLink(q:URLSearchParams):[AceId,AceId|'ace']|undefined{
  const id=q.get('pilot')
  if(q.get('watch')!=='aces'||!isAce(id))return
  // A training link starts at the losing side of a real, curated match.
  // Explicit frame/view overrides stay available on normal film links.
  if(q.get('drill')==='1'&&isOpponent(id)){
    q.set('film','1')
    q.set('frame',String(crew[id].showcase.at*HZ))
    q.set('view','chase')
    for(const key of ['at','report','ending','cue','clean'])q.delete(key)
  }
  if(q.get('film')==='1'&&isOpponent(id)){
    const clip=crew[id].showcase
    q.set('map',clip.map)
    q.set('seed',String(clip.seed))
    q.set('rival',clip.rival)
    if(!q.has('frame')&&!q.has('at'))q.set('at',String(clip.at))
    if(!q.has('view'))q.set('view','pair')
  }
  const rival=q.get('rival')
  const red=isAce(rival)&&rival!==id?rival:'ace'
  const fixed={watch:'duel',physics:'realistic',jet:field(id,'jet'),gun:field(id,'gun'),pack:field(id,'pack'),
    red_jet:red==='ace'?'falcon':field(red,'jet'),red_gun:red==='ace'?'classic':field(red,'gun'),
    red_pack:red==='ace'?defaultPack:field(red,'pack'),missile:optional(id,'first')??'standard',red_missile:red==='ace'?'standard':optional(red,'first')??'standard'}
  for(const [key,value] of Object.entries(fixed))q.set(key,value)
  q.delete('bump')
  return [id,red]
}
