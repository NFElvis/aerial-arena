import type {Kit,Setup} from './catalog.ts'
import type {ImagePaint} from './paint.ts'

export type Half='first'|'final'
export type SkyId=`cup01-${string}-${Half}`
type Entry={source:string,kit:Kit,sha256:string,paint:number,rank:number,wins:number,losses:number,draws:number}
type Pilot={seat:string,name:string,callsign:string,portrait:string}&Record<Half,Entry>
type Sheet=Omit<ImagePaint,'image'|'mode'>&{url:string}
type SkyPack={pilots:Pilot[],sheets:Sheet[]}

declare const SKY_CUP:SkyPack|null
export const skyCup=typeof SKY_CUP==='undefined'?null:SKY_CUP
export const halfName=(half:Half)=>half==='first'?'上半场':'下半场'
export const skyId=(pilot:Pilot,half:Half):SkyId=>`cup01-${pilot.seat}-${half}`

// Keep the two halves distinct even when a contestant resubmitted the same file.
// The only legal selections are entries supplied by the verified local pack.
const entries=new Map<string,{pilot:Pilot,half:Half,entry:Entry}>()
for(const pilot of skyCup?.pilots??[]){
  for(const half of ['first','final'] as const)
    entries.set(skyId(pilot,half),{pilot,half,entry:pilot[half]})
}
export const isSkyId=(id:unknown):id is SkyId=>typeof id==='string'&&entries.has(id)
export const skyEntry=(id:SkyId)=>entries.get(id)!
export function skyLabel(id:SkyId){
  const {pilot,half}=skyEntry(id)
  return pilot.name+' · '+halfName(half)
}
export function skySetup(home:Setup,id:SkyId):Setup{
  return {map:home.map,physics:'realistic',blue:{...home.blue},red:{...skyEntry(id).entry.kit}}
}
