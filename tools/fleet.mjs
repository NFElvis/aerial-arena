import {create,step,bot,sense,HZ,BRAIN,LIMIT} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {readout} from '../src/ratings.ts'

// Every pair flies the same conditions from each side with matching
// controllers. This compares the stock AI in each chassis, not human skill.
const rows=Object.fromEntries(jetIds.map(jet=>[jet,{flights:0,wins:0,ties:0,crashes:0}]))
const matches=[]
const seeds=Number(process.argv[2]||3)
const first=Number(process.argv[3]??1237)
if(!Number.isInteger(seeds)||seeds<1||seeds>30)throw Error('请选择 1 至 30 组开局')
if(!Number.isSafeInteger(first)||first<0||first+seeds>0x100000000)throw Error('开局编号需在 0 至 4294967295 之间')
for(const map of arenaIds)for(let n=0;n<seeds;n++){
  for(const blue of jetIds)for(const red of jetIds){
    if(red===blue)continue
    const seed=first+n,skill=['hunter','ace','rookie'][n%3]
    const s=create(false,seed,{map,blue:{jet:blue},red:{jet:red}})
    let controls
    while(s.winner===null){
      if(s.tick%BRAIN===0)controls=[bot(sense(s,0),skill),bot(sense(s,1),skill)]
      step(s,controls)
    }
    if(!s.p.every(a=>Number.isFinite(a.speed+a.x+a.y+a.z+a.life)))throw Error('invalid pose')
    matches.push({blue,red,map,seed,skill,t:s.tick,impact:s.p.some(a=>a.crashed)})
    for(const [i,a] of s.p.entries()){
      const stats=rows[a.jet]
      stats.flights++
      if(s.winner===2)stats.ties++
      if(s.winner===i)stats.wins++
      if(a.crashed)stats.crashes++
    }
  }
}
console.table(Object.fromEntries(jetIds.map(id=>[id,Object.fromEntries(readout(id).map(k=>[k.label,k.value]))])))
console.table(rows)
console.table(arenaIds.map(map=>{
  const subset=matches.filter(m=>m.map===map)
  return {map,matches:subset.length,crashes:subset.filter(m=>m.impact).length,
    limit:subset.filter(m=>m.t===LIMIT).length,meanSeconds:+(subset.reduce((v,m)=>v+m.t,0)/HZ/subset.length).toFixed(2)}
}))
