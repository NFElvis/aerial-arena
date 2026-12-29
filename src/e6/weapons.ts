import {guns as oldGuns,missiles as oldCards,type Gun,type Missile} from '../catalog.ts'
import {activeCount,isSpecial,type Special} from '../payload.ts'
import type {Plane} from '../core.ts'
export {isE6} from './revision.ts'
export * from '../catalog.ts'

// One clock for players and programs. Figures are game tuning, at 60 Hz.
export const laser={dps:40,ticks:150,pause:120}
export const podPause=34,spinTicks=18,railTicks=100
export const guns:typeof oldGuns={
  ...oldGuns,
  classic:{...oldGuns.classic,beat:4,note:'每秒 15 发，弹道集中。中距跟瞄，点射修正提前量。'},
  heavy:{...oldGuns.heavy,beat:44,damage:16,note:'首发立即打出，每 0.73 秒一发。弹速较慢，适合预判交会点。'},
  stream:{...oldGuns.stream,damage:2,note:'起转需 0.30 秒，满速每秒 30 发。连射会积热、扩大散布，适合近身短扫。'},
  pod:{...oldGuns.pod,damage:2,note:'每轮三对，430 米交汇。受挂重和阻力影响，短暂补火后需要间歇。'},
  laser:{...oldGuns.laser,tag:'持续激光',note:'按住连续照射，直接跟住机身。距离越远效果越弱，双岚仍需提前瞄准。松手散热，过热后暂停 2 秒。'}
}
export const weaponNote=(gun:Gun)=>'E6 · '+guns[gun].note
export const pointsByCard={standard:44,swift:32,horizon:46,nova:39,twin:28,comet:72}
export const grazePoints=22,novaRadius=18

// Phases are measured from separation, not trigger press. Speeds are
// game metres per tick. 'full' is the end of the steering ramp. After
// burnout the same drag that limits powered flight continues to act.
type Motor={
  ignition:number,guide:number,full:number,pace:number,rise:number,burn:number,
  turn:number,lead:number,drag:number,induced:number,hold:number,ticks:number
}
export const runs:Record<Special,Motor>={
  standard:{ignition:5,guide:7,full:21,pace:16,rise:38,burn:105,turn:.0105,lead:.48,drag:.0019,induced:.003,hold:32,ticks:280},
  swift:   {ignition:1,guide:2,full:6,pace:13.6,rise:18,burn:55,turn:.016,lead:.56,drag:.0049,induced:.009,hold:31,ticks:222},
  horizon: {ignition:29,guide:40,full:72,pace:23,rise:62,burn:177,turn:.0042,lead:.63,drag:.0011,induced:.002,hold:24,ticks:350},
  nova:    {ignition:4,guide:9,full:26,pace:12.3,rise:31,burn:94,turn:.0093,lead:.28,drag:.0023,induced:.004,hold:40,ticks:292},
  twin:    {ignition:3,guide:5,full:15,pace:14.8,rise:26,burn:70,turn:.0122,lead:.42,drag:.0038,induced:.005,hold:26,ticks:242},
  comet:   {ignition:12,guide:16,full:37,pace:18.5,rise:44,burn:146,turn:.0088,lead:.66,drag:.0014,induced:.003,hold:24,ticks:300}
}
const notes:Record<Special,string>={
  standard:'离架后很快进入稳定追踪，中段仍有动力。适合中距截击和追尾。',
  swift:'离架后 0.10 秒即可大幅转向。燃烧短，急转耗速快，适合近距横穿和反打。',
  horizon:'无预热和最低射程。先滑行，约半秒后点火，随后逐渐转向。远段快，近距横穿容易错过。',
  nova:'速度较慢，转弯有限。贴近掠过时可近炸，地形会挡住破片。正中只计直接命中。',
  twin:'左右两枚同时离架，各自追踪和结算。轻弹转弯快，远段容易减速，占两格。',
  comet:'重弹需要时间加速，转弯半径大，直线追击保速好。离架后卸去两格挂重。'
}
function card(id:Special){
  return {...oldCards[id],note:notes[id],damage:pointsByCard[id],cycle:railTicks,lock:36,flight:runs[id].ticks}
}
export const missiles={...oldCards,
  standard:card('standard'),swift:card('swift'),horizon:card('horizon'),
  nova:card('nova'),twin:{...card('twin'),tag:'双轨齐射'},comet:card('comet')}
export const minimumRange=(_id:Missile)=>0
export const rangeStatus=(id:Missile,d:number):number=>d>missiles[id].range?1:0
export const channelWidth=(id:Missile)=>id==='swift'?.57:id==='horizon'?.27:id==='comet'?.30:.358
export const readyIn=(a:Plane)=>a.recycle
export const canBegin=(a:Plane)=>!a.salvo&&!a.recycle&&a.rockets>=missiles[a.missile].cost&&
  (!a.stock||!isSpecial(a.missile)||activeCount(a.stock,a.missile)>0)
