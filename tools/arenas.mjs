// Same pair of pilots, starting seeds and matching gear on every course.
// Cycle the two lists independently to spread similar kits over different seeds.
import {arenaIds,gunIds,missileIds,capacity} from '../src/catalog.ts'
import {bot,sense,create,step,HZ,BRAIN,LIMIT} from '../src/core.ts'

const kits=[]
for (let g=0;g<gunIds.length;g++){
  for (let m=0;m<missileIds.length;m++){
    const i=kits.length
    kits.push({gun:gunIds[(g+m)%gunIds.length],missile:missileIds[i%missileIds.length]})
  }
}

const results=arenaIds.map(map=>{
  let crashes=0,limit=0,ticks=0,rockets=0,early=0
  for(const [i,blue] of kits.entries()){
    const s=create(false,1237+i,{map,blue})
    let commands
    while(s.winner===null){
      if(s.tick%BRAIN===0)commands=[bot(sense(s,0),'hunter'),bot(sense(s,1),'ace')]
      step(s,commands)
    }
    if(s.p.some(p=>p.crashed))crashes++
    if(s.tick===LIMIT)limit++
    if(s.tick<12*HZ)early++
    ticks+=s.tick
    for(const a of s.p)rockets+=capacity(a.gun)-a.rockets
  }
  return {map,games:kits.length,crashes,limit,early,rockets,meanSeconds:+(ticks/HZ/kits.length).toFixed(2)}
})
console.table(results)
