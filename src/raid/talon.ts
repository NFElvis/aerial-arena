import {ahead,position} from '../core.ts'
import {frameOf} from '../projectiles.ts'
import type {World} from './physicsPilot.ts'
import type {Raid,RaidPlane} from './types.ts'

// The high-speed feed is spun up for ONE visible crossing. A change of
// target, a broken sight line, or a spent cassette loses that preparation.
// A snap opportunity can still be taken with the ordinary gun.
type Track=Pick<RaidPlane,'x'|'y'|'z'|'vx'|'vy'|'vz'>
export type TalonLine={id:number,since:number,ready:number,last:number,fix?:Track&{at:number,ax:number,ay:number,az:number}}

// Use the last solution as the pilot commits the nose. This is a gun
// direction, never an edit to the projectile or to the target. A reversal
// after that observation is not in the forecast.
export function sightForGun(a:RaidPlane,b:Track,id:number,now:number):Track{
  const p=a.talon?.fix
  if(!p||id!==a.talon?.id)return b
  const dt=(now-p.at)/60
  const l=Math.min(.4,dt)*.74
  return {x:p.x+(p.vx+p.ax*l*.5)*dt,y:p.y+(p.vy+p.ay*l*.5)*dt,z:p.z+(p.vz+p.az*l*.5)*dt,
    vx:p.vx+p.ax*l,vy:p.vy+p.ay*l,vz:p.vz+p.az*l}
}
export const talonDelay=(s:Raid)=>s.config.boss==='elite'?39:54
export function trackTalon(s:World){
  const a=s.p[0],t=s.tick,id=s.target[0],b=s.p[id]
  if(a.talonBurst)return
  const visible=b.life&&s.tracks[id].sight?.tick===t-1
  if(!visible||a.moduleStun||!a.ammo||a.reload||a.arsenal?.kind==='lance'||
     a.modules?.control.disabled&&a.stage!==3||(a.nextTalon??0)>t){
    delete a.talon;return
  }
  const ray=position(b).sub(a),d=ray.length()
  const dot=ray.normalize().dot(ahead(a))
  const toward=ray.applyQuaternion(frameOf(a).invert()).y*a.pitchVelocity
  const inTurn=toward>.26&&(a.tactics?.mode??0)>=13
  const canLine=d>97&&d<1560&&dot>(inTurn?.04:.75)
  if(a.talon){
    if(canLine)a.talon.last=t
    if(a.talon.id!==id||t>a.talon.last+12||t>a.talon.ready+36||d>1690||d<50||dot<-.23){
      delete a.talon;a.nextTalon=t+13
    }else if(t===a.talon.ready-(s.config.boss==='elite'?19:25)){
      const m=s.phase?.pursuit?.motion?.[id]
      const motion=m&&t-m.at<=6?m:undefined
      a.talon.fix={at:t-1,x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,
        ax:motion?.ax??0,ay:motion?.ay??0,az:motion?.az??0}
    }
    return
  }
  if(!canLine||a.stage===1&&s.phase?.merge===undefined&&d>998)return
  const delay=talonDelay(s)
  const eta=delay/60
  const future=position(b).sub(a).addScaledVector({x:b.vx-a.vx,y:b.vy-a.vy,z:b.vz-a.vz},eta)
  if(future.length()<85||future.length()>1430||!inTurn&&future.normalize().dot(ahead(a))<.82)return
  a.talon={id,since:t,ready:t+delay,last:t}
  s.events.push({type:'warning',actor:0,target:id,tick:t,weapon:'talon',value:delay,detail:'鹞击预转'})
}
export const talonReady=(a:RaidPlane,id:number,now:number)=>!!a.talonBurst||
  !!a.talon&&a.talon.id===id&&now>=a.talon.ready&&now<=a.talon.last+6
