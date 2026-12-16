import {gunAim,aimModes,phases} from './gun-aim.mjs'
import {readFile} from 'node:fs/promises'
import {bot,sense,step,create,skyDist,HZ,BRAIN} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {compile} from '../src/brain.ts'
import {arenaIds,gunIds,missileIds,fromLink} from '../src/catalog.ts'
const [a='examples/pilot.js',b='hunter',count='12',...flags]=process.argv.slice(2)
const settings=new URLSearchParams()
const supported={aim:aimModes,map:arenaIds,jet:jetIds,red_jet:jetIds,gun:gunIds,missile:missileIds,red_gun:gunIds,red_missile:missileIds,physics:['realistic','classic']}
for(const flag of flags){
  const [key,value]=flag.replace(/^--/,'').split('=')
  if(!Object.hasOwn(supported,key)||!supported[key].includes(value))throw Error('地图、机型或挂载选项无效 '+flag)
  settings.set(key,value)
}
if(!settings.has('physics'))settings.set('physics','realistic')
const setup=fromLink(settings)
const wins=[0,0,0],crashes=[0,0],n=Number(count)
let timeouts=0
if(!Number.isInteger(n)||n<1||n>10000) throw Error('对局数应在 1 到 10000 之间')
async function load(name){
  if(['rookie','hunter','ace'].includes(name))
    return ()=>({tick:v=>bot(v,name),dispose(){}})
  const src=await readFile(name,'utf8')
  return ()=>compile(src)
}
const rawStats=new Map()
function statOf(id){
  let entry=rawStats.get(id)
  if(!entry){
    entry={fired:0,hits:0,decoyed:0,timeoutOrLost:0,terrainLost:0,inFlightAtEnd:0,engageDistSum:0,hitDistSum:0}
    rawStats.set(id,entry)
  }
  return entry
}
statOf(setup.blue.missile)
statOf(setup.red.missile)
const players=await Promise.all([a,b].map(load))
const aimMode=settings.get('aim')
const gunStats=aimMode?[0,1].map(()=>({shots:0,hits:0,dmg:0,blank:0})):undefined
let total=0
for(let j=0;j<n;j++){
 // Alternate starting positions, keeping each kit attached to its program.
 const config=j%2?{...setup,blue:setup.red,red:setup.blue}:setup
 const s=create(false,Math.floor(j/2),config),p=await Promise.all(players.map(f=>f()))
 if(j%2)p.reverse()
 const inFlight=new Map()
 const aim=aimMode&&[0,1].map(i=>gunAim(aimMode,(s.seed+i*phases/2)%phases))
 const life=[100,100],hits=[0,0],rockets=[0,0]
 try{
   let actions
   while(s.winner===null){
     if(s.tick%BRAIN===0)actions=p.map((brain,i)=>{
       const obs=sense(s,i),cmd=brain.tick(obs)
       return aim?aim[i](obs,cmd):cmd
     })
     step(s,actions)
     // As in lethality.mjs, credit simultaneous damage to the missile.
     if(gunStats)for(let i=0;i<2;i++){
       const a=s.p[i],remaining=s.p[1-i].life
       if(a.hits>hits[i]&&a.rocketHits===rockets[i])gunStats[i^(j%2)].dmg+=life[1-i]-remaining
       life[1-i]=remaining;hits[i]=a.hits;rockets[i]=a.rocketHits
     }
     const alive=new Set()
     for(const item of s.projectiles){
       if(item.kind!=='chaser')continue
       alive.add(item.id)
       const tracked=inFlight.get(item.id)
       if(!tracked){
         const missile=s.p[item.owner].missile
         const launchDist=skyDist(s.p[item.owner],s.p[1-item.owner])
         inFlight.set(item.id,{missile,launchDist,lured:item.lured})
         const st=statOf(missile)
         st.fired++
         st.engageDistSum+=launchDist
       }else if(item.lured){
         tracked.lured=true
       }
     }
     for(const [id,info] of inFlight){
       if(alive.has(id))continue
       const st=statOf(info.missile)
       const contact=s.contacts.find(c=>c.id===id)
       if(contact&&(contact.surface==='body'||contact.surface==='wing'||contact.surface==='tail')){
         st.hits++
         st.hitDistSum+=info.launchDist
       }else if(contact&&(contact.surface==='ground'||contact.surface==='water'||contact.surface==='building')){
         st.timeoutOrLost++
         st.terrainLost++
       }else if(info.lured){
         st.decoyed++
       }else{
         st.timeoutOrLost++
       }
       inFlight.delete(id)
     }
   }
   for(const info of inFlight.values()){
     const st=statOf(info.missile)
     st.timeoutOrLost++
     st.inFlightAtEnd++
   }
 }finally{p.forEach(x=>x.dispose())}
 if(gunStats)for(let i=0;i<2;i++){
   const g=gunStats[i^(j%2)],a=s.p[i]
   g.shots+=a.shots;g.hits+=a.hits
   if(!a.hits)g.blank++
 }
 total+=s.tick
 wins[s.winner===2?2:(s.winner^(j%2))]++
 if(s.p[0].crashed)crashes[j%2]++
 if(s.p[1].crashed)crashes[1-(j%2)]++
 if(s.reason==='时间结束')timeouts++
}
const missileStats={}
for(const id of missileIds){
  const st=rawStats.get(id)
  if(!st)continue
  missileStats[id]={
    fired:st.fired,
    hits:st.hits,
    hitRate:st.fired?+(100*st.hits/st.fired).toFixed(1):0,
    decoyed:st.decoyed,
    timeoutOrLost:st.timeoutOrLost,
    meanEngageDistance:st.fired?+(st.engageDistSum/st.fired).toFixed(1):0,
    meanHitDistance:st.hits?+(st.hitDistSum/st.hits).toFixed(1):0
  }
}
console.log(JSON.stringify({players:[a,b],physics:setup.physics??'classic',setup,rounds:n,wins:wins.slice(0,2),draws:wins[2],crashes,timeouts,meanTimeSeconds:+(total/HZ/n).toFixed(2),missileStats,gunStats},null,2))
