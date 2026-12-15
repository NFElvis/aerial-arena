// Count time, not the number of matches in which a speed was ever reached.
import {HZ,skyDist} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'
import {reviewStarts,round} from './encounters.mjs'

export class SpeedTime{
  counts=[]
  n=0
  sum=0
  add(kmh){
    const k=Math.floor(kmh)
    this.counts[k]=(this.counts[k]??0)+1
    this.n++
    this.sum+=kmh
  }
  summarize(){
    if(!this.n)return null
    const bands={},prefix=[0]
    for(let k=0;k<this.counts.length;k++){
      const count=this.counts[k]??0
      prefix.push(prefix[k]+count)
      const band=k-k%50
      if(count)bands[band]=(bands[band]??0)+count
    }
    const percentile=q=>prefix.findIndex(n=>n>=this.n*q)-1
    const best=width=>{
      let start=0,n=0
      for(let i=0;i<prefix.length;i++){
        const count=(prefix[i+width]??this.n)-prefix[i]
        if(count>n){start=i;n=count}
      }
      return {start,end:start+width,n}
    }
    return {n:this.n,mean:+(this.sum/this.n).toFixed(2),
      p10:percentile(.1),p25:percentile(.25),median:percentile(.5),p75:percentile(.75),p90:percentile(.9),
      densest100:best(100),densest200:best(200),bands}
  }
}

export function measureSpeeds(seeds=reviewStarts.flatMap(k=>[k,k+1,k+2,k+3,k+4]),maps=arenaIds){
  const samples={all:new SpeedTime(),opening:new SpeedTime(),later:new SpeedTime(),close:new SpeedTime(),
    hunter:new SpeedTime(),ace:new SpeedTime(),...Object.fromEntries(maps.map(k=>[k,new SpeedTime()]))}
  const results=[]
  for(const map of maps)for(const seed of seeds)for(const swap of [0,1]){
    const seats=swap?[samples.ace,samples.hunter]:[samples.hunter,samples.ace]
    results.push(round(map,'falcon','falcon',seed,swap,s=>{
      const opening=s.tick<15*HZ
      const near=!opening&&skyDist(...s.p)<1900
      for(let i=0;i<2;i++){
        const kmh=s.p[i].speed*3.6
        samples.all.add(kmh)
        samples[map].add(kmh)
        seats[i].add(kmh)
        ;(opening?samples.opening:samples.later).add(kmh)
        if(near)samples.close.add(kmh)
      }
    }))
  }
  const ticks=results.reduce((sum,r)=>sum+r.ticks,0)
  if(samples.all.n!==2*ticks)throw Error('Incomplete sample')
  const summary=Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,v.summarize()]))
  return {report:{matches:results.length,ticks,hz:HZ,seeds,maps,summary},results}
}

if(import.meta.main){
  const {report,results}=measureSpeeds()
  if(process.argv.includes('--raw'))console.log(JSON.stringify({report,results}))
  else if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2))
  else{
    console.log(report.matches+' matches, '+report.ticks+' ticks at '+report.hz+' Hz')
    console.table(Object.fromEntries(Object.entries(report.summary).map(([k,{n,mean,p10,median,p90}])=>
      [k,{n,mean,p10,median,p90}])))
    console.log(report.summary.all)
  }
}
