import {muzzle} from '../gunMount.ts'
import {strideOf,spreadOnShot} from '../e8/rounds.ts'
import {isE8,stream,podPause as livePodPause,railTicks as liveTicks,pointsByCard as currentPower} from '../e8/weapons.ts'
import type {Match,Action,Plane,Slot} from '../core.ts'
import {guns,missiles,podPause,spinTicks,railTicks,pointsByCard,runs} from './weapons.ts'
import {activeCount,hasPod,isSpecial,nextType} from '../payload.ts'
import {HEAT_PAUSE,type Gun} from '../catalog.ts'
import {takeSlot} from '../stores.ts'
import {frameOf,spawnPiece} from '../projectiles.ts'
import {Vector3} from 'three'
import {launchVelocity} from './guidance.ts'

export {canBegin} from './weapons.ts'

// Previously a whole flight owned the rack. The selected rail is now
// independent of rounds in the air. Never reset the shared recovery clock
// on a switch. Its only other cost is acquiring the next target lock.
export function setStores(a:Plane,c:Action){
  if(!a.stock)return
  if(c.pod!==undefined&&hasPod(a.pack))a.podLinked=c.pod
  const current=isSpecial(a.missile)&&activeCount(a.stock,a.missile)?a.missile:undefined
  const id=c.select&&isSpecial(c.select)&&activeCount(a.stock,c.select)?c.select:
    current??nextType(a.stock,a.missile)
  if(id&&id!==a.missile){a.missile=id;a.lock=0}
}

function shell(s:Match,i:Slot,lane:number,gun:Gun){
  const a=s.p[i]
  spawnPiece(s,i,lane,1,gun)
  const p=s.projectiles.at(-1)!
  if(isE8(a)&&gun!=='pod'){
    // The cup and E6/E7 have one legacy origin for every model. From E8
    // the projectile starts at the very same transformed port as the flash.
    const origin=muzzle(a,lane,gun)
    p.x=origin.x;p.y=origin.y;p.z=origin.z;p.pace=strideOf(a,gun)
  }
  p.gun=gun;p.power=guns[gun].damage
  if(gun==='stream'||gun==='classic'&&isE8(a)){
    // A fixed pattern indexed by main rounds alone, as in E5.
    const n=a.shots-(a.podShots??0)-1,phi=n*2.3999632297
    const width=gun==='classic'?spreadOnShot(a,s.tick,n):
      isE8(a)?stream.coldSpread+stream.spread*a.heat:.0021+.000034*a.heat
    if(!width)return
    const radius=width*Math.sqrt((n*7%17)/16)
    const d=new Vector3(radius*Math.cos(phi),radius*Math.sin(phi),-1).normalize().applyQuaternion(frameOf(a))
    p.dx=d.x;p.dy=d.y;p.dz=d.z
  }
}
function pod(s:Match,i:Slot,trigger:boolean){
  const a=s.p[i]
  if(a.podCd||a.spareReload||!a.spareAmmo)return
  if(!a.podBurst){
    if(!trigger||!a.podLinked)return
    a.podBurst=Math.min(3,a.spareAmmo/2)
  }
  a.podBurst--
  a.podCd=a.podBurst?3:isE8(a)?livePodPause:podPause
  a.podFlash=2
  a.spareAmmo-=2
  a.podShots=(a.podShots??0)+2
  a.shots+=2
  shell(s,i,-1,'pod');shell(s,i,-2,'pod')
  if(!a.spareAmmo)a.spareReload=guns.pod.reload
}
export function playPrimary(s:Match,i:Slot,c:Action){
  const a=s.p[i],g=guns[a.gun]
  if(a.pack)pod(s,i,!!c.fire)
  // The beam is resolved against this frame's poses by illuminate().
  if(a.gun==='laser')return
  if(a.gun==='stream'){
    const live=isE8(a)
    const ramp=(a.spinUp??0)+(c.fire&&!a.reload?12/spinTicks:live?-stream.coast:-.65)
    if(live&&!c.fire&&!a.overheat)a.heat=Math.max(0,a.heat-stream.releaseCooling)
    a.spinUp=a.overheat?0:ramp>12-1e-8?12:Math.max(0,ramp)
  }
  if(c.reload&&a.ammo<g.clip&&!a.reload&&!a.burst)a.reload=g.reload
  if((!c.fire&&!a.burst)||a.cd||a.reload||a.overheat||a.ammo<=0)return
  if(!a.burst&&a.gun==='burst')a.burst=Math.min(3,a.ammo)
  if(a.burst)a.burst--
  a.cd=a.burst?3:g.beat
  if(a.gun==='stream'&&(a.spinUp??0)<12)a.cd++
  a.flash=Math.min(3,a.cd)
  a.shots++;a.ammo--
  shell(s,i,-1,a.gun)
  if(a.gun==='pod'&&a.ammo>0){a.shots++;a.ammo--;shell(s,i,-2,'pod')}
  if(a.gun==='stream'){
    a.heat=Math.min(100,a.heat+(isE8(a)?stream.heat:5.5))
    if(a.heat>=100){a.overheat=isE8(a)?stream.pause:HEAT_PAUSE;a.spinUp=0}
  }
  if(!a.ammo){a.reload=g.reload;a.burst=0}
}

export function beginGroup(s:Match,i:Slot){
  const a=s.p[i],id=a.missile
  if(!isSpecial(id))throw Error('E6 不支持旧演示挂载 '+id)
  a.waveHits=a.missedBy=a.salvoHits=0
  a.exitFrame=0;a.recycle=isE8(a)?liveTicks:railTicks;a.departure=s.tick
  a.lock=0;a.diverted=false
  const count=missiles[id].cost
  for(let n=0;n<count;n++){
    const lane=a.stock?takeSlot(a):8-a.rockets
    if(lane<0)throw Error('挂架数量与弹种不匹配')
    if(!n)a.departureLane=lane
    spawnPiece(s,i,lane,n+1)
    const p=s.projectiles.at(-1)!
    p.power=(isE8(a)?currentPower:pointsByCard)[id];p.remaining=runs[id].ticks;p.modern=true
    launchVelocity(p,a)
    a.rockets--;a.flight=Math.max(a.flight,p.remaining)
  }
}
