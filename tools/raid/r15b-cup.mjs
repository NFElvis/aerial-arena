// First Cup evidence for R15B. No new matchups or changes to archived files.
// Default: public data only. --fly: verify a balanced sample with the Cup's judge.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {gunzipSync} from 'node:zlib'
import {parseArgs} from 'node:util'
import {register,word} from '../../src/contest.ts'
import {startPair} from '../../src/approaches.ts'
import {ahead,clone} from '../../src/core.ts'
import {buildTool} from '../duet/pack.mjs'
import {portable} from '../engine/artifact.mjs'
import {ruleBuild} from '../rule-build.mjs'

const {values:{fly,half}}=parseArgs({options:{fly:{type:'boolean'},half:{type:'string'}}})
if(half)assert(['first','final'].includes(half))
const bytes=file=>readFileSync(new URL('../../cups/01/'+file,import.meta.url))
const json=file=>JSON.parse(bytes(file))
const sha=data=>createHash('sha256').update(data).digest('hex')
const count=(rows,fn)=>rows.filter(fn).length
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0)
const pct=(x,n)=>n?+(x*100/n).toFixed(2):null
const med=raw=>{
  const v=raw.toSorted((a,b)=>a-b),m=v.length>>1
  return v.length?+((v[m]+v[(v.length-1)>>1])/2).toFixed(2):null
}

async function roster(phase){
  const entries={}
  for(const e of json('entries.json').filter(x=>x.phase===phase)){
    assert(/^pilots\/[A-J]-[A-Za-z]+\/[A-J]-(first|final)\.pilot\.js$/.test(e.source))
    const source=bytes(e.source)
    assert.equal(sha(source),e.sha256)
    const registered=await register(source.toString())
    assert.equal(registered.card.sha256,e.sha256)
    entries[e.seat]=registered
  }
  assert.equal(Object.keys(entries).length,10)
  return entries
}

// This archive quotes all cells, without escaped double quotes or line breaks.
function csv(file){
  const split=line=>line.slice(1,-1).split('","')
  const [header,...lines]=bytes(file).toString().trimEnd().split(/\r?\n/), keys=split(header)
  return lines.map(line=>{
    const cells=split(line)
    assert.equal(cells.length,keys.length,file)
    return Object.fromEntries(cells.map((c,i)=>[keys[i],c]))
  })
}

