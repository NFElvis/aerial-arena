// The fixed-throttle control changes only blue's requested lever position.
// Match code, pilots, sampling, spawns and the opposing seat are unchanged.
import {HZ,BRAIN,angle,skyDist,LIMIT} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'
import {reviewStarts,round} from './encounters.mjs'

function record(map,seed,swap,full){
  let sum=0,lever=0,high=0,top=0,after=0,fast=0,slow=0,peak=0,requests={}
  const history=[]
  let prev=[0,0],turn=[0,0],orbit=0
  const game=round(map,'falcon','falcon',seed,swap,(s,c)=>{
    if(full)c[0].thrust=1
    const a=s.p[0],v=a.speed*3.6
    sum+=v;lever+=(1+c[0].thrust)*50
    if(c[0].thrust===1)top++
    if(v>=900)high++
    peak=Math.max(peak,v)
    if(s.tick>=HZ*15){
      after++
      if(v>=900)fast++
      if(v<650)slow++
    }
    const key=+(50*(1+c[0].thrust)).toFixed(1)
    requests[key]=(requests[key]??0)+1
    if(s.tick%BRAIN)return
    for(let j=0;j<2;j++){
      const p=s.p[j],heading=Math.atan2(p.vx,-p.vz)
      if(s.tick)turn[j]+=angle(heading-prev[j])
      prev[j]=heading
    }
    // Count complete 25 s windows of close, same-way curvature, even if
    // the duel later resolves. Damage anywhere in that window disqualifies it.
    const index=s.tick/BRAIN%(25*HZ/BRAIN)
    const old=history[index],life=a.life+s.p[1].life
    const near=skyDist(...s.p)<2200
    if(old&&life===old.life&&near&&old.near){
      const x=turn[0]-old.x,y=turn[1]-old.y
      if(x*y>0&&Math.min(Math.abs(x),Math.abs(y))>=2*Math.PI)orbit++
    }
    history[index]={x:turn[0],y:turn[1],life,near}
  })
  return {...game,full,sum,lever,high,top,after,fast,slow,peak,requests,orbit}
}

export function summarize(rows){
  const sum=fn=>rows.reduce((a,r)=>a+Number(fn(r)),0)
  const ticks=sum(r=>r.ticks),n=rows.length,after=sum(r=>r.after)
  const fmt=v=>+v.toFixed(2)
  const requests={}
  for(const r of rows)for(const [key,v] of Object.entries(r.requests))requests[key]=(requests[key]??0)+v
  for(const k in requests)requests[k]=fmt(100*requests[k]/ticks)
  return {n,seconds:fmt(ticks/n/HZ),meanKmh:fmt(sum(r=>r.sum)/ticks),lever:fmt(sum(r=>r.lever)/ticks),
    fullPct:fmt(100*sum(r=>r.top)/ticks),over900:fmt(100*sum(r=>r.high)/ticks),
    laterOver900:fmt(100*sum(r=>r.fast)/after),laterUnder650:fmt(100*sum(r=>r.slow)/after),
    timeouts:sum(r=>r.ticks===LIMIT),quiet60:sum(r=>r.ticks===LIMIT&&r.quiet>=60),
    same60:sum(r=>r.sameTurn60),orbits:sum(r=>r.orbit>0),orbitWindows:sum(r=>r.orbit),
    crash:sum(r=>r.crash),short:sum(r=>r.ticks<30*HZ),lateSwing:sum(r=>r.lateSwing),requests}
}
if(import.meta.main){
  const maps=arenaIds.filter(map=>!process.argv.includes('--map')||map===process.argv[process.argv.indexOf('--map')+1])
  const full=process.argv.includes('--full'),review=process.argv.includes('--review')
  const starts=review?reviewStarts:[0,5]
  const rows=[]
  for(const first of starts)for(const map of maps)for(let i=0;i<5;i++)for(const swap of [0,1])
    rows.push(record(map,first+i,swap,full))
  console.log(JSON.stringify(process.argv.includes('--raw')?rows:summarize(rows)))
}
