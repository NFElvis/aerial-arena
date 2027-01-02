import {assigned,isOpponent} from '../challengers.ts'
import type {Kit} from '../catalog.ts'
import {packed,parsePack,type Special} from '../payload.ts'

export type Weapons141=Pick<Kit,'gun'|'missile'>&{pack:string}

// Take exactly the invitation's weapons. Airframe and paint belong to the
// player's seat. The two Wing14 setups are documented in R14-WING.md.
export function recommendation141(id:string,battle:boolean):Weapons141|undefined{
  if(battle&&id==='pass15c')return {gun:'heavy',pack:'PPRRRRSL',missile:'horizon'}
  if(battle&&id==='hook15b')return {gun:'classic',pack:'MMMMSSLB',missile:'standard'}
  if(battle&&(id==='brace15'||id==='press15'||id==='ridge15b'))return {gun:'classic',pack:'PPDDSSFF',missile:'twin'}
  if(id==='wing14')return battle
    ?{gun:'classic',pack:'MMMMSSLB',missile:'standard'}
    :{gun:'classic',pack:'PPDDRRBB',missile:'comet'}
  if(!isOpponent(id))return
  const {gun,missile,pack}=assigned(id)
  return {gun,missile,pack:pack!}
}

export function arm141(kit:Kit,weapons:Weapons141){
  return {...packed({...weapons,jet:kit.jet},weapons.pack),pack:weapons.pack}
}

export const training141=(id?:string)=>id==='evade'?'仅规避':id==='guns'?'仅主炮':undefined

// An imported rack code has no preferred missile. A player may also
// intentionally choose a different first round on a standard rack.
export function match141(kit:Kit,plans:readonly {name:string,pack:string,first:Special}[]){
  const pack=parsePack(kit.pack)
  const exact=plans.findIndex(p=>p.pack===pack&&p.first===kit.missile)
  const variant=exact<0?plans.find(p=>p.pack===pack)?.name:undefined
  return {index:exact<0?plans.length:exact,variant}
}
