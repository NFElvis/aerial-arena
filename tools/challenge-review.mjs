// Both seats of the same opening. All pilots run inside the same QuickJS
// bridge as in-game. Keep the JSON file outside the offline bundle.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads'
import {create, sense, bot, step, HZ, BRAIN, LIMIT} from '../src/core.ts'
import {compile} from '../src/brain.ts'
import {budget} from '../src/contestRules.ts'
import {behindTarget} from '../src/pursuit.ts'
import {staleTurn,tacticalNotes} from './tactic-notes.mjs'
import {arenaIds, matchSetup} from '../src/catalog.ts'
import {defaultPack,parsePack,primaryIds} from '../src/payload.ts'
import {format,parse} from '../src/pilotFile.ts'
import {weaponReceipt} from '../src/weaponReport.ts'
import {crew,roster,assigned,assemble,legacyCrew} from '../src/challengers.ts'

// --lobby runs an independent pass in the same seed range as the Play button.
const args=process.argv.slice(2), lobby=args.includes('--lobby')
const board=args.filter(x=>x.startsWith('--pack=')),guns=args.filter(x=>x.startsWith('--gun='))
const reference=args.filter(x=>x.startsWith('--reference=')),same=args.includes('--same')
const [mode='bench',count='1',jobs='4',first='51043',group=roster.join(','),rivals='']=args.filter(x=>!x.startsWith('--'))
if(args.some(x=>x.startsWith('--')&&x!=='--lobby'&&x!=='--same'&&!board.includes(x)&&!guns.includes(x)&&!reference.includes(x)))
  throw Error('支持 --pack=八格整备、--gun=主武器、--lobby、--same 或 --reference=旧驾驶模板')
if(reference.length>1||reference[0]==='--reference='||args.filter(x=>x==='--same').length>1||
   same&&(board.length||guns.length||mode==='showcase')||mode==='showcase'&&reference.length)
  throw Error('同机同挂、旧模板和代表战选项冲突或重复')
const body=readFileSync(new URL('../examples/challenge/flight.template.js', import.meta.url),'utf8')
// An archived host template runs in QuickJS with current kits and physics.
// Never import it as a Node module or include it with the contestant kit.
const prior=reference.length?readFileSync(reference[0].slice(12),'utf8'):undefined
if(prior!==undefined&&!prior.trim())throw Error('旧驾驶模板为空')
const sources={ace:'',hunter:'',rookie:''}
const standard={jet:'falcon',gun:'classic',pack:defaultPack}
const kits={ace:standard,hunter:standard,rookie:standard}
for (const id of roster) {
  sources[id]=assemble(id,body)
  kits[id]=assigned(id)
  if(prior){
    sources['prior-'+id]=assemble(id,prior)
    kits['prior-'+id]=assigned(id)
  }
}
sources.yaozi=readFileSync(new URL('../examples/challengers/yaozi.pilot.js',import.meta.url),'utf8')
kits.yaozi=assigned('yaozi')
sources.full=readFileSync(new URL('../examples/probes/full.pilot.js',import.meta.url),'utf8')
kits.full=standard
for (const jet of Object.values(legacyCrew)) {
  const file=readFileSync(new URL('../examples/aces/'+jet+'.pilot.js',import.meta.url),'utf8')
  const {meta}=await parse(file)
  sources[jet]=file
  kits[jet]=meta
}

if(same)for(const [id,text] of Object.entries(sources)){
  if(!text)continue
  const {meta,source,errors}=await parse(text)
  if(errors.length||!meta)throw Error('飞行文件无效 '+id)
  sources[id]=format({...meta,...standard,first:undefined},source)
  kits[id]=standard
}
// Change the chosen pilot's loadout only. The modified header is included
// in its digest so a summary can't silently pool two different experiments.
if(board.length||guns.length){
  if(mode!=='bench'||!roster.includes(group)||rivals.split(',').includes(group))
    throw Error('更改整备仅用于单名现役王牌的 bench 对照，检查整备与对手')
  const pack=board.length?parsePack(board[0].slice(7)):kits[group].pack
  const gun=guns.length?guns[0].slice(6):kits[group].gun
  if(!pack||board.length>1||!primaryIds.includes(gun)||guns.length>1)throw Error('检查 --gun 和 --pack 选项')
  const {meta,source}=await parse(sources[group])
  sources[group]=format({...meta,gun,pack},source)
  kits[group]={...kits[group],gun,pack}
}

