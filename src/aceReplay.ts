// Only bundled sources can be selected by URL. The old jet-named ids
// keep the original Astra programs, cards and recordings reproducible.
import falcon from '../examples/aces/falcon.pilot.js' with {type:'text'}
import wisp from '../examples/aces/wisp.pilot.js' with {type:'text'}
import volt from '../examples/aces/volt.pilot.js' with {type:'text'}
import orca from '../examples/aces/orca.pilot.js' with {type:'text'}
import raven from '../examples/aces/raven.pilot.js' with {type:'text'}
import body from '../examples/challenge/flight.template.js' with {type:'text'}
import voyager from '../examples/challengers/voyager.pilot.js' with {type:'text'}
import {assemble,roster,type Challenger,type Competitive} from './challengers.ts'
import {defaultPack} from './payload.ts'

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
  // Retired presets no longer alter aircraft, camera, seed or timeline.
  q.delete('film');q.delete('drill')
  const rival=q.get('rival')
  const red=isAce(rival)&&rival!==id?rival:'ace'
  const fixed={watch:'duel',physics:'realistic',jet:field(id,'jet'),gun:field(id,'gun'),pack:field(id,'pack'),
    red_jet:red==='ace'?'falcon':field(red,'jet'),red_gun:red==='ace'?'classic':field(red,'gun'),
    red_pack:red==='ace'?defaultPack:field(red,'pack'),missile:optional(id,'first')??'standard',red_missile:red==='ace'?'standard':optional(red,'first')??'standard'}
  for(const [key,value] of Object.entries(fixed))q.set(key,value)
  q.delete('bump')
  return [id,red]
}
