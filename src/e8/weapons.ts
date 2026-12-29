import {guns as prior,missiles as cards,runs as motors} from '../e6/weapons.ts'
import type {Special} from '../payload.ts'
import type {Gun} from '../catalog.ts'
export * from '../e6/weapons.ts'
export {isE8} from './revision.ts'

// All six cards share one recovery clock for players and bots.
// A new lock can start on the tick when the rack is ready.
export const railTicks=180
export const stream={heat:4.9,pause:114,spread:.000028}
export const guns:typeof prior={...prior,stream:{...prior.stream,
  note:'起转 0.30 秒，满速每秒 30 发。升温时散布加大，过热后停转 '+(stream.pause/60).toFixed(2)+' 秒。'}}
export const weaponNote=(gun:Gun)=>'E8 · '+guns[gun].note
export const pointsByCard:Record<Special,number>={standard:39,swift:32,horizon:41,nova:39,twin:24,comet:58}
export const runs:typeof motors={
  ...motors,standard:{...motors.standard,turn:.0082,lead:.45,hold:37},
  comet:{...motors.comet,turn:.0072},horizon:{...motors.horizon,turn:.0039,lead:.575,hold:22}
}
const descriptions:Partial<Record<Special,string>>={
  standard:'中距通用。迎头时对方若早早转向，末段容易追不上。尾追时更稳。',
  comet:'两格重弹，适合追击航线稳定的目标。迎头急转的修正余量小，离架后卸重。',
  swift:'离架后 0.10 秒就能大幅转向，近距交会和反打占优。持续急转耗速快。'
}
function card(id:Special){
  return {...cards[id],note:descriptions[id]??cards[id].note,damage:pointsByCard[id],cycle:railTicks}
}
export const missiles={...cards,standard:card('standard'),swift:card('swift'),horizon:card('horizon'),
  nova:card('nova'),twin:card('twin'),comet:card('comet')}