function archive(phase,entries){
  const dir='results/'+phase+'/'
  const seats=Object.keys(entries), kit=id=>entries[id].card.kit
  const stream=seats.filter(id=>kit(id).gun==='stream')
  const combo=stream.filter(id=>kit(id).pack.includes('PP'))
  const wisp=combo.filter(id=>kit(id).jet==='wisp')
  const board=csv(dir+'standings.csv'), table=csv(dir+'matches.csv'), weapons=csv(dir+'weapons.csv')
  const ranking=board.map(r=>r.席位)
  let spanMin=Infinity,spanMax=0,offMax=0
  const games=json(dir+'openings.json').map(([no,map,draw,b,r,hash],i)=>{
    assert.equal(no,i+1)
    const [a,z]=startPair(map,word(draw,0),word(draw,1))
    assert.equal(a.y,z.y)
    const dx=z.x-a.x,dz=z.z-a.z,span=Math.hypot(dx,dz)
    const along=p=>-(dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))/span
    spanMin=Math.min(spanMin,span)
    spanMax=Math.max(spanMax,span)
    offMax=Math.max(offMax,Math.acos(Math.min(along(a),-along(z)))*180/Math.PI)
    const row=table[i]
    assert.equal(+row.场号,no)
    assert.equal(row.蓝方席位,b)
    assert.equal(row.红方席位,r)
    const winner=row.结果===row.蓝方?b:row.结果===row.红方?r:null
    return {no,map,draw,b,r,hash,winner,both:combo.includes(b)&&combo.includes(r),
      any:combo.includes(b)||combo.includes(r),loss:0}
  })
  assert.equal(games.length,8640)
  // A named two-shot tactic from J's final notes. Count only explicit
  // archive events. Coalesced damage is not proof of a specific missile hit.
  const duels=games.filter(g=>[g.b,g.r].sort().join('')==='EJ')
  for(const g of duels)g.salvo={shots:[],flares:[]}
  const events=gunzipSync(bytes(dir+'events.csv.gz')).toString().trimEnd().split(/\r?\n/)
  for(let i=1;i<events.length;i++){
    const [no,t,,kind,attacker,,weapon,,loss]=events[i].split(','), g=games[+no-1]
    if(g.salvo){
      if(kind==='发射'&&attacker==='J')g.salvo.shots.push({tick:+t,weapon})
      if(kind==='干扰弹'&&attacker==='E')g.salvo.flares.push(+t)
      if(attacker==='J'&&weapon==='岩鹰'&&+loss>0)g.salvo.hit=+t
    }
    if(kind==='结束')g.end=+t
    if(kind==='碰撞')g.contact=true
    if(kind==='击毁'||kind==='命中'){
      if(+loss<=0)continue
      if(!g.first){g.first=+t;g.attacker=attacker}
      if(+t===g.first&&attacker!==g.attacker)g.attacker=null
      g.loss+=+loss
    }
  }
  assert(games.every(g=>g.end>0))
  const ordered=duels.filter(g=>g.salvo.shots[0]?.weapon==='雨燕'&&g.salvo.shots[1]?.weapon==='岩鹰')
  const between=ordered.filter(({salvo:s})=>s.flares.some(t=>t>s.shots[0].tick&&t<s.shots[1].tick))
  const explicit=between.filter(({salvo:s})=>s.hit>s.shots[1].tick)
  const loss=sum(weapons,w=>+w.归因伤害)
  assert.equal(loss,sum(games,g=>g.loss))
  // Mixed hits can share one event row. Use the separate weapon attribution table.
  const streamPod=sum(weapons.filter(w=>['流光','双岚'].includes(w.武器)),w=>+w.归因伤害)
  const combined=sum(weapons.filter(w=>w.武器==='合计'),w=>+w.归因伤害)
  const report=rows=>{
    const hits=rows.filter(g=>g.first),unique=hits.filter(g=>g.attacker)
    return {n:rows.length,hits:hits.length,firstSeconds:med(hits.map(g=>g.first/60)),endSeconds:med(rows.map(g=>g.end/60)),
      endBy25:count(rows,g=>g.end<=1500),contact:count(rows,g=>g.contact),endWithin5:count(hits,g=>g.end-g.first<=300),
      unique:unique.length,firstWins:count(unique,g=>g.attacker===g.winner)}
  }
  console.log(phase,JSON.stringify({ranking,stream,combo,wisp,any:count(games,g=>g.any),
    spawn:{min:Math.round(spanMin),max:Math.round(spanMax),maxDeg:+offMax.toFixed(3)},
    loss,streamPod,streamPodPct:pct(streamPod,loss),combined,
    ej:{duels:duels.length,ordered:ordered.length,between:between.length,explicit:explicit.length,
      example:explicit[0]&&{no:explicit[0].no,...explicit[0].salvo}},
    all:report(games),both:report(games.filter(g=>g.both)),
    maps:Object.fromEntries([...Map.groupBy(games,g=>g.map)].map(([id,g])=>[id,report(g)]))},null,2))
  return games
}

// One true draw with both seats swapped per unordered pairing and map.
// Rotate across the 16 draws, including all four starting lanes.
function sample(rows){
  const groups=Map.groupBy(rows,g=>[g.b,g.r].sort().join('')+'/'+g.map)
  assert.equal(groups.size,270)
  return [...groups.values()].flatMap((group,i)=>{
    assert.equal(group.length,32)
    const j=(7*i%16)*2
    const a=group[j],b=group[j+1]
    assert(a.draw===b.draw&&a.r===b.b&&a.b===b.r)
    return [a,b]
  })
}

function geometry(a,b,d){
  const x=(b.x-a.x)/d,y=(b.y-a.y)/d,z=(b.z-a.z)/d
  const u=ahead(a),v=ahead(b)
  const cos=Math.min(u.x*x+u.y*y+u.z*z,-(v.x*x+v.y*y+v.z*z))
  const closing=(a.vx-b.vx)*x+(a.vy-b.vy)*y+(a.vz-b.vz)*z
  const along=p=>(p.vx*x+p.vy*y+p.vz*z)/Math.hypot(p.vx,p.vy,p.vz)
  const deg=c=>Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI
  return {degrees:deg(cos),velocity:deg(Math.min(along(a),-along(b))),closing}
}

