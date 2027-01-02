import type {Keymap} from './bindings.ts'
import type {Opponent} from './challengers.ts'
import type {Arena,Kit} from './catalog.ts'
import type {Launch} from './raid/hangar9.ts'
import type {SkyOptions} from './skyOptions.ts'

declare const PRACTICE15_EDITION:boolean
export const practice15=typeof PRACTICE15_EDITION!=='undefined'&&PRACTICE15_EDITION
declare const R15C_EDITION:boolean
export const diversity15=typeof R15C_EDITION!=='undefined'&&R15C_EDITION
declare const R15B_EDITION:boolean
export const balance15=typeof R15B_EDITION!=='undefined'&&R15B_EDITION
declare const R15_EDITION:boolean
export const wargame15=typeof R15_EDITION!=='undefined'&&R15_EDITION
declare const R141_EDITION:boolean
export const review141=typeof R141_EDITION!=='undefined'&&R141_EDITION
declare const R14_EDITION:boolean
export const teams14=typeof R14_EDITION!=='undefined'&&R14_EDITION
declare const R131_EDITION:boolean
export const flight131=typeof R131_EDITION!=='undefined'&&R131_EDITION
declare const R13_EDITION:boolean
export const unifiedBattle=typeof R13_EDITION!=='undefined'&&R13_EDITION
declare const R122_EDITION:boolean
declare function startArenaMissions():void
export const united=typeof R122_EDITION!=='undefined'&&R122_EDITION
export type FlightPrefs=SkyOptions&{
  look:number,maneuver:boolean,spring:boolean,expert:boolean,pad:boolean,keys:Keymap,dead:number,
  invert:boolean,assistGun:boolean,toggleView:boolean,steady:boolean,ride:number,quality:number,
  adaptive:boolean,haze:boolean,mist:boolean,levels:[number,number,number]
}
export interface MissionPort{
  shelf:ReturnType<typeof import('./localPaint.ts').paintShelf>
  root:ShadowRoot
  active:boolean
  edit:(request:Launch)=>void
  leader:(kit?:Kit)=>Kit
  preferences:(next?:FlightPrefs)=>FlightPrefs
  audio:(on?:boolean)=>boolean
  cockpit?:import('./sound.ts').Sound['attachCockpit']
  music:(active:boolean)=>void
  trackName:()=>string
  settings:()=>void
  flightMenu:(tab:'settings'|'sortieMusic',done:()=>void)=>void
  area:(next?:Arena)=>Arena
  pickMap:(done:()=>void)=>void
  challenge:(done:(id?:Opponent)=>void)=>void
  opponent:(id:Opponent)=>{source:string,paint:number}
  award:(id:Opponent,winner:0|1|2)=>string
  records?:()=>void
  challengeFromLobby?:(id:Opponent)=>void
  refresh?:()=>void
  suspend?:()=>void
  exit:()=>void
  render?:(time:number)=>void
  enter?:(battle:boolean)=>void
}
// Both simulation graphs use this interface in the same Document. Only the
// roster and cockpit have local styles. The hangar owns the actual loadout.
type Host=Window&{arenaMissions?:MissionPort}
export const missions=()=>united?(window as Host).arenaMissions:undefined
export function flightDocument(){return missions()?.root??document}
export function flightLayer(){return missions()?.root??document.body}
export function mountMissions(port:Omit<MissionPort,'root'|'active'|'exit'>,suspend:(on:boolean)=>void){
  let launched=false,opener:HTMLElement|undefined
  const host=document.createElement('section')
  host.id='missionLayer';host.hidden=true
  host.setAttribute('aria-label','战斗任务')
  const root=host.attachShadow({mode:'open'})
  document.getElementById('arenaSurface')!.append(host)
  const active=(on:boolean)=>{
    bridge.active=on;host.hidden=!on
    document.getElementById('lobby')!.hidden=on
    suspend(on)
  }
  const bridge:MissionPort={...port,root,active:false,exit(){
    active(false);opener?.focus({preventScroll:true})
  }}
  ;(window as Host).arenaMissions=bridge
  function open(battle:boolean,from:HTMLElement){
    opener=from
    active(true)
    try{
      if(!launched){
        root.replaceChildren((document.getElementById('missionTemplate') as HTMLTemplateElement).content.cloneNode(true))
        startArenaMissions()
        launched=true
      }
      bridge.enter!(battle)
    }catch(error){bridge.exit();throw error}
  }
  return {open,active}
}
