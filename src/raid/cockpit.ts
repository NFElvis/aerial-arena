import {closingTraffic,cockpitIndicators} from '../cockpitAlerts.ts'
import type {Match} from '../core.ts'
import {missiles} from '../e8/weapons.ts'
import type {Raid} from './types.ts'

// Adapt only what the original two-plane warning instruments can sense.
// A pilot may be locked by a different aircraft than the one being
// pursued. Never copy a wingman's lock, incoming track or closest range.
export function raidIndicators(s:Raid,id:number){
  const a=s.p[id]
  const enemy=(i:number)=>s.sides?s.sides[i]!==s.sides[id]:(i===0)!==(id===0)
  const locked=s.p.find((p,i)=>p.life>0&&enemy(i)&&s.target[i]===id&&p.rockets>0&&p.lock>=missiles[p.missile].lock)
  const contact=locked??s.p[s.target[id]]
  const other={...contact,lock:locked?.lock??0,nearest:-1}
  const pair:Match={p:[a,other],free:false,tick:s.tick,sight:null,clarity:1,
    winner:null,reason:'',seed:s.config.seed,projectiles:[],contacts:[]}
  for(const q of s.projectiles){
    if(q.kind!=='chaser'||q.target!==id||q.passed||!enemy(q.owner))continue
    pair.projectiles.push({...q,owner:1,born:q.born+(q.ignite??0)})
    const d=Math.hypot(q.x-a.x,q.y-a.y,q.z-a.z)
    if(other.nearest<0||d<other.nearest)other.nearest=d
  }
  const lamps=cockpitIndicators(pair,0)
  lamps.traffic||=s.p.some(p=>p!==a&&p!==contact&&closingTraffic(a,p))
  return lamps
}
