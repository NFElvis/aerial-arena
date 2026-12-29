import {guns as prior,missiles as cards,runs as motors} from '../e6/weapons.ts'
import type {Special} from '../payload.ts'
import type {Gun} from '../catalog.ts'
export * from '../e6/weapons.ts'
export {isE8} from './revision.ts'

// All six cards share one recovery clock for players and bots.
// A new lock can start on the tick when the rack is ready.
export const railTicks=180
export const podPause=28
export const stream={heat:4.9,pause:96,coldSpread:.00155,spread:.000025,releaseCooling:.24,coast:.4}
export const heavyStride=21.5
export const classicSpread=.0028
export const guns:typeof prior={...prior,
  classic:{...prior.classic,note:'每秒 15 发。前四发弹道集中，持续扫射散布逐渐增大。中远距适合短点射。'},
  heavy:{...prior.heavy,note:'每 0.73 秒一发，弹速 '+heavyStride*60+' 米/秒。跟踪弹着点，修正下一发。'},
  stream:{...prior.stream,
    note:'起转 0.30 秒，满速每秒 30 发。松开后余转并加快散热，过热后停转 '+(stream.pause/60).toFixed(2)+' 秒。'}}
export const weaponNote=(gun:Gun)=>'E8 · '+guns[gun].note
export const pointsByCard:Record<Special,number>={standard:39,swift:32,horizon:41,nova:39,twin:24,comet:58}
export const runs:typeof motors={
  ...motors,standard:{...motors.standard,turn:.0082,lead:.45,hold:37},
  twin:{...motors.twin,turn:.0126,lead:.69,hold:19},
  comet:{...motors.comet,turn:.0072,lead:.73,hold:19},horizon:{...motors.horizon,turn:.0039,lead:.575,hold:22}
}
// Both rails fire together. One uses more lead and a shorter decoy
// track. The other favours direct pursuit. Both still react to flares.
export const secondTwin={...runs.twin,lead:.5,hold:26}
const descriptions:Partial<Record<Special,string>>={
  twin:'双轨同时离架。两枚采用不同的追踪提前量，适合近距交会和追尾。诱饵配合转向仍可甩开两枚。',
  standard:'中距通用。迎头时对方若早早转向，末段容易追不上。尾追时更稳。',
  comet:'两格重弹，离架时继承本机速度。急转后先稳住航迹再发射，追尾比迎头横切更稳。',
  swift:'离架后 0.10 秒就能大幅转向，近距交会和反打占优。持续急转耗速快。'
}
function card(id:Special){
  return {...cards[id],note:descriptions[id]??cards[id].note,damage:pointsByCard[id],cycle:railTicks}
}
export const missiles={...cards,standard:card('standard'),swift:card('swift'),horizon:card('horizon'),
  nova:card('nova'),twin:card('twin'),comet:card('comet')}
