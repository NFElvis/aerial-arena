import {assigned,crew,isOpponent,type Opponent} from './challengers.ts'
import {calls,type Slot} from './core.ts'
import {edition,rulesId,type Pair} from './contestRules.ts'
import {register} from './contest.ts'
import {format,parse,type PilotFile} from './pilotFile.ts'
import {activeCount,isSpecial,packed,parsePack} from './payload.ts'
import type {Kit,Setup} from './catalog.ts'
import type {BuiltinPilot} from './pilotProfile.ts'

export type ProgramPilot={id:string,name:string,text:string,file:PilotFile,slot?:Slot}
export type PilotPick=BuiltinPilot|Opponent|ProgramPilot
export type WatchLine={names:Pair<string>,source:Pair<string>,paints?:Pair<number>}
export const titleOf=(p:PilotPick)=>typeof p!=='string'?p.name:isOpponent(p)?crew[p].callsign:calls[p]
export const native=(p:PilotPick)=>typeof p==='string'&&!isOpponent(p)
export const fixed=(p:PilotPick)=>typeof p==='string'?isOpponent(p):!!p.file.meta
export function kitOf(p:PilotPick,base:Kit){
  if(typeof p==='string')return isOpponent(p)?assigned(p):{...base}
  const meta=p.file.meta
  if(!meta)return {...base}
  const {jet,gun,first,pack}=meta
  return packed({jet,gun,missile:first??'standard'},pack)
}

// Only inspect bytes and metadata here. All execution stays in the same
// isolated worker as the editor, and only begins on an explicit start.
export async function programPilot(text:string,filename:string,slot?:Slot):Promise<ProgramPilot>{
  if(slot===undefined&&!/\.js$/i.test(filename))throw Error('请选择 .js 或 .pilot.js 文件')
  const file=await parse(text)
  if(file.errors.length)throw Error(file.errors[0])
  const local=slot===undefined?undefined:'AB'[slot]
  const stem=filename.replace(/(?:\.pilot)?\.js$/i,'').replace(/[\p{Cc}\p{Cf}\u2028\u2029*/]/gu,'').trim()
  const name=file.meta?.callsign??(local?'程序 '+local:[...stem].slice(0,20).join('').trim()||'本机程序')
  return {id:local?'local.'+local:'file.'+file.sha256.slice(0,24),name,text,file,slot}
}

// Preserve every byte of a submitted pilot, including version declarations.
// Only bare scripts receive a local competition header.
export function pilotText(p:PilotPick,kit:Kit,asset:(id:Opponent)=>string){
  if(typeof p==='string'){
    if(isOpponent(p))return asset(p)
    throw Error('普通 AI 仅支持自由观战，请改选王牌或本机程序')
  }
  if(p.file.meta)return p.text
  const {jet,gun,pack,missile}=kit
  if(!pack||!parsePack(pack)||gun==='burst'||gun==='pod')throw Error('请先选择八格整备')
  const first=isSpecial(missile)&&activeCount(pack,missile)?missile:undefined
  return format({callsign:p.name,id:p.id,author:'本机',jet,gun,pack,first,engine:edition,rules:rulesId},p.text)
}

export async function entries(picks:Pair<PilotPick>,config:Setup,asset:(id:Opponent)=>string){
  const seat=async(i:Slot)=>{
    try{return await register(pilotText(picks[i],i?config.red:config.blue,asset))}
    catch(e){throw Error((i?'红方':'蓝方')+' · '+(e instanceof Error?e.message:'请检查参赛程序'))}
  }
  return Promise.all([seat(0),seat(1)])
}

type LivePilot=BuiltinPilot|Opponent|'custom'|'customB'
export function liveLine(picks:Pair<PilotPick>):{pilots:Pair<LivePilot>,line:WatchLine}{
  const choice=(p:PilotPick,i:Slot):LivePilot=>typeof p==='string'?p:i?'customB':'custom'
  const source=(p:PilotPick)=>typeof p==='string'?'':p.file.source
  const [blue,red]=picks
  const line:WatchLine={names:[titleOf(blue),titleOf(red)],source:[source(blue),source(red)]}
  return {pilots:[choice(blue,0),choice(red,1)],line}
}
