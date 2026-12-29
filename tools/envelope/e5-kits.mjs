// Free duels, never the tournament court. The reference uses a popular
// first-cup board, with the SAME initial card available to both sides.
// Only the equipment changes. Both pilots use the named built-in skill.
//   node tools/envelope/e5-kits.mjs --quick --editions=E4
//   node tools/envelope/e5-kits.mjs --workers=8 --out=.cache/e5-kits.json
//   node tools/envelope/e5-kits.mjs --board=MMSSNNFF --variants=heavy,laser
//   node tools/envelope/e5-kits.mjs --samples=8 --variants=classic,noPod --rows
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import {availableParallelism} from 'node:os'
import {parseArgs} from 'node:util'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {playDraw} from '../../src/approaches.ts'
import {arenaIds,kitCapacity} from '../../src/catalog.ts'
import {BRAIN,HZ,LIMIT,MAX_DECOYS,sense} from '../../src/core.ts'
import {jetIds} from '../../src/fleet.ts'
import {parsePack} from '../../src/payload.ts'

const reference={gun:'stream',pack:'PPSSNNFF',missile:'swift'}
// Comparing removal with empty slots isolates the cost/benefit of fitting
// the module. The swap cases instead compare two uses of the same slots.
const changes={
  classic:{gun:'classic'},heavy:{gun:'heavy'},laser:{gun:'laser'},
  noPod:{pack:'SSNNFF--'},noExtraFlares:{pack:'PPSSNN--'},
  swift:{pack:'PPSSSSFF'},comet:{pack:'PPRRSSFF'},twin:{pack:'PPDDSSFF'},
  standard:{pack:'PPMMSSFF'},horizon:{pack:'PPSSLLFF'},
  podToStandard:{pack:'MMSSNNFF'},flaresToBoost:{pack:'PPSSNNBB'}
}
const skills=['hunter','ace']
const seeds=[8190,8192,8191,8230,8196,8199,8193,8197]
assert.deepEqual(seeds.map(seed=>playDraw(seed)[0]>>>24&7),[0,1,2,3,4,5,6,7])
for(const c of [reference,...Object.values(changes)])if(c.pack)assert.equal(parsePack(c.pack),c.pack)

function shot(side,piece){
  const key=piece.gun??piece.card
  assert.ok(key)
  return side.weapons[key]??={fired:0,hits:0,damage:0}
}
function duel(fly,{jet,map,seed,skill,variant},side){
  const base={jet,...reference},alt={...base,...changes[variant]}
  const s=fly.create(false,seed,{map,physics:'realistic',blue:side?alt:base,red:side?base:alt})
  const stats=s.p.map((p,i)=>{
    const kit=i===side?base:alt
    assert.ok(p.realistic&&p.flightModel===fly.revision&&p.jet===jet&&p.pack===kit.pack&&
      p.gun===kit.gun&&p.missile===kit.missile)
    return {weapons:{},flares:p.flares,damage:0}
  })
  let actions
  while(s.winner===null){
    if(s.tick%BRAIN===0)actions=[0,1].map(i=>fly.bot(sense(s,i),skill))
    fly(s,actions)
    if(s.tick>LIMIT)throw Error('match past limit')
    // New pieces are appended after moving existing pieces. Count every
    // round, even the last launch when the shooter is simultaneously hit.
    for(let j=s.projectiles.length-1;j>=0;j--){
      const p=s.projectiles[j]
      if(p.born!==s.tick)break
      shot(stats[p.owner],p).fired++
    }
    if(!s.contacts.length)continue
    for(const i of [0,1]){
      const hit=s.strikes?.[i]
      if(hit?.tick!==s.tick)continue
      // Strike.loss is this tick's actual loss, excluding collisions and
      // overkill. Split a simultaneous kill in proportion to impact power.
      const contacts=s.contacts.filter(c=>c.owner===i&&c.power>0)
      const total=contacts.reduce((sum,c)=>sum+c.power,0)
      assert.ok(total>=hit.loss-1e-8)
      stats[i].damage+=hit.loss
      for(const c of contacts){
        const w=shot(stats[i],c)
        w.hits++
        w.damage+=hit.loss*c.power/total
      }
    }
  }
  stats.forEach((r,i)=>{
    const p=s.p[i],weapons=Object.entries(r.weapons)
    r.flares-=p.flares
    assert.ok(Number.isFinite(p.x+p.y+p.z+p.speed+p.life))
    assert.ok(r.damage<=100-s.p[1-i].life+1e-8)
    assert.equal((r.weapons[p.gun]?.fired??0)+(r.weapons.pod?.fired??0),p.shots)
    assert.equal(weapons.reduce((sum,[,w])=>sum+w.fired,0),p.shots+kitCapacity(p)-p.rockets)
    assert.ok(weapons.every(([,w])=>w.hits<=w.fired))
    assert.ok(Math.abs(weapons.reduce((sum,[,w])=>sum+w.damage,0)-r.damage)<1e-8)
  })
  return {side,winner:s.winner===2?'draw':s.winner===side?'reference':'alternative',
    end:s.tick,reason:s.reason,reference:stats[side],alternative:stats[1-side]}
}

