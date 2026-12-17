// Inventory only. All fields are values so worker messages, time scrubs,
// branch replays and user programs cannot alias the original board.
import type {Plane,Action} from './core.ts'
import {guns,kitCapacity,type Kit,type Gun,type Missile} from './catalog.ts'
import {reserved,activeCount,glyph,hasPod,isSpecial,nextType,packFlares,packReserve,specials,type Special} from './payload.ts'

export type StoreState={
  // All transient state belongs to a simulation frame, never the renderer.
  salvo?:number
  queuedPod?:boolean
  warming?:number
  longRest?:number
  followUp?:boolean
  repeatShot?:boolean
  spinUp?:number
  focusHits?:number
  restTicks?:number
  departure?:number
  departureLane?:number
  salvoHits?:number
  feedback?:'graze'|'single'|'both'|'first'|'second'|'heavy'
  resultTick?:number
  resultCard?:Missile
  resultHits?:number
  pack?:string
  stock?:string
  initialGun?:Gun
  initialType?:Missile
  queued?:Special
  spareAmmo?:number
  spareReload?:number
}
// Pre-match ready check and later recovery run in the background.
export const horizonWarmup=9*60
export const focusLevel=(a:Plane)=>1+Math.min(2,Math.floor((a.focusHits??0)/4))
export function startStores(kit:Kit):StoreState{
  if(!kit.pack)return {}
  return {pack:kit.pack,stock:kit.pack,warming:kit.pack.includes('L')?horizonWarmup:0,initialGun:kit.gun,initialType:kit.missile,queued:undefined,
    spareAmmo:hasPod(kit.pack)?guns.pod.clip:0,spareReload:0}
}
export function originalKit(a:Plane):Kit{
  const base={jet:a.jet,gun:a.initialGun??a.gun,missile:a.initialType??a.missile}
  return a.pack?{...base,pack:a.pack}:base
}
export function storeView(a:Plane){
  if(!a.pack)return {}
  const stock=a.stock??a.pack
  return {pack:a.pack,stock,selected:a.missile,queued:a.queued??null,primary:a.initialGun,
    remaining:{standard:activeCount(stock,'standard'),swift:activeCount(stock,'swift'),horizon:activeCount(stock,'horizon'),
      nova:activeCount(stock,'nova'),twin:activeCount(stock,'twin'),comet:activeCount(stock,'comet')},
    pending:a.salvo??0,retry:!!a.followUp,horizonWait:Math.max(a.warming??0,a.longRest??0),
    pod:hasPod(a.pack),extraFlares:packFlares(a.pack),boostFactor:packReserve(a.pack)}
}
export function setStores(a:Plane,c:Action){
  if(!a.pack||!a.stock)return

  if(c.pod!==undefined&&hasPod(a.pack))a.queuedPod=c.pod
  if(!a.burst&&a.queuedPod!==undefined){
    const next=a.queuedPod
    a.queuedPod=undefined
    if(next!==(a.gun==='pod'))swapBank(a)
  }
  if(!a.rockets){a.queued=undefined;return}
  if(c.select&&isSpecial(c.select)&&activeCount(a.stock,c.select)>0)
    a.queued=c.select===a.missile?undefined:c.select
  if(a.flight>0||a.salvo)return
  const choice=a.queued??(activeCount(a.stock,a.missile)?a.missile:nextType(a.stock,a.missile))
  a.queued=undefined
  if(choice&&choice!==a.missile){
    a.missile=choice
    a.lock=0
    a.followUp=false
  }
}
function swapBank(a:Plane){
  const ammo=a.ammo,reload=a.reload
  a.ammo=a.spareAmmo!
  a.reload=a.spareReload!
  a.spareAmmo=ammo
  a.spareReload=reload
  a.gun=a.gun==='pod'?a.initialGun!:'pod'
  a.burst=0
}
// Return the exact slot to remove. An empty spot remains empty until restart.
export function takeSlot(a:Plane){
  if(!a.stock||!isSpecial(a.missile))return -1
  const i=a.stock.indexOf(glyph[a.missile])
  if(i>=0){
    const count=a.missile==='comet'?2:1
    a.stock=a.stock.slice(0,i)+'-'.repeat(count)+a.stock.slice(i+count)
  }
  return i>=0&&a.missile==='comet'&&reserved(i)?i+1:i
}
// Keep each pilot's rhythm deterministic without a shared eight-second
// metronome. Start on the requested card and never interrupt an active move.
export function rotateStores(a:Plane,time:number,novice=false):Pick<Action,'select'|'pod'>{
  if(!a.stock||!a.pack)return {}
  const pod=hasPod(a.pack)&&(a.gun==='pod'?!!a.spareReload:!!a.reload)
  if(!a.rockets||a.flight||a.salvo||a.lock||a.recycle||a.followUp)return {pod}
  if(a.longRest&&a.missile==='horizon')return {pod,select:nextType(a.stock,'horizon')}
  const priority=specials.filter(id=>activeCount(a.pack!,id)>0)
  if(priority.length<2)return {pod}
  const first=Math.max(0,priority.findIndex(id=>id===a.initialType))
  const used=kitCapacity(a)-a.rockets
  // The beginner always goes forward in menu order. Other pilots may
  // reverse that order. All three use the same inventory and timers.
  const beat=novice?7.5+a.style:13+6*a.style
  const turn=Math.floor(time/beat)+used
  const direction=novice||a.style<.5?1:priority.length-1
  for(let i=0;i<priority.length;i++){
    const pick=priority[(first+(turn+i)*direction)%priority.length]
    if(activeCount(a.stock,pick)&&!(pick==='horizon'&&a.longRest))return {select:pick,pod}
  }
  return {pod}
}