function calendar(){
  const tasks=[], groupIds=group.split(',')
  if(lobby&&(+count>500||mode==='showcase'))throw Error('大厅抽样支持普通赛程，最多每图 500 个开局')
  const make=(id,opponent,map,seed,side)=>{
    if (!Object.hasOwn(kits,id) || !Object.hasOwn(kits,opponent) || !arenaIds.includes(map))
      throw Error('检查对手或地图 '+[id,opponent,map])
    tasks.push({id,opponent,map,seed,side})
  }
  for (const [i,id] of groupIds.entries()) {
    if (mode==='showcase') {
      if(!Object.hasOwn(crew,id))throw Error('没有对应的代表战 '+id)
      const {rival,map,seed}=crew[id].showcase
      make(id,rival,map,seed,0)
      continue
    }
    const red=mode==='league'?groupIds.slice(i+1):mode==='return'?(prior?['prior-'+id]:[legacyCrew[id]].filter(Boolean)):
      mode==='bench'?(rivals?rivals.split(','):['ace']):null
    if(!red) throw Error('bench | league | return | showcase')
    for (const opponent of red) for(let j=0;j<+count;j++)
      for(const [k,map] of arenaIds.entries()){
        const seed=+first+733*(j*arenaIds.length+k)
        for(const side of [0,1])make(id,opponent,map,lobby?seed%3000:seed,side)
      }
  }
  if (!tasks.length) throw Error('没有可比对的组合')
  return tasks
}

const counter=()=>({near:0,fast:0,flap:0,hidden:0,heat:0,boost:0,range:0,high:0,
  fired:{},landed:{},damage:{},decoys:{},calls:0})
function add(table,key,n=1){table[key]=(table[key]??0)+n}

