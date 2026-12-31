import {ahead,position} from '../core.ts'
import {frameOf} from '../projectiles.ts'
import type {World} from './physicsPilot.ts'
import type {Raid,RaidPlane} from './types.ts'

// The high-speed feed is spun up for ONE visible crossing. A change of
// target, a broken sight line, or a spent cassette loses that preparation.
// A snap opportunity can still be taken with the ordinary gun.
export type TalonLine={id:number,since:number,ready:number,last:number}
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
    if(a.talon.id!==id||t>a.talon.last+12||t>a.talon.ready+75||d>1690||d<50||dot<-.23){
      delete a.talon;a.nextTalon=t+13
    }
    return
  }
  if(!canLine||a.stage===1&&s.phase?.merge===undefined&&d>998)return
  const delay=talonDelay(s)
  a.talon={id,since:t,ready:t+delay,last:t}
  s.events.push({type:'warning',actor:0,target:id,tick:t,weapon:'talon',value:delay,detail:'鹞击预转'})
}
export const talonReady=(a:RaidPlane,id:number,now:number)=>!!a.talonBurst||
  !!a.talon&&a.talon.id===id&&now>=a.talon.ready&&now<=a.talon.last+6
