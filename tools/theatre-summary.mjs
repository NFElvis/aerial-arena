// node tools/theatre-summary.mjs .cache/league.json
// All counts are fights unless explicitly labelled as percentages.
import {readFile} from 'node:fs/promises'
import {playDraw} from '../src/approaches.ts'
import {HZ} from '../src/contestRules.ts'

const {edition,mode,queue,base,sampling='shared',fleet,control,guest,lanes,prior,rows}=JSON.parse(await readFile(process.argv[2],'utf8'))
const groups=(r,f)=>Object.entries(Object.groupBy(r,f))
const median=values=>{
  const x=values.slice().sort((a,b)=>a-b)
  return x.length?(x[(x.length-1)>>1]+x[x.length>>1])/2:null
}
const count=(r,f)=>r.filter(f).length
const percent=(a,n)=>n?Math.round(a/n*1000)/10:null
const results=(r,seat)=>[count(r,t=>t.win===seat(t)),count(r,t=>t.win===2),count(r,t=>t.win===1-seat(t))]
// R3 uses the high byte of the first position word for the course.
const course=t=>queue==='court'?parseInt(t.draw.slice(0,2),16):playDraw(t.seed)[0]>>>24
const lane=t=>(course(t)>>>1)&3
const side=t=>course(t)&1

// Keep the pilot on the same side. A draw and a win are not a reversal.
function routeChanges(r){
  const sets=groups(r,t=>[t.map,t.a,t.b,t.k].join('/')).map(([,set])=>set)
  for(const set of sets){
    const routes=sampling==='routes'
    const background=new Set(set.map(t=>routes?(course(t)&0xf9)+'-'+t.draw.slice(2):
      t.draw.slice(0,2)+t.draw.slice(8,10)+t.draw.slice(16)))
    if(set.length!==4||new Set(set.map(t=>t.draw)).size!==4||
        new Set(set.map(lane)).size!==(routes?4:1)||background.size!==1)
      throw Error('航线对照缺少端点或非航线条件已改变')
  }
  const flipped=set=>set.some(t=>t.win===0)&&set.some(t=>t.win===1)
  const varied=set=>set.some(t=>t.visible?.[0]===0)&&set.some(t=>t.visible?.[0]!==0)
  const span=sets.filter(set=>set.every(t=>t.visible)).map(set=>{
    const ranges=set.map(t=>t.visible[1])
    return Math.max(...ranges)-Math.min(...ranges)
  })
  return {groups:sets.length,flipped:count(sets,flipped),openingSightChanged:count(sets,varied),
    both:count(sets,set=>flipped(set)&&varied(set)),sightedGroups:span.length,medianFirstSightSpanM:median(span)}
}

function summarize(r){
  const close=r.filter(t=>t.merge)
  const after=r.map(t=>t.samples).flat().filter(s=>s.after)
  const ratio=key=>after.every(s=>s[key]!=null)?percent(after.reduce((n,s)=>n+s[key],0),after.reduce((n,s)=>n+s.after,0)):null
  const samples=r.reduce((n,t)=>n+Math.floor(t.t/12)*2,0)
  const first=(t,i)=>(t.hit[i]?.[0]??Infinity)<(t.hit[1-i]?.[0]??Infinity)
  return {
    games:r.length,blueDrawRed:results(r,()=>0),
    ...(sampling==='routes'||sampling==='offsets'?{[sampling]:routeChanges(r)}:{}),
    firstBlue:count(r,t=>first(t,0)),firstRed:count(r,t=>first(t,1)),
    ...(edition==='0.34.0'?{}:{seatA:results(r,side),
      firstA:count(r,t=>first(t,side(t))),firstB:count(r,t=>first(t,1-side(t))),
      byRoute:Object.fromEntries(groups(r,lane).map(([k,part])=>[k,results(part,side)]))}),
    medianSeconds:median(r.map(t=>t.t/HZ)),concealed:count(r,t=>t.visible?.[0]!==0),
    neverSeen:count(r,t=>!t.visible),medianFirstSightM:median(r.flatMap(t=>t.visible?[t.visible[1]]:[])),
    lostSight:count(r,t=>t.broke),lostHalfSecond:r[0].longest==null?null:count(r,t=>t.longest>=HZ/2),
    // A positive lock reading as contact is lost is not evidence of a reset.
    lockPresentAtLoss:r[0].cuts==null?null:count(r,t=>t.cuts>0),
    missileTerrain:count(r,t=>t.terrain.some(n=>n>0)),merge:close.length,
    fullAtMerge:count(close,t=>t.merge[1]===100&&t.merge[2]===100),
    lowTimePct:percent(r.reduce((n,t)=>n+t.samples[0].low+t.samples[1].low,0),samples),
    lowAfter12Pct:ratio('lowAfter'),highCenterAfter12Pct:ratio('highCenter'),
    medianMeanAltitudeAfter12M:Math.round(median(after.map(s=>s.height/s.after))),
    contact:count(r,t=>t.contact),crash:count(r,t=>t.crash),
    time:count(r,t=>t.timeout),quietEnd:count(r,t=>t.t-t.last>=30*HZ),
    quietTimeout:count(r,t=>t.timeout&&t.t-t.last>=30*HZ),
    ...(mode==='revision'?{current:results(r,t=>t.swap),currentCrashes:count(r,t=>t.samples[t.swap].crashed),
      priorCrashes:count(r,t=>t.samples[1-t.swap].crashed)}:{}),
    ...(mode==='guest'||mode==='guest-kit'?{guest:results(r,t=>t.swap),guestFirst:count(r,t=>first(t,t.swap)),
      longFirst:count(r,t=>first(t,1-t.swap)&&t.hit[1-t.swap][1]==='horizon'),
      guestBlue:results(r.filter(t=>!t.swap),()=>0),guestRed:results(r.filter(t=>t.swap),()=>1)}:{})
  }
}
const entrants=rows.flatMap(t=>[t.a,t.b].map((name,i)=>({id:name.split('/').at(-1),i,win:t.win,map:t.map,s:t.samples[i]})))
const byPilot=Object.fromEntries(groups(entrants,u=>u.id).map(([id,r])=>[id,{
  games:r.length,result:results(r,t=>t.i),winPct:percent(count(r,t=>t.i===t.win),r.length),
  ...(r[0].s.extended==null?{}:{extended:count(r,t=>t.s.extended),returned:count(r,t=>t.s.returned),climbed:count(r,t=>t.s.climbed)}),
  maps:Object.fromEntries(groups(r,t=>t.map).map(([map,x])=>[map,results(x,t=>t.i)]))
}]))
console.log(JSON.stringify({edition,mode,queue,base,sampling,fleet,control,guest,lanes,prior,all:summarize(rows),maps:Object.fromEntries(groups(rows,t=>t.map)
  .map(([map,r])=>[map,summarize(r)])),...(mode==='mirror'?{}:{byPilot})},null,2))