async function seat(id) {
  if(!sources[id])return {tick:v=>bot(v,id),dispose(){}}
  // Keep ordinary game observations and starting positions, but meter work
  // like the referee so a worker waiting for a CPU cannot lose its 14 ms slot.
  return compile(sources[id],{competition:budget})
}
async function play({id,opponent,map,seed,side}) {
  const order=side?[opponent,id]:[id,opponent]
  const [blue,red]=order.map(k=>kits[k])
  const setup=matchSetup(new URLSearchParams({map,jet:blue.jet,gun:blue.gun,pack:blue.pack,
    red_jet:red.jet,red_gun:red.gun,red_pack:red.pack,red_missile:'standard'}))
  const s=create(false,seed,setup), seats=[], stats=[counter(),counter()]
  const notes=[tacticalNotes(),tacticalNotes()]
  const views=[]
  let actions, last=0,touch=0,min=Infinity,closest=0,firstHit=0,lead=0,flips=0,drought=0
  try {
    for (const pilot of order) seats.push(await seat(pilot))
    while (s.winner===null) {
      if (s.tick%BRAIN===0) actions=seats.map((p,i)=>{
        const v=views[i]=sense(s,i), a=v.self, row=stats[i]
        row.calls++
        if (a.flapPosition>.1) row.flap++
        if (a.speed>230) row.fast++
        if (a.y>2600) row.high++
        if (a.boosting) row.boost++
        if (a.overheat) row.heat++
        if (!v.visible) row.hidden++
        else if (v.target.range<800) row.near++
        try {
          const input=p.tick(v)
          notes[i].decision(v,input)
          return input
        }
        catch (cause) {
          throw Error(JSON.stringify({id,opponent,map,seed,side,tick:s.tick,seat:i}),{cause})
        }
      })
      if(s.tick%BRAIN===0){
        if(staleTurn(views,s.tick-last))for(const n of notes)n.counts.circling+=BRAIN
        const behind=behindTarget(s)
        if(behind!==undefined)notes[behind].counts.tail+=BRAIN
      }
      const [a,b]=s.p
      const hp=a.life+b.life,blueFlares=a.flares,redFlares=b.flares
      const blueCard=a.flight?a.missile:'unknown',redCard=b.flight?b.missile:'unknown'
      step(s,actions)
      // These pilots only flare in response to an incoming weapon. Count
      // the actual decoy expenditure, not a request or a guaranteed miss.
      if(b.flares<redFlares)add(stats[0].decoys,blueCard)
      if(a.flares<blueFlares)add(stats[1].decoys,redCard)
      const range=(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2
      if(range<min) {min=range;closest=s.tick}
      if(s.collision&&!touch)touch=s.tick
      if (a.life+b.life<hp) {
        drought=Math.max(drought,s.tick-last)
        last=s.tick
        firstHit ||= s.tick
        const next=Math.sign(a.life-b.life)
        if(next && lead && next!==lead)flips++
        lead=next||lead
      }
      for (const p of s.projectiles) if(p.born===s.tick) {
        const m=stats[p.owner]
        add(m.fired,p.gun??p.card)
        if(p.kind==='bolt') m.range+=Math.round(Math.sqrt(range))
      }
      // Same capped, effective loss as the in-game debrief. If several
      // weapons hit on a lethal frame, credit the shared portion only once.
      if(s.contacts.length)for(const i of [0,1]){
        const hit=weaponReceipt(s,i,c=>c.gun??c.card)
        if(!hit)continue
        notes[i].counts[s.tick>20*HZ?'late':'early']+=hit.loss
        for(const c of hit.contacts){
          add(stats[i].landed,c.key)
          add(stats[i].damage,c.key,c.points)
        }
        if(hit.shared)add(stats[i].damage,'joint',hit.loss)
      }
    }
  } finally {for(const p of seats)p.dispose()}
  for(const i of [0,1])stats[i].tactics=notes[i].counts
  const a=s.p[side], b=s.p[1-side]
  return {id,opponent,map,seed,side,result:s.winner===2?'D':s.winner===side?'W':'L',
    tick:s.tick,hp:a.life,other:b.life,reason:s.reason,firstHit,last,flips,closest,min:Math.round(Math.sqrt(min)),
    touch,crash:a.crashed,opponentCrash:b.crashed,limit:s.tick>=LIMIT,quiet:s.tick-last>=30*HZ,
    drought:Math.max(s.tick-last,drought),home:stats[side],away:stats[1-side]}
}
if(isMainThread) {
  if (![+count,+jobs].every(n=>Number.isSafeInteger(n)&&n>0) || !Number.isSafeInteger(+first) ||
    +first<0 || +first+count*arenaIds.length*733>0xffffffff)throw Error('检查种子或场次')
  const tasks=calendar()
  const ids=[...new Set(tasks.flatMap(c=>[c.id,c.opponent]))]
  const cards=Object.fromEntries(ids.map(id=>{
    const {jet,gun,pack}=kits[id]
    const sha256=sources[id]?createHash('sha256').update(sources[id]).digest('hex'):undefined
    return [id,{jet,gun,pack,sha256}]
  }))
  const size=Math.min(+jobs,tasks.length)
  const parts=await Promise.all(Array.from({length:size},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{argv:process.argv.slice(2),workerData:tasks.filter((_,k)=>k%size===i)})
    w.once('error',reject)
    w.once('message',resolve)
    w.once('exit',code=>{if(code)reject(Error('worker exit '+code))})
  })))
  const rows=tasks.map((_,k)=>parts[k%size][Math.floor(k/size)])
  if(rows.some(r=>!r))throw Error('赛程不完整')
  console.log(JSON.stringify({mode,first:+first,count:+count,jobs:+jobs,...(lobby?{lobby}:{}),...(same?{same}:{}),cards,rows}))
} else {
  const rows=[]
  for(const task of workerData)rows.push(await play(task))
  parentPort.postMessage(rows)
}
