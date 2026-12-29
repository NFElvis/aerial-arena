// Long, optional cross-check. Each version flies the same 6 maps, all 25
// ordered aircraft pairs and one fixed draw for each of 8 opening headings.
// One built-in skill on both sides. No official judge, profiles or accounts.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {arenaIds,matchSetup} from '../../src/catalog.ts'
import {jetIds} from '../../src/fleet.ts'
import {defaultPack} from '../../src/payload.ts'
import {playDraw} from '../../src/approaches.ts'
import {BRAIN,HZ,LIMIT,sense} from '../../src/core.ts'

const seeds=[8190,8192,8191,8230,8196,8199,8193,8197]
assert.deepEqual(seeds.map(seed=>playDraw(seed)[0]>>>24&7),[0,1,2,3,4,5,6,7])
const cases=seeds.flatMap(seed=>arenaIds.flatMap(map=>jetIds.flatMap(a=>jetIds.map(b=>({seed,map,a,b})))))

function match(fly,{seed,map,a,b},skill){
  const setup=matchSetup(new URLSearchParams({map,jet:a,red_jet:b}))
  const s=fly.create(false,seed,setup)
  assert.ok(s.p.every(p=>p.realistic&&p.flightModel===fly.revision&&p.pack===defaultPack))
  let actions,stall=0
  while(s.winner===null){
    if(s.tick%BRAIN===0)actions=[0,1].map(i=>fly.bot(sense(s,i),skill))
    fly(s,actions)
    for(const p of s.p){
      if(!Number.isFinite(p.x+p.y+p.z+p.speed+p.pitch+p.normalG)||
        !(Math.max(Math.abs(p.surfaceRoll),Math.abs(p.surfacePitch),Math.abs(p.surfaceYaw))<=1))
        throw Error('invalid flight '+JSON.stringify({seed,map,a,b,skill,tick:s.tick}))
      if(p.stalled)stall++
    }
    if(s.tick>LIMIT)throw Error('match past limit')
  }
  return {winner:s.winner,end:s.tick,reason:s.reason,stall}
}

function summary(rows,edition){
  const games=rows.map(r=>r[edition])
  const times=games.map(r=>r.end).sort((a,b)=>a-b),mid=times.length/2
  const total=key=>games.reduce((sum,r)=>sum+r[key],0)
  const wins={}
  for(const jet of jetIds){
    const other=rows.filter(r=>r.a!==r.b&&(jet===r.a||jet===r.b))
    const won=other.filter(r=>r[edition].winner===(r.a===jet?0:1)).length
    wins[jet]={won,played:other.length,percent:+(100*won/other.length).toFixed(2)}
  }
  return {matches:games.length,medianSeconds:(times[mid-1]+times[mid])/(2*HZ),
    draws:games.filter(r=>r.winner===2).length,stalledPercent:50*total('stall')/total('end'),
    endings:Object.fromEntries(Object.entries(Object.groupBy(games,r=>r.reason)).map(([k,v])=>[k,v.length])),wins}
}

if(isMainThread){
  const skill=process.argv[2]??'ace'
  if(!['ace','hunter'].includes(skill))throw Error('expected ace or hunter')
  const latest=process.argv.includes('--e5')
  const count=Math.min(latest?10:5,availableParallelism())
  const groups=await Promise.all(Array.from({length:count},async(_,id)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{id,count,skill,latest}})
    const rows=[]
    worker.on('message',row=>rows.push(row))
    const [status]=await once(worker,'exit')
    assert.equal(status,0)
    return rows
  }))
  const rows=groups.flat()
  assert.equal(rows.length,cases.length)
  if(latest)console.log(JSON.stringify({skill,seeds,E5:summary(rows,'E5')},null,2))
  else{
    const untouched=rows.filter(r=>[r.a,r.b].every(jet=>jet!=='falcon'&&jet!=='volt'))
    console.log(JSON.stringify({skill,seeds,unchangedPairs:untouched.length,
      differences:untouched.filter(r=>JSON.stringify(r.E3)!==JSON.stringify(r.E4)).length,
      E3:summary(rows,'E3'),E4:summary(rows,'E4')},null,2))
  }
}else{
  const {entryStep,e4Step,e5Step}=await import('./physical.mjs')
  const {id,count,skill,latest}=workerData
  for(let i=id;i<cases.length;i+=count){
    const c=cases[i]
    if(latest)parentPort.postMessage({...c,E5:match(e5Step,c,skill)})
    else parentPort.postMessage({...c,E3:match(entryStep,c,skill),E4:match(e4Step,c,skill)})
  }
}
