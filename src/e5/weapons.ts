import {guns,type Gun} from '../catalog.ts'
import type {Special} from '../payload.ts'

// E5 only. Cadences are in 60 Hz ticks. Keep the original 0..12 spin
// scale shared with the animated barrels, status indicator and audio.
export const cadence={classic:3,heavy:39,laser:2,stream:guns.stream.beat,burst:guns.burst.beat,pod:guns.pod.beat}
export const spinTicks=16
export const podPause=28
export const pulseHeat=4.9
export const heavyDamage=17
// Outside 850 m the original contact test still overrides this with 1.
export const pulsePower=(hits=0)=>hits>=3?3:2
export const spread=(heat:number)=>.0021+.000034*heat
export const turnScale=(card:Special)=>card==='comet'?1.10:card==='horizon'?.92:1
export const echoTicks=(card:Special,hold:number)=>hold+(card==='horizon'?5:card==='comet'?-4:0)

export function weaponNote(id:Gun){
  switch(id){
    case 'classic':return 'E5 每秒 '+60/cadence.classic+' 发，弹道集中。适合在中距离持续跟瞄，错过一轮也能快速装填。'
    case 'heavy':return 'E5 每 '+cadence.heavy/60+' 秒一发。单发威力大，弹速较慢，远距离需要更多提前量。'
    case 'stream':return 'E5 约 '+(spinTicks/60).toFixed(2)+' 秒升至每秒 '+60/cadence.stream+' 发。高热时弹道更散，接敌前先起转，贴近再集中开火。'
    case 'laser':return 'E5 每秒 '+60/cadence.laser+' 次脉冲。850 米内 2 点，连中三次升至 3 点，外圈 1 点。与双岚提前量不同，建议搭配导弹。'
    default:return guns[id].note
  }
}
