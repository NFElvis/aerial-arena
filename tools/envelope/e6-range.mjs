// Controlled game flights. No teleportation after the initial setup.
// A launch command reaches the same lock logic as a player pressing Space.
import {writeFile} from 'node:fs/promises'
import {matchSetup} from '../../src/catalog.ts'
import {specials} from '../../src/payload.ts'
import {drone,setRange} from '../../src/e6/range.ts'
import {e6Step as fly} from './physical.mjs'
import {runs,missiles,pointsByCard} from '../../src/e6/weapons.ts'

export function practice(missile,drill,gun='classic',jet='falcon',pack){
  const config=matchSetup(new URLSearchParams({missile,gun,jet,...(pack?{pack}:{})}))
  config.red={jet:'falcon',gun:'classic',missile:'standard',pack:'--------'}
  const s=fly.create(false,92,config)
  setRange(s,drill,fly.trim)
  return s
}
export function exercise(id,drill,trigger=60,flare=0){
  const s=practice(id,drill)
  const [a,b]=s.p
  let ignition=null,firstTurn=null,firstHit=null,peak=0,released=0,closest=null
  let acquired=null,direct=0,glances=0
  const samples=[]
  for(let i=1;i<=490&&s.winner===null;i++){
    fly(s,[{lever:.26,missile:i===trigger},{...drone(drill,i-1),flare:i===flare}])
    if(a.lock===missiles[id].lock&&acquired===null)acquired=i
    for(const p of s.projectiles){
      if(p.owner!==0||p.kind!=='chaser')continue
      if(p.born===s.tick)released++
      const age=s.tick-p.born
      if(p.engineOn&&ignition===null)ignition=age
      if(p.arc>0&&firstTurn===null)firstTurn=age
      if(!p.passed){
        peak=Math.max(peak,p.pace*60)
        closest=Math.min(closest??Infinity,p.closest)
      }
      if(p.beat===1&&age%12===0)samples.push({age,speed:+(p.pace*60).toFixed(1),lit:p.engineOn})
    }
    for(const c of s.contacts)if(c.card&&c.part){
      firstHit??=s.tick-trigger
      if(c.splash)glances++
      else direct++
    }
    if(i>=trigger&&!a.flight)break
  }
  return {drill,trigger,acquired,released,ignition,firstTurn,firstHit,peak:Math.round(peak),direct,glances,
    loss:100-b.life,closest:closest===null?null:+closest.toFixed(2),samples}
}
export function report(){
  const trials=specials.map(id=>({id,points:pointsByCard[id],flight:runs[id],
    trail:exercise(id,'trail'),cross:exercise(id,'cross'),far:exercise(id,'far')}))
  return {revision:fly.revision,hz:60,trials}
}
if(import.meta.main){
  const result=report()
  console.table(result.trials.map(r=>({id:r.id,lock:r.trail.acquired,lit:r.trail.ignition,
    turn:r.cross.firstTurn,trail:r.trail.loss,cross:r.cross.loss,far:r.far.loss,travel:r.far.firstHit})))
  if(process.argv.includes('--write'))await writeFile('docs/reports/e6-range.json',JSON.stringify(result,null,2)+'\n')
}
