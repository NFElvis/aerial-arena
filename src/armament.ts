// Input rhythms for the eight-slot game. No renderer state or wall clocks.
// A delayed pair, its inventory and the player's next selection survive seeks.
import type {Action,Match,Plane,Slot} from './core.ts'
import {guns,missiles,HEAT_PAUSE,LASER_PAUSE,LINK_TICKS} from './catalog.ts'
import {secondBeat,activeCount} from './payload.ts'
import {takeSlot} from './stores.ts'
import {spawnPiece} from './projectiles.ts'
import {racks} from './stage.ts'

export {focusLevel} from './stores.ts'
export const rampLength=12
export const restBeforeCharge=21
export const podPause=24
export const rapidGap=96
// The authored non-board camera clips still use the original reload time.
export const primaryReload=(a:Plane)=>!a.pack&&a.gun==='classic'?126:guns[a.gun].reload
export function readyIn(a:Plane){
  if(a.missile==='horizon')return Math.max(a.recycle,a.longRest??0,a.warming??0)
  if(a.missile==='swift'&&a.followUp)return Math.max(a.retryRest??0,a.recycle-(missiles.swift.cycle-rapidGap))
  return a.recycle
}

function rhythm(a:Plane,c:Action){
  if(a.initialGun==='stream'){
    const active=a.gun==='stream'&&c.fire&&!a.reload
    a.spinUp=a.overheat?0:Math.min(rampLength,Math.max(0,(a.spinUp??0)+(active?1:-.65)))
  }
  if(a.initialGun==='laser'){
    const rest=a.restTicks=Math.min(120,(a.restTicks??0)+1)
    if(rest>12)a.focusHits=0
    if(rest>restBeforeCharge&&!a.reload)a.ammo=Math.min(guns.laser.clip,a.ammo+1)
  }
}
// A linked pod bends neither the primary's cadence nor its reload. Each
// committed tap finishes even if the player releases or unlinks mid-burst.
function playPod(s:Match,i:Slot,fire:boolean){
  const a=s.p[i]
  if(a.podCd||a.spareReload||!a.spareAmmo)return
  if(!a.podBurst){
    if(!fire||!a.podLinked)return
    a.podBurst=Math.min(3,a.spareAmmo/2)
  }
  a.podBurst--
  a.podCd=a.podBurst?3:podPause
  a.podFlash=2
  a.spareAmmo-=2
  a.podShots=(a.podShots??0)+2
  a.shots+=2
  spawnPiece(s,i,-1,1,'pod')
  spawnPiece(s,i,-2,1,'pod')
  if(!a.spareAmmo)a.spareReload=guns.pod.reload
}
export function playPrimary(s:Match,i:Slot,c:Action){
  const a=s.p[i],g=guns[a.gun],pod=a.gun==='pod'
  if(a.pack){
    rhythm(a,c)
    if(a.spareAmmo)playPod(s,i,!!c.fire)
  }
  if(c.reload&&a.ammo<g.clip&&!a.reload&&!a.burst)a.reload=primaryReload(a)
  if((!c.fire&&!a.burst)||a.cd||a.reload||a.overheat&&!pod||a.ammo<=0)return
  if(!a.burst&&a.gun==='burst')a.burst=Math.min(3,a.ammo)
  if(a.burst)a.burst--
  a.cd=a.burst?3:g.beat
  if(a.pack&&a.gun==='stream'&&(a.spinUp??0)<rampLength)a.cd++
  a.flash=Math.min(3,a.cd)
  a.shots++;a.ammo--
  spawnPiece(s,i,-1)
  if(pod&&a.ammo>0){a.shots++;a.ammo--;spawnPiece(s,i,-2)}
  if(a.gun==='heavy')a.charge=0
  if(a.gun==='laser'&&a.pack)a.restTicks=0
  if(a.gun==='stream'||a.gun==='laser'&&a.pack){
    const rotary=a.gun==='stream'
    a.heat=Math.min(100,a.heat+(rotary?5:6.2))
    if(a.heat>=100){
      a.overheat=rotary?HEAT_PAUSE:LASER_PAUSE
      if(rotary&&a.pack)a.spinUp=0
    }
  }
  if(!a.ammo){a.reload=primaryReload(a);a.burst=0}
}

function release(s:Match,i:Slot,second=false){
  const a=s.p[i],id=a.missile,card=missiles[id]
  const delayed=a.stock&&id==='twin'
  const count=delayed?1:card.cost
  const index=takeSlot(a)
  if(a.stock&&index<0)throw new Error('挂载余量与离架位置不符')
  for(let n=0;n<count;n++){
    const slot=index>=0?index:racks.length-a.rockets+n
    spawnPiece(s,i,slot,second?2:1)
  }
  if(a.pack){
    a.departure=s.tick
    a.departureLane=index
    a.salvo=delayed&&!second?secondBeat:0
  }
  a.rockets-=count
  a.flight=s.projectiles[s.projectiles.length-1].remaining
  a.diverted=false
  a.lock=0
}

// Can be called even when the first piece has already left the scene.
export function continuePair(s:Match,i:Slot){
  const a=s.p[i]
  if(!a.salvo)return false
  a.salvo--
  if(!a.salvo)release(s,i,true)
  return true
}
export function canBegin(a:Plane){
  return !a.flight&&!a.salvo&&!readyIn(a)&&a.rockets>=missiles[a.missile].cost&&
    (!a.stock||activeCount(a.stock,a.missile)>0)
}
export function beginGroup(s:Match,i:Slot){
  const a=s.p[i],id=a.missile
  a.waveHits=a.missedBy=0;a.exitFrame=0
  a.channel=id==='relay'?LINK_TICKS:0
  a.recycle=missiles[id].cycle
  if(a.pack){
    // Long travel has its own recovery. Other groups can take over as soon
    // as its flight has resolved. Returning to it never waives that recovery.
    if(id==='horizon'){a.longRest=a.recycle;a.recycle=0}
    a.repeatShot=!!a.followUp
    a.followUp=false
    a.retryRest=0
    a.salvoHits=0
  }
  release(s,i)
}
