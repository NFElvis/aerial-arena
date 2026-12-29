// Identical seats and draws to e7-duels. Add trajectory and contact metrics
// so a later kill at long range cannot be reported as a successful merge.
import assert from 'node:assert/strict'
import {Worker,workerData,parentPort,isMainThread} from 'node:worker_threads'
import {parseArgs} from 'node:util'
import {once} from 'node:events'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {arenaIds} from '../../src/catalog.ts'
import {jetIds} from '../../src/fleet.ts'
import {BRAIN,HZ,LIMIT,skyDist} from '../../src/core.ts'
import {sense} from '../../src/e6/observe.ts'

const kits={
  balanced:{pack:'MMMMSSLB',gun:'classic',missile:'standard'},
  gun:{pack:'PPFF----',gun:'stream',missile:'standard'},
  classic:{pack:'FFBB----',gun:'classic',missile:'standard'},
  stream:{pack:'FFBB----',gun:'stream',missile:'standard'},
  heavy:{pack:'FFBB----',gun:'heavy',missile:'standard'},
  laser:{pack:'FFBB----',gun:'laser',missile:'standard'},
  strike:{pack:'RRMSLLNB',gun:'heavy',missile:'comet'},
  twin:{pack:'DDDDMSNB',gun:'classic',missile:'twin'}
}
const mixed={heavyPair:['strike','twin'],close:['gun','stream']}
const sides=[0,1]
const round=n=>+n.toFixed(3)
function duel(engine,{pair,kit,seed,map,level},swap){
  const choice=side=>({...kits[mixed[kit]?.[side^swap]??kit],jet:pair[side^swap]})
  const s=engine.create(false,seed,{physics:'realistic',map,blue:choice(0),red:choice(1)})
  const [a,b]=s.p
  for(const i of sides)assert.ok(s.p[i].pack===choice(i).pack&&s.p[i].flightModel===engine.revision)
  let first=0,close=0,arc=0,prev,actions,gun=0,rocket=0,opening=0,firstHit=0,last=0,terminal
  let shots=0,nearShots=0,min=Infinity
  const flight=pair.map(jet=>({jet,lit:0,empty:0,kmh:0,fast:0,slow:0,merge:null}))
  const launched={},landed={},early={}
  const add=(m,k)=>m[k]=(m[k]??0)+1
  while(s.winner===null){
    if(s.tick%BRAIN===0)actions=sides.map(i=>engine.bot(sense(s,i),level))
    engine(s,actions)
    const t=s.tick,d=skyDist(a,b)
    min=Math.min(d,min)
    for(const i of sides){
      const p=s.p[i],f=flight[i^swap]
      f.lit+=Number(p.boosting)
      f.empty+=Number(p.boost<=0)
      f.kmh+=p.speed*3.6
      f.fast+=Number(p.speed*3.6>=800)
      f.slow+=Number(p.speed*3.6<600)
      if(d<900&&!first)f.merge={kmh:round(p.speed*3.6),reserve:round(p.boost)}
    }
    if(d<900&&!first)first=t
    if(d<1200){
      close++
      // The time criterion excludes a single high-speed crossing. Also
      // measure accumulated heading change of the two velocity vectors.
      if(t%BRAIN===0){
        const now=s.p.map(p=>Math.atan2(p.vx,-p.vz))
        if(prev)arc+=now.reduce((sum,x,i)=>sum+Math.abs(Math.atan2(Math.sin(x-prev[i]),Math.cos(x-prev[i]))),0)*.5
        prev=now
      }
    }else prev=undefined
    const count=a.shots+b.shots
    if(d<900)nearShots+=count-shots
    shots=count
    for(const p of s.projectiles)if(p.card&&p.born===t)add(launched,p.card)
    for(const i of sides){
      const hit=s.strikes?.[i]
      if(!hit||hit.tick!==t||!hit.loss)continue
      const contacts=s.contacts.filter(c=>c.owner===i&&c.part&&c.power>0)
      const total=contacts.reduce((u,c)=>u+c.power,0)
      assert.ok(total>=hit.loss)
      firstHit||=t;last=t
      for(const c of contacts){
        if(c.card){
          add(landed,c.card)
          if(!first){add(early,c.card);opening+=hit.loss*c.power/total}
          rocket+=hit.loss*c.power/total
        }else gun+=hit.loss*c.power/total
      }
      if(hit.fatal){
        const kinds=new Set(contacts.map(c=>c.card?'missile':c.gun))
        terminal=terminal||kinds.size>1?'mixed':[...kinds][0]
      }
    }
    if(t>LIMIT)throw Error('overtime')
  }
  for(const p of s.p)assert.ok(Number.isFinite(p.life+p.x+p.y+p.z+p.speed))
  for(const f of flight)f.kmh=round(f.kmh/s.tick)
  return {swap,flight,winner:s.winner===2?'draw':pair[s.winner^swap],duration:s.tick,reason:s.reason,
    terminal:s.reason==='战机被击毁'?terminal:s.reason,min:Math.round(min),first,close,arc:round(arc),
    sustained:!!first&&close>=HZ*5&&arc>=Math.PI/3,firstHit,last,gun:round(gun),rocket:round(rocket),
    opening:round(opening),shots,nearShots,hits:a.hits+b.hits,launched,landed,early}
}
const counter=(list,key)=>Object.fromEntries(Object.entries(Object.groupBy(list,key)).map(([k,v])=>[k,v.length]))
function summary(rows){
  const g=rows.flatMap(r=>r.games),n=g.length
  const count=f=>g.filter(f).length
  const sum=k=>g.reduce((u,t)=>u+t[k],0)
  const times=g.map(x=>x.duration).sort((a,b)=>a-b)
  const counts=k=>{
    const total={}
    for(const x of g)for(const [id,num] of Object.entries(x[k]))total[id]=(total[id]??0)+num
    return total
  }
  return {games:n,medianSec:round((times[n/2]+times[n/2-1])/(2*HZ)),timeout:count(t=>t.duration>=LIMIT),
    under20:count(t=>t.duration<HZ*20),noPass:count(t=>!t.first),near:count(t=>t.first),
    stayed:count(t=>t.first&&t.duration-t.first>=HZ*5),sustained:count(t=>t.sustained),
    noHit:count(t=>!t.firstHit),noGun:count(t=>!t.gun),last30Quiet:count(t=>t.duration-t.last>=HZ*30),
    closeSec:round(sum('close')/n/HZ),openingPerPlane:round(sum('opening')/n/2),
    shots:sum('shots'),hits:sum('hits'),nearShots:sum('nearShots'),hitPercent:round(100*sum('hits')/Math.max(1,sum('shots'))),
    gun:round(sum('gun')),missile:round(sum('rocket')),launched:counts('launched'),landed:counts('landed'),
    earlyHits:counts('early'),endings:counter(g,t=>t.terminal),wins:counter(g,t=>t.winner)}
}
const group=(rows,key)=>Object.fromEntries(Object.entries(Object.groupBy(rows,key)).map(([k,v])=>[k,summary(v)]))
if(!isMainThread){
  const engine=(await import('./physical.mjs'))[workerData.edition.toLowerCase()+'Step']
  parentPort.on('message',task=>{
    if(!task)return parentPort.close()
    parentPort.postMessage({i:task.i,games:sides.map(i=>duel(engine,task.job,i))})
  })
}else{
  const {values:{edition,workers,sets,draws,out,quick,report,seed,focus}}=parseArgs({options:{
    edition:{type:'string',default:'E8'},workers:{type:'string',default:'7'},sets:{type:'string',default:'balanced,gun'},
    seed:{type:'string',default:'18245'},focus:{type:'string'},
    draws:{type:'string',default:'2'},quick:{type:'boolean'},out:{type:'string'},report:{type:'boolean'}}})
  const jobs=[]
  assert.ok(Number.isSafeInteger(+seed)&&+seed>=0)
  const filter=focus?focus.split(','):[]
  assert.ok(filter.every(id=>jetIds.includes(id)))
  if(filter.length||+seed!==18245)assert.ok(out&&!report,'custom draw needs --out')
  assert.ok(['E7','E8'].includes(edition)&&Number.isInteger(+workers)&&+workers>0&&+workers<=20&&+draws>0&&+draws<=8)
  for(let i=0;i<+draws;i++)for(const [m,map] of arenaIds.entries())for(const level of ['hunter','ace'])
    for(const kit of sets.split(','))for(const [j,a] of jetIds.entries())for(const b of jetIds.slice(j+1)){
      if(filter.length&&![a,b].some(j=>filter.includes(j)))continue
      assert.ok(kits[kit]||mixed[kit])
      if(quick&&(m+j+jetIds.indexOf(b))%3!==0)continue
      jobs.push({map,level,kit,seed:+seed+m+arenaIds.length*i,pair:[a,b]})
    }
  await mkdir('.cache',{recursive:true})
  const path=id=>'.cache/e8-tempo-'+id+(quick?'-sample':'')+'.json'
  if(report){
    const doc={hz:HZ,limit:LIMIT,draws:+draws,quick,description:'900 米为接近标记。sustained 还需要在 1200 米内累计飞行至少 5 秒，双方平均累计航向转过至少 60 度。',kits:Object.fromEntries(sets.split(',').map(k=>[k,kits[k]??mixed[k].map(id=>kits[id])]))}
    for(const id of ['E7','E8']){
      const {edition:stored,rows}=JSON.parse(await readFile(path(id),'utf8'))
      assert.equal(stored,id)
      assert.deepEqual(rows.map(({games,...r})=>r),jobs)
      for(const r of rows)assert.deepEqual(r.games.map(g=>g.swap),sides)
      doc[id]=Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.kit)).map(([k,v])=>[k,
        {all:summary(v),level:group(v,r=>r.level),draw:group(v,r=>r.seed<18251?'a':'b')}]))
    }
    await writeFile(out??(quick?'docs/reports/balance-e8-sample.json':'docs/reports/balance-e8.json'),JSON.stringify(doc,null,2)+'\n')
  }else{
    const rows=[]
    let next=0,done=0
    await Promise.all(Array.from({length:+workers},async()=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:{edition}})
      const send=()=>worker.postMessage(next<jobs.length?{i:next,job:jobs[next++]}:null)
      worker.on('message',({i,games})=>{
        rows[i]={...jobs[i],games}
        if(++done%40===0)console.log(done*2,'/',jobs.length*2)
        send()
      })
      send()
      const [code]=await once(worker,'exit')
      assert.equal(code,0)
    }))
    assert.equal(done,jobs.length)
    const results=group(rows,r=>r.kit)
    await writeFile(out??path(edition),JSON.stringify({edition,results,rows})+'\n')
    for(const [name,r] of Object.entries(results))console.log(name,JSON.stringify(r))
  }
}
