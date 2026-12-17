// Public pilot sources run in the same QuickJS VM as tools/duel.mjs.
// Only the referee and the post-match recorder can see both planes.
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {compile} from '../../src/brain.ts'
import {arenaIds,matchSetup} from '../../src/catalog.ts'
import {BRAIN,HZ,angle,bot,create,sense,skyDist,step} from '../../src/core.ts'
import {difficulties} from '../../src/exhibition.ts'
import {ground} from '../../src/terrain.ts'

export const tiers=[...difficulties]
export const probes=['coward','ram','sweep','ceiling','loop','circus','peace','mirror']
export const aces=['falcon','orca','raven','volt','wisp']
export const aceRef='4e46466bb5dca17a9fc66e04bac64d34473cf176'
export function sources(ref=aceRef){
  const scripts={}
  for(const id of probes)scripts[id]=readFileSync(new URL('../../examples/probes/'+id+'.pilot.js',import.meta.url),'utf8')
  if(ref!=='none'){
    for(const id of aces){
      const path='examples/aces/'+id+'.pilot.js'
      scripts[id]=ref==='files'?readFileSync(path,'utf8'):
        execFileSync('git',['show',ref+':'+path],{encoding:'utf8'})
    }
  }
  return scripts
}

// A block fixes map, opening and both kits for all comparisons. For a
// built-in mirror count the two perspectives of ONE physical match.
export function schedule(n,ids,offset=0,rivals=tiers){
  const jobs=[]
  for(let round=offset;round<offset+n;round++){
    for(const [i,map] of arenaIds.entries()){
      // Mix the index so consecutive blocks do not track the spawn sine.
      let seed=round*arenaIds.length+i+1
      seed=Math.imul(seed^(seed>>>16),0x7feb352d)
      seed=Math.imul(seed^(seed>>>15),0x846ca68b)
      seed=(seed^(seed>>>16))>>>0
      for(const blue of ids)for(const red of rivals){
        jobs.push({round,map,seed,blue,red})
        if(!rivals.includes(blue))jobs.push({round,map,seed,blue:red,red:blue})
      }
    }
  }
  return jobs
}

// One row per complete second. Integrate angular travel before downsampling,
// otherwise the return to level at the end of a roll erases the roll.
function recorder(p){
  const seconds=[]
  let yaw=p.yaw,turn=0,roll=0,flaps=0,boost=0,assist=0,shots=p.shots,stock=p.rockets
  return {
    seconds,
    tick(t,range){
      turn+=Math.abs(angle(yaw-p.yaw))
      yaw=p.yaw
      roll+=Math.abs(p.rollVelocity)
      flaps+=p.flapPosition
      boost+=Number(p.boosting)
      assist+=Number(p.lowAssist)
      if(t%HZ)return
      seconds.push({
        height:p.y,clearance:p.y-ground(p.x,p.z,p.map),speed:p.speed,range,turn,
        roll:roll/HZ,climb:Math.abs(p.vy),bank:Math.abs(p.bank),
        shots:p.shots-shots,launch:stock-p.rockets,flaps:flaps/HZ,boost:boost/HZ,
        throttle:p.throttle,assist:assist/HZ
      })
      shots=p.shots
      stock=p.rockets
      turn=roll=flaps=boost=assist=0
    }
  }
}
export function summarize(seconds){
  const mean=f=>seconds.reduce((s,v)=>s+f(v),0)/seconds.length
  const values={}
  for(const key of Object.keys(seconds[0])){
    const avg=values[key]=mean(x=>x[key])
    values[key+'SD']=Math.sqrt(mean(x=>(x[key]-avg)**2))
  }
  values.low=mean(x=>+(x.clearance<150))
  values.high=mean(x=>+(x.height>4100))
  values.burst=mean(x=>+(x.shots>0))
  values.inverted=mean(x=>+(x.bank>Math.PI/2))
  return values
}

export async function play(job,scripts,kit={},observe){
  const {blue,red,map,seed}=job
  if(!Number.isSafeInteger(seed)||seed<0)throw Error("开局编号须为非负整数")
  const setup=matchSetup(new URLSearchParams({map,...kit,physics:'realistic'}))
  const s=create(false,seed,setup),[a,b]=s.p
  const brains=[],tracks=s.p.map(recorder),taken=[0,0],impact=[0,0]
  let actions,last=0,contact=false,nearest=Infinity
  try{
    for(const name of [blue,red]){
      if(tiers.includes(name))brains.push({tick:v=>bot(v,name)})
      else brains.push(await compile(scripts[name]))
    }
    observe?.(s)
    while(s.winner===null){
      if(s.tick%BRAIN===0)actions=brains.map((brain,i)=>brain.tick(sense(s,i)))
      const left=a.life,right=b.life
      step(s,actions)
      const range=skyDist(a,b)
      nearest=Math.min(nearest,range)
      tracks[0].tick(s.tick,range)
      tracks[1].tick(s.tick,range)
      const bump=s.collision?.tick===s.tick
      if(bump)contact=true
      if(left+right>a.life+b.life){
        last=s.tick
        for(const [i,before] of [left,right].entries()){
          // The engine resolves contact, then terrain, then projectiles.
          const loss=bump?s.collision.loss[i]:0
          impact[i]+=loss
          if(!s.p[i].crashed)taken[i]+=before-s.p[i].life-loss
        }
      }
      observe?.(s)
    }
  }finally{
    for(const brain of brains)brain.dispose?.()
  }
  return {...job,tick:s.tick,winner:s.winner,reason:s.reason,contact,nearest,last,
    planes:s.p.map((p,i)=>({life:p.life,crash:p.crashed,taken:taken[i],impact:impact[i],
      shots:p.shots,features:summarize(tracks[i].seconds)}))}
}
