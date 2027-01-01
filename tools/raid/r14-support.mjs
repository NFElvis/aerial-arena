// Find actual pursuits. The sampler may inspect the world to label a case.
// In both forks each pilot receives only the normal public observations.
import {buildEngine,loadEngine} from './train.mjs'
const {createRaid,stepRaid}=await loadEngine(await buildEngine())
const start=Number(process.argv[2]??82201),count=Number(process.argv[3]??4)
const side=()=>Array.from({length:2},()=>({jet:'falcon',gun:'classic',missile:'standard',pack:'MMMMSSLB'}))
const cases=[]
function fork(initial,caller,guard,enemy,ask){
 const s=structuredClone(initial),a=s.p[caller],b=s.p[guard],e=s.p[enemy]
 const before=[a.life,b.life,e.life],ticks=[]
 let radio=false,engaged=0,fire=0,hit=0
 const first=structuredClone(initial)
 stepRaid(first)
 const inputs=[]
 inputs[caller]={...first.actions[caller],...(ask?{request:'help'}:{})}
 for(let i=0;i<360&&!s.winner;i++){
   stepRaid(s,i?[]:inputs)
   if(s.comms[guard]?.tag?.startsWith('接应'))radio=true
   if(s.target[guard]===enemy&&e.life&&b.life)engaged++
   for(const t of s.events)if(t.actor===guard&&t.target===enemy){
     if(t.type==='hit')hit+=t.value
     if(t.type==='launch')fire++
   }
   if(i%6===0)ticks.push([b.x,b.y,b.z,s.target[guard]])
 }
 return {radio,engaged,hit,fire,damage:before[0]-a.life,cost:before[1]-b.life,ticks:JSON.stringify(ticks)}
}
function pursuit(s){
 for(const [caller,guard] of [[1,2],[0,3],[2,1],[3,0]]){
  const m=s.p[caller],b=s.p[guard]
  for(let j=0;j<s.p.length;j++){
   if(s.sides[j]===s.sides[caller]||s.target[j]!==caller)continue
   const e=s.p[j],dx=m.x-e.x,dy=m.y-e.y,dz=m.z-e.z
   const d=Math.hypot(dx,dy,dz)
   if(d<250||d>1600||Math.hypot(b.x-e.x,b.y-e.y,b.z-e.z)>2900)continue
   const toward=p=>(dx*p.vx+dy*p.vy+dz*p.vz)/d/Math.max(p.speed,1)
   if(toward(e)>.8&&toward(m)>.15)return [caller,guard,j]
  }
 }
}
for(const map of ['coast','canyon','fjord','city','caldera','pillars'])for(let seed=start;seed<start+count;seed++){
 const s=createRaid({seed,team:side(),rivals:side(),boss:'spar',limit:14400,map,rules:'R14'})
 while(!s.winner&&s.p.every(a=>a.life)){
  if(s.tick%6===0){
    const hit=pursuit(s)
    if(hit){
      const ref=fork(s,...hit,false),help=fork(s,...hit,true)
      const moved=ref.ticks!==help.ticks
      delete ref.ticks;delete help.ticks
      cases.push({seed,map,t:s.tick,hit,ref,help,moved})
      break
    }
  }
  stepRaid(s)
 }
}
const stats=which=>Object.fromEntries(['radio','engaged','hit','fire','damage','cost'].map(k=>[k,cases.reduce((sum,c)=>sum+Number(c[which][k]),0)]))
console.log(JSON.stringify({start,tries:count*6,cases:cases.length,moved:cases.filter(c=>c.moved).length,ref:stats('ref'),help:stats('help'),details:cases}))
