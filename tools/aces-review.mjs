// Node 24. Run the real QuickJS bridge and both seats of each opening.
// node tools/aces-review.mjs matrix 6 8 > .cache/matrix.json
import {readFileSync} from 'node:fs'
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads'
import {create, sense, bot, step, HZ, BRAIN, LIMIT} from '../src/core.ts'
import {compile} from '../src/brain.ts'
import {jetIds} from '../src/fleet.ts'
import {arenaIds, matchSetup} from '../src/catalog.ts'
import {defaultPack, parsePack, plans, primaryIds} from '../src/payload.ts'

const pilots = {}
for (const id of jetIds) {
  const source = readFileSync(new URL('../examples/aces/'+id+'.pilot.js', import.meta.url), 'utf8')
  const header = source.match(/^\/\* @aerial-pilot\r?\n([^*]+)\*\//)?.[1] ?? ''
  const {jet, gun, pack, callsign} = Object.fromEntries([...header.matchAll(/^(\w+): (\S+)/gm)].map(m=>[m[1],m[2]]))
  if (jet !== id || !primaryIds.includes(gun) || !pack || pack !== parsePack(pack) || !callsign)
    throw Error('检查飞行员文件头 '+id)
  pilots[id] = {source, kit:{jet, gun, pack}}
}
const standard = {jet:'falcon', gun:'classic', pack:defaultPack}
const [mode='matrix', count='1', jobs='1', first='51043'] = process.argv.slice(2)
const clips = {
  falcon:['coast',7193], wisp:['canyon',7926], volt:['fjord',8659],
  orca:['city',9392], raven:['caldera',10125]
}

// Delayed joystick decisions, smooth angular error and a choice of three
// habits. No hidden state or access to the opponent's next move.
function surrogate(habit) {
  const delay = [{}, {}]
  let pass = -30
  return {
    tick(v) {
      const {self:a, target:r, time:t} = v
      const low = Math.min(v.clearance,a.y-v.terrainAhead) < 290+Math.max(0,-a.vy)*2 || v.obstacleAhead
      const cross = habit==='weave' && v.visible && r.range < 2100 && r.range > 900
      const x = r.right + .016*Math.sin(t*3.8) + (cross ? .43*Math.sin(t*1.6) : 0)
      const y = r.up + .012*Math.sin(t*2.1)
      const c = {
        thrust: r.range > 1600 || a.speed < 150 ? .85 : .08,
        right: v.visible || v.lastSeen ? x*3 : .25,
        up: low ? 1 : v.visible ? y*3 : .28-a.pitch,
        flare:v.incoming && v.incomingRange !== null && v.incomingRange < 870,
        fire:v.visible && r.range < 1400 && Math.abs(x)<.14 && Math.abs(y)<.14,
        missile:v.locked, flaps:Math.abs(x)>.8 && a.speed>142
      }
      // One change to follow: on a close pass, keep going for four
      // seconds. Keep the same delayed inputs, aim errors and trigger.
      if (habit==='extend' && v.visible && r.range<550 && Math.abs(r.right)>1.2 && t>pass+12) pass=t
      if (t<pass+4 && !low && v.edge>1600)
        Object.assign(c,{right:0,up:-a.pitch,thrust:1,boost:true,flaps:false})
      delay.push(c)
      return delay.shift()
    }, dispose(){}
  }
}

function fixtures() {
  const fixtures = []
  for (const [i,id] of jetIds.entries()) {
    const kit = pilots[id].kit
    const add = (test, home, opponent='ace', away=standard) => {
      for (let j=0; j<+count; j++) for (const [k,map] of arenaIds.entries()) {
        const seed = +first + (j*arenaIds.length+k)*733
        fixtures.push({test,id,home,opponent,away,map,seed})
      }
    }
    if (mode==='clips') {
      const [map,seed]=clips[id]
      fixtures.push({test:'clips',id,home:kit,opponent:'ace',away:standard,map,seed})
    } else if (mode==='matrix') for (const jet of jetIds) add('matrix',{...kit,jet})
    else if (mode==='balanced') for (const jet of jetIds) add('balanced',{...standard,jet})
    else if (mode==='league') for (const rival of jetIds.slice(i+1)) add('league',kit,rival,pilots[rival].kit)
    else if (mode==='kit') {
      add('board',{...kit,pack:defaultPack})
      add('default',{...standard,jet:id})
      add('mirror',kit,'ace',kit)
    } else if (mode==='plans') {
      for (const {pack} of plans) if (pack!==defaultPack) add(pack,{...kit,pack})
    } else if (mode==='proxy') {
      add('follow',kit,'follow')
      add('weave',kit,'weave')
    } else if (mode==='extend') add('extend',kit,'extend')
    else if (mode==='bench') add('bench',kit)
    else throw Error('matrix | balanced | league | kit | plans | proxy | extend | bench | clips')
  }
  return fixtures
}

const elapsed = {}
async function seat(id) {
  if (id==='ace') return {tick:v=>bot(v,'ace'),dispose(){}}
  if (['follow','weave','extend'].includes(id)) return surrogate(id)
  const brain = await compile(pilots[id].source)
  if (mode!=='bench') return brain
  const samples = elapsed[id] ??= []
  return {dispose:brain.dispose, tick(v) {
    const start=performance.now()
    const action=brain.tick(v)
    samples.push(performance.now()-start)
    return action
  }}
}
async function play({test,id,home,opponent,away,map,seed},side) {
  const [blue,red]=side?[away,home]:[home,away]
  const setup=matchSetup(new URLSearchParams({map,...blue,red_jet:red.jet,red_gun:red.gun,red_pack:red.pack,red_missile:'standard'}))
  const s=create(false,seed,setup), a=s.p[side], b=s.p[1-side]
  const seats=[]
  const trace=mode==='clips' ? [] : undefined
  let actions, last=0, touch=false, near=0, fast=0, flap=0, early, maxBank=0, firstFlare
  try {
    for (const p of side?[opponent,id]:[id,opponent]) seats.push(await seat(p))
    while (s.winner===null) {
      if (s.tick%BRAIN===0) {
        const views=[sense(s,0),sense(s,1)]
        actions=seats.map((p,i)=>{
          try { return p.tick(views[i]) }
          catch (cause) {
            throw Error(JSON.stringify({test,id,home,opponent,map,seed,side,tick:s.tick,seat:i}),{cause})
          }
        })
        if (trace) {
          const deg=x=>Math.round(x*180/Math.PI)
          trace.push({t:s.tick/HZ,kmh:Math.round(a.speed*3.6),y:Math.round(a.y),
            yaw:deg(a.yaw),pitch:deg(a.pitch),bank:deg(a.bank),flap:+a.flapPosition.toFixed(2),
            boost:a.boosting,manual:a.manual,hp:a.life,other:b.life})
        }
        if (a.flapPosition>.1) flap++
        if (a.speed>230) fast++
        if (views[side].visible && views[side].target.range<800) near++
        if (s.tick===20*HZ) early=a.life-b.life
        if (s.tick<20*HZ) maxBank=Math.max(maxBank,Math.abs(a.bank))
        if (a.flareAge<.1 && firstFlare===undefined) firstFlare=s.tick/BRAIN
      }
      const hp=a.life+b.life
      step(s,actions)
      if (a.life+b.life<hp) last=s.tick
      if (s.collision) touch=true
    }
  } finally { for (const p of seats) p.dispose() }
  return {test,id,jet:home.jet,opponent,map,seed,side,result:s.winner===2?'D':s.winner===side?'W':'L',
    tick:s.tick,hp:a.life,other:b.life,reason:s.reason,early:early??a.life-b.life,near,fast,flap,
    maxBank,firstFlare,hits:a.hits,specialHits:a.rocketHits,received:b.rocketHits,
    touch,crash:a.crashed,opponentCrash:b.crashed,limit:s.tick>=LIMIT,quiet:s.tick-last>=30*HZ,trace}
}

if (isMainThread) {
  if (!Number.isSafeInteger(+first) || +first<0 || +first+count*arenaIds.length*733>0xffffffff) throw Error('开局编号超出范围')
  if (![+count,+jobs].every(x=>Number.isInteger(x)&&x>0)) throw Error('开局数和工作线程数必须为正整数')
  const queue=fixtures()
  const results=await Promise.all(Array.from({length:Math.min(+jobs,queue.length)},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{argv:process.argv.slice(2),workerData:queue.filter((_,j)=>j%+jobs===i)})
    worker.once('error',reject)
    worker.once('message',resolve)
    worker.once('exit',code=>{if(code)reject(Error('worker exit '+code))})
  })))
  const rows=results.flatMap(r=>r.rows)
  if (rows.length!==2*queue.length) throw Error('赛程不完整')
  const timings={}
  if (mode==='bench') for (const id of jetIds) {
    const times=results.flatMap(r=>r.elapsed[id]??[]).sort((a,b)=>a-b)
    timings[id]={chars:pilots[id].source.length,n:times.length,p99:times[Math.floor(times.length*.99)],
      max:times.at(-1),over14:times.filter(t=>t>14).length}
  }
  console.log(JSON.stringify({mode,first:+first,count:+count,jobs:+jobs,timings,rows}))
} else {
  const rows=[]
  for (const fixture of workerData) for (const side of [0,1]) rows.push(await play(fixture,side))
  parentPort.postMessage({rows,elapsed})
}
