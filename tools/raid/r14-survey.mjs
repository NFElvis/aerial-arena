import {buildEngine,loadEngine} from './train.mjs'
const {createRaid,stepRaid}=await loadEngine(await buildEngine())
const size=Number(process.argv[2]??2),rules=process.argv[3]??'R14',start=Number(process.argv[4]??51001)
const maps=['coast','canyon','fjord','city','caldera','pillars']
const side=n=>Array.from({length:n},()=>({jet:'falcon',gun:'classic',missile:'standard',pack:'MMMMSSLB'}))
const out=[]
if(![1,2,3].includes(size)||!['R13','R14'].includes(rules)||!Number.isSafeInteger(start))throw Error('需要 1–3 架、R13 或 R14、整数开局号')
const n=size
for(const map of maps)for(let seed=start;seed<start+8;seed++){
 const s=createRaid({seed,team:side(n),rivals:side(n),boss:'spar',limit:14400,map,rules})
 let friendly=0,switches=0,firstHit=0,orders=0,radio=0
 const deaths=[],hits=[],toggles=s.p.map(()=>[])
 while(!s.winner){
   stepRaid(s)
   for(const a of s.events) {
     const {type,tick,actor,target,weapon,detail}=a
     if(type==='hit'&&s.sides[target]===s.sides[actor])friendly+=a.value??0
     if(type==='hit'&&s.sides[target]!==s.sides[actor]){firstHit||=tick;hits.push([tick,actor,target,weapon])}
     if(type==='switch'){switches++;toggles[actor].push([tick,target])}
     if(type==='radio')radio++
     if(type==='order')orders++
     if(type==='kill'||type==='crash'){
       const contributors=new Set(hits.filter(h=>h[2]===target&&tick-h[0]<=8*60).map(h=>h[1])).size
       deaths.push({tick,actor,target,side:s.sides[target],cause:type==='crash'?detail:weapon,crash:type==='crash',contributors})
     }
   }
 }
 const cutoff=deaths[0]?.tick||s.tick
 const togglesEarly=toggles.flatMap(row=>row.filter(a=>a[0]<cutoff))
 const backEarly=toggles.flatMap(row=>row.filter((a,i)=>a[0]<cutoff&&i>=2&&row[i-2][1]===a[1]&&a[0]-row[i-1][0]<=60))
 const winner=s.winner==='team'?1:s.winner==='boss'?0:2
 out.push({n,map,seed,winner,len:s.tick,firstHit,orders,radio,friendly,deaths,switches,early:togglesEarly.length,backs:backEarly.length})
}
function median(values){
 const a=values.filter(Number.isFinite).sort((x,y)=>x-y)
 if(!a.length)return null
 return (a[Math.floor(a.length/2)]+a[Math.ceil(a.length/2)-1])/2
}
function summary(d){
 const seconds=f=>{
   const m=median(d.map(f))
   return m===null?null:Number((m/60).toFixed(1))
 }
 const deaths=d.flatMap(x=>x.deaths)
 const first=d.filter(x=>x.deaths.length&&x.deaths[0].tick!==x.deaths[1]?.tick&&x.winner!==2)
 const armed=first.filter(x=>!x.deaths[0].crash)
 return {
   games:d.length,blue:d.filter(x=>x.winner===1).length,red:d.filter(x=>x.winner===0).length,
   time:d.filter(x=>x.len>=14400).length,
   medLen:seconds(x=>x.len),first:seconds(x=>x.firstHit||NaN),
   loss:seconds(x=>x.deaths[0]?.tick),after:seconds(x=>x.len-x.deaths[0]?.tick),
   down:first.length,comeback:first.filter(x=>x.deaths[0].side===x.winner).length,
   noCrashFirst:armed.length,come2:armed.filter(x=>x.deaths[0].side===x.winner).length,
   fastTrade:armed.filter(x=>x.deaths[1]&&x.deaths[1].tick-x.deaths[0].tick<=300&&x.deaths[1].side!==x.deaths[0].side).length,
   crashes:deaths.filter(x=>x.crash).length,crashFirst:first.filter(x=>x.deaths[0].crash).length,
   counts:deaths.reduce((a,x)=>{a[x.cause]=1+(a[x.cause]??0);return a},{}),
   deathTotal:deaths.length,combine:deaths.filter(x=>x.contributors>=2&&!x.crash).length,
   multiFirst:armed.filter(x=>x.deaths[0].contributors>=2).length,
   orders:d.filter(x=>x.orders).length,radio:d.filter(x=>x.radio).length,
   switch:median(d.map(x=>x.early)),quick:median(d.map(x=>x.backs)),backs:d.filter(x=>x.backs>0).length
 }
}
console.log(JSON.stringify({size,rules,start,summary:summary(out),friendly:out.reduce((sum,x)=>sum+x.friendly,0),details:out}))
