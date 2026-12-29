import type {Action,Match,Plane,Slot} from '../core.ts'
import {Vector3} from 'three'
import {muzzle} from '../gunMount.ts'
import {sweepHull,capturePose,frameOf,type Contact,type Loss} from '../projectiles.ts'
import {blend} from '../inbound.ts'
import {guns,laser} from './weapons.ts'

export type Beam={x:number,y:number,z:number,hit:boolean}
export type Emitter=Plane & {laserBeam?:Readonly<Beam>,laserDose?:number,beamHits?:number}
type Obstacle=(from:Vector3,to:Vector3,map:Plane['map'],stop:number)=>
  {surface:Contact['surface'],time:number}|undefined

// The beam has no flight time, lead, lingering rounds or independent
// target lock. Resolve against the current hull and the first obstruction
// along the exact same ray as the renderer. Both sides take losses only
// AFTER both have fired. Preserve fractional exposure across 60 Hz ticks.
export function illuminate(s:Match,i:Slot,c:Action,loss:Loss,scene:Obstacle){
  const a:Emitter=s.p[i]
  if(a.gun!=='laser')return
  delete a.laserBeam
  a.flash=0
  if(!c.fire||a.overheat||a.crashed||!a.life){
    a.heat=Math.max(0,a.heat-100/(a.overheat?laser.pause:105))
    return
  }
  a.heat=Math.min(100,a.heat+100/laser.ticks)
  if(a.heat>=100-1e-8){a.heat=100;a.overheat=laser.pause}
  a.flash=1;a.shots++
  const b=s.p[1-i],start=muzzle(a,-1,'laser')
  const axis=new Vector3(0,0,-1).applyQuaternion(frameOf(a))
  const range=guns.laser.range,end=start.clone().addScaledVector(axis,range)
  const pose=capturePose(b)
  const hull=!s.free&&b.life>0&&!b.crashed?sweepHull(start,end,pose,pose,b.jet,.045):undefined
  const obstacle=scene(start,end,a.map,Math.min(1,hull?.time??1))
  const hit=!!hull?.hit&&!obstacle
  const fraction=obstacle?.time??(hit?hull!.time:1)
  end.lerpVectors(start,end,fraction)
  const {x,y,z}=end
  a.laserBeam=Object.freeze({x,y,z,hit})
  const surface=obstacle?.surface??hull?.hit
  if(!surface)return
  const contact:Contact={id:s.tick*32+i*16,owner:i,gun:'laser',kind:'bolt',surface,
    fromX:start.x,fromY:start.y,fromZ:start.z,x,y,z,side:hit?hull!.side:0}
  if(hit){
    const h=hull!
    const part=h.hit==='wing'?(h.side<0?'port':'starboard'):h.hit==='tail'?'tail':h.powerBay?'engine':'hull'
    const distance=fraction*range
    const transmission=(1-.65*blend((distance-380)/(range-380)))*((a.clouded||b.clouded)?.55:1)
    const dose=(a.laserDose??0)+laser.dps*transmission/60
    const power=Math.floor(dose+1e-10)
    a.laserDose=Math.max(0,dose-power)
    Object.assign(contact,{part,power,lx:h.lx,ly:h.ly,lz:h.lz})
    a.hits++;a.beamHits=(a.beamHits??0)+1;a.tagged=true
    loss[part==='hull'?'body':part]+=power
    loss.gun+=power
  }
  s.contacts.push(contact)
}
