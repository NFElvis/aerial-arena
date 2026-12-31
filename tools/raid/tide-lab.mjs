// Replay the first genuine warning in each normal start. Fork before
// responding. Every branch flies normally and the boss can still cancel.
// Only actual damage caused by this volley is attributed to the trial.
import {writeFileSync,readFileSync,existsSync} from 'node:fs'
import {serialize,deserialize} from 'node:v8'
import {settings,buildEngine,loadEngine} from './train.mjs'
const e=await loadEngine(await buildEngine()),rows=[],count=Number(process.argv[3]??32)
const round=n=>Math.round(n*100)/100
const mean=(rows,f)=>round(rows.reduce((r,x)=>r+f(x),0)/Math.max(1,rows.length))
const names=['straight','turn','evade']
function trial(base,id,how){
 const s=structuredClone(base),jet=s.p[id],t=s.tick
 let shots=0,hits=0,dose=0,first,launched,flared,peak=0,assigned=0,alive=!!jet.life,low=false
 const times=[],steer=Math.abs(jet.bank)>.2?-Math.sign(jet.bank):id===2?-1:1
 let cmd
 while(!s.winner&&jet.life&&s.tick<t+420){
  const dt=s.tick-t,leg=dt>=24&&how!=='straight'
  if(!cmd||s.tick%6===0){
   const v=e.senseRaid(s,id)
   const unsafe=v.obstacleAhead||Math.min(v.clearance,jet.y-v.terrainAhead)<215+2*Math.max(0,-jet.vy)
   low||=unsafe
   const flare=leg&&how==='evade'&&jet.flares>0&&!jet.flareCD&&v.incomingTime!==null&&v.incomingTime<.67
   if(flare)flared??=dt
   cmd={thrust:leg?1:.68,boost:leg&&jet.speed<238,flare,
     right:unsafe?0:leg?steer:0,up:unsafe?1:leg?(jet.y>1480&&jet.vy>-45?-.28:.36)-jet.pitch:.04-jet.pitch}
  }
  const override=[];override[id]=cmd
  e.stepRaid(s,override)
  for(const q of s.projectiles)if(q.special==='salvo'&&q.born===s.tick){
   shots++;launched??=s.tick-t
   if(id===q.target)assigned++
  }
  for(const x of s.events)if(x.type==='hit'&&x.weapon==='salvo'&&x.target===id){
    hits++;dose+=x.value;first??=s.tick-t
    times.push([s.tick,x.value]);peak=Math.max(peak,times.reduce((acc,[at,d])=>acc+(s.tick-at<60?d:0),0))
    alive=jet.life>0
  }
 }
 return {shots,assigned,hits,dose,first,launched,peak,flared,shotDown:!alive,low}
}
const cache=process.argv[4]
const snapshots=cache&&existsSync(cache)?deserialize(readFileSync(cache)):new Map()
for(const rules of process.env.RULES?[process.env.RULES]:['R10','R11'])for(const boss of ['ace','elite']){
 const part=[]
 for(let seed=682301;seed<682301+count;seed++){
  const {config}=await settings(['--team','2','--boss',boss,'--rules',rules,'--seed',String(seed)])
  const key=rules+'-'+boss+'-'+seed
  const stored=snapshots.get(key)
  if(stored===null)continue
  const s=stored??e.createRaid(config)
  while(!s.winner&&s.tick<7200){
   if(!stored)e.stepRaid(s)
   const warning=s.events.find(x=>x.weapon==='salvo'&&x.type==='warning')
   if(!warning||!s.p[warning.target].life){
    if(stored)throw Error('快照没有有效预警')
    continue
   }
   if(cache)snapshots.set(key,s)
   const id=warning.target
   const data={seed,boss,rules,id,tick:s.tick,hp:s.p[id].life,charge:warning.value,flares:s.p[id].flares}
   for(const name of names)data[name]=trial(s,id,name)
   part.push(data);rows.push(data);break
  }
  if(cache&&!snapshots.has(key))snapshots.set(key,null)
 }
 if(cache)writeFileSync(cache,serialize(snapshots))
 for(const name of names){
  const r=part.map(x=>x[name]),hits=r.filter(x=>x.dose>0),withShot=r.filter(x=>x.assigned)
  console.log(rules,boss,name,r.length,'launched',withShot.length,'damaged',hits.length,'mean',mean(r,q=>q.dose),
    'earliest',hits.length?round(Math.min(...hits.map(x=>x.first))/60):'-','max1s',Math.max(0,...r.map(q=>q.peak)),'kills',r.filter(q=>q.shotDown).length)
 }
 writeFileSync(process.argv[2]??'.cache/lead11/tide.json',JSON.stringify({count,rows}))
}