const round=n=>+n.toFixed(2)
function totals(games,side){
  const weapons={}
  let won=0,flares=0,extraFlares=0,damage=0
  for(const g of games){
    const r=g[side]
    won+=+(g.winner===side)
    flares+=r.flares
    extraFlares+=Math.max(0,r.flares-MAX_DECOYS)
    damage+=r.damage
    for(const [id,w] of Object.entries(r.weapons)){
      const t=weapons[id]??={fired:0,hits:0,damage:0}
      t.fired+=w.fired;t.hits+=w.hits;t.damage+=w.damage
    }
  }
  for(const t of Object.values(weapons))t.damage=round(t.damage)
  return {won,winPercent:round(100*won/games.length),damage,damagePerGame:round(damage/games.length),
    flares,extraFlares,weapons}
}
function summary(pairs,edition){
  const games=pairs.flatMap(p=>p[edition])
  const times=games.map(g=>g.end).sort((a,b)=>a-b),m=times.length/2
  const swept=side=>pairs.filter(p=>p[edition].every(g=>g.winner===side)).length
  return {matches:games.length,draws:games.filter(g=>g.winner==='draw').length,
    medianSeconds:round((times[m-1]+times[m])/(2*HZ)),
    endings:Object.fromEntries(Object.entries(Object.groupBy(games,g=>g.reason)).map(([k,v])=>[k,v.length])),
    wonBothSides:{reference:swept('reference'),alternative:swept('alternative')},
    reference:totals(games,'reference'),alternative:totals(games,'alternative')}
}
function comparison(pairs,editions){
  const result=Object.fromEntries(editions.map(e=>[e,summary(pairs,e)]))
  if(result.E4&&result.E5){
    const score=g=>g.winner==='reference'?2:g.winner==='draw'?1:0
    const value=games=>games.reduce((sum,g)=>sum+score(g),0)
    const delta=pairs.map(p=>value(p.E5)-value(p.E4))
    result.referenceChange={winPoints:round(result.E5.reference.winPercent-result.E4.reference.winPercent),
      pairedScoresUp:delta.filter(n=>n>0).length,pairedScoresDown:delta.filter(n=>n<0).length,
      pairedScoresEqual:delta.filter(n=>n===0).length}
  }
  return result
}

if(isMainThread){
  const {values:args}=parseArgs({options:{
    quick:{type:'boolean'},rows:{type:'boolean'},out:{type:'string'},
    board:{type:'string',default:reference.pack},samples:{type:'string',default:'1'},workers:{type:'string',default:String(Math.min(8,availableParallelism()))},
    editions:{type:'string',default:'E4,E5'},variants:{type:'string',default:Object.keys(changes).slice(0,8).join(',')}
  }})
  const editions=args.editions.split(','),variants=args.variants.split(',')
  const samples=Number(args.samples),workers=Number(args.workers)
  assert.ok(Number.isInteger(samples)&&samples>=1&&samples<=seeds.length,'--samples=1..8')
  assert.ok(Number.isInteger(workers)&&workers>0&&workers<=32,'--workers=1..32')
  assert.ok(editions.every(e=>['E4','E5'].includes(e))&&new Set(editions).size===editions.length,'--editions=E4,E5')
  assert.ok(variants.every(k=>Object.hasOwn(changes,k))&&new Set(variants).size===variants.length,
    '--variants='+Object.keys(changes).join(','))
  if(args.board!==reference.pack){
    assert.ok(variants.every(id=>changes[id].gun),'--board 仅支持单独换炮')
    assert.ok(parsePack(args.board)===args.board&&args.board.includes('S'),'挂载必须包含雨燕并按槽位排序')
    reference.pack=args.board
  }
  const jets=args.quick?['wisp']:jetIds,maps=args.quick?['coast']:arenaIds
  const jobs=[]
  // Rotate the first heading across jet/map cells. Every variant, skill
  // and edition sees exactly the same cells. Eight samples cover all lanes.
  for(let n=0;n<samples;n++)for(const [m,map] of maps.entries())for(const [j,jet] of jets.entries()){
    const seed=seeds[(m*jets.length+j+n)%seeds.length]
    for(const skill of skills)for(const variant of variants)jobs.push({jet,map,seed,skill,variant})
  }
  let next=0
  const rows=[]
  await Promise.all(Array.from({length:Math.min(workers,jobs.length)},async()=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{editions,board:reference.pack}})
    const send=()=>worker.postMessage(next<jobs.length?{id:next,job:jobs[next++]}:null)
    worker.on('message',({id,results})=>{rows[id]={...jobs[id],...results};send()})
    send()
    const [status]=await once(worker,'exit')
    assert.equal(status,0)
  }))
  assert.equal(rows.filter(Boolean).length,jobs.length)
  const byVariant=Object.fromEntries(variants.map(id=>{
    const group=rows.filter(p=>p.variant===id)
    return [id,{kit:{...reference,...changes[id]},all:comparison(group,editions),
      ...Object.fromEntries(skills.map(k=>[k,comparison(group.filter(p=>p.skill===k),editions)]))}]
  }))
  const output={matches:2*jobs.length*editions.length,reference,editions,skills,
    openings:jobs.filter(c=>c.skill===skills[0]&&c.variant===variants[0]).map(({jet,map,seed})=>({jet,map,seed})),
    byVariant,...(args.rows?{rows}:{})}
  if(args.out){
    await writeFile(args.out,JSON.stringify(output,null,2)+'\n','utf8')
    console.log(output.matches,'matches, reference W/D/L vs each alternative')
    for(const [id,{all}] of Object.entries(byVariant))console.log(id,...editions.map(e=>
      e+' '+[all[e].reference.won,all[e].draws,all[e].alternative.won].join('/')))
  }else console.log(JSON.stringify(output,null,2))
}else{
  reference.pack=workerData.board
  const engines=await import('./physical.mjs')
  const flights=workerData.editions.map(e=>{
    const fly=engines[e.toLowerCase()+'Step']
    assert.equal(fly?.revision,e,'missing flight model '+e)
    return fly
  })
  parentPort.on('message',task=>{
    if(!task)return parentPort.close()
    const {id,job}=task
    const results=Object.fromEntries(flights.map(fly=>[fly.revision,[0,1].map(side=>duel(fly,job,side))]))
    parentPort.postMessage({id,results})
  })
}