// Mirror recordContest's observer so the official checksum covers the
// actions, snapshots and result of precisely the run being measured.
async function measure(judge,entries,g){
  const actions=[],checkpoints=[]
  let min=Infinity,closest,passed=false,initial,first,gate
  const decision=await judge.runContest([entries[g.b],entries[g.r]],g.map,g.draw,{
    action:(t,c)=>actions.push([t,c[0],c[1]]),
    frame:s=>{
      if(s.tick%60===0||s.winner!==null){
        if(checkpoints.at(-1)?.tick===s.tick)checkpoints.pop()
        checkpoints.push(clone(s))
      }
      const [a,b]=s.p,d=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
      if(!s.tick)initial=geometry(a,b,d)
      if(s.tick===g.first)first=geometry(a,b,d)
      if(!passed&&d<=1800){
        gate??=geometry(a,b,d)
        if(d<min){min=d;closest=s.tick}
      }
      if(d>=min+100)passed=true
    }
  })
  assert.equal(sha(JSON.stringify([actions,checkpoints,decision])),g.hash,'正式复现不一致 #'+g.no)
  assert.equal(g.end,decision.score.tick)
  assert.equal(!!first,!!g.first)
  return {...g,initial,firstTick:g.first,first,gate,closest,passed,weaponKill:decision.score.reason==='战机被击毁'}
}

function stats(rows){
  const hits=rows.filter(g=>g.first),gate=rows.filter(g=>g.gate)
  const face=(v,deg)=>v&&v.degrees<=deg&&v.closing>0
  const before=g=>g.first&&g.closest&&g.firstTick<=g.closest
  return {n:rows.length,initialMaxDeg:+Math.max(...rows.map(g=>g.initial.degrees)).toFixed(2),
    gate:gate.length,gate30:count(gate,g=>face(g.gate,30)),hits:hits.length,
    head15:count(hits,g=>face(g.first,15)),head30:count(hits,g=>face(g.first,30)),head45:count(hits,g=>face(g.first,45)),
    v15:count(hits,g=>g.first.velocity<=15),v30:count(hits,g=>g.first.velocity<=30),v45:count(hits,g=>g.first.velocity<=45),
    v30Before:count(hits,g=>before(g)&&g.first.velocity<=30),
    before:count(hits,before),head30Before:count(hits,g=>before(g)&&face(g.first,30)),
    beforeEnd:count(gate,g=>!g.passed),eliminated:count(gate,g=>!g.passed&&g.weaponKill)}
}

async function execute(phase,judge){
  const entries=await roster(phase)
  const games=archive(phase,entries)
  if(!judge)return
  const chosen=sample(games),out=[]
  for(const game of chosen){
    out.push(await measure(judge,entries,game))
    if(out.length%54===0)console.error(phase,out.length+'/'+chosen.length)
  }
  console.log(phase,'verified',JSON.stringify({all:stats(out),both:stats(out.filter(g=>g.both)),
    maps:Object.fromEntries([...Map.groupBy(out,g=>g.map)].map(([id,g])=>[id,stats(g)]))},null,2))
}

const phases=half?[half]:['first','final']
if(!fly){
  for(const phase of phases)await execute(phase)
}else{
  const initial=json('results/engine.json')
  assert.equal((await ruleBuild()).fingerprint,initial.fingerprint,'请使用首届规则内核')
  const bundle=await buildTool('practice-worker.mjs',null,portable())
  assert.equal(sha(bundle),initial.toolHash,'请核对裁判构建和锁定依赖')
  const dir=mkdtempSync(join(tmpdir(),'r15b-cup-')),file=join(dir,'judge.cjs')
  writeFileSync(file,bundle,{flag:'wx'})
  try{
    const judge=createRequire(import.meta.url)(file)
    for(const phase of phases)await execute(phase,judge)
  }finally{
    unlinkSync(file)
    rmdirSync(dir)
  }
}
