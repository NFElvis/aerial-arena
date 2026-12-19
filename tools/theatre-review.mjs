// Node 24. Both directions of every matchup on each map. Worker count
// cannot change a draw, either pilot's observations or the output order.
// node tools/theatre-review.mjs league 4 6 .cache/league.json example all court balanced
// 'balanced' uses independent draws and every route. For fleet, use a multiple
// of 4 times the roster size to test every pilot on each of the four entries.
// For 'balanced', append C1 input350 to isolate the previous controller.
// 'fleet' uses the standard gun and loadout, 'kits' retains the pilot's
// own gun and stores on both jets. Use the same base for a paired control.
// For 'guest', append C1 entrant.pilot.js. The host only reads the text.
// 'guest-kit' also outfits the regular pilots with the guest's jet and
// weapons. Only a diagnostic; the guest and all peers still run in the VM.
// 'shared' replays one draw across all maps and pilots for each k.
// 'spread' gives each fixture a fresh draw, keeping both legs identical.
// 'routes' repeats that fixture on every entry by changing two bits only.
// 'offsets' keeps its original entry and changes only the two private offsets.
// With 'spread' on court, append 1..4 to pin the approach (in menu order).
// For multiple maps one may specify one lane per map, e.g. 2,3,1,1,4,3.
// 'revision' flies both seats against a prior pilot template supplied in
// place of the lane number. Both use today's kit, terrain and flight engine.
import {readFile,stat,writeFile} from 'node:fs/promises'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {bot,create,step,sense,skyDist,BRAIN,HZ} from '../src/core.ts'
import {compile} from '../src/brain.ts'
import {arenaIds} from '../src/catalog.ts'
import {assigned,assemble,roster} from '../src/challengers.ts'
import {budget,edition,LIMIT} from '../src/contestRules.ts'
import {digest,register,runContest} from '../src/contest.ts'
import {jetIds} from '../src/fleet.ts'
import {defaultPack,packed} from '../src/payload.ts'
import {ground} from '../src/terrain.ts'
import {installPointer,installTrial} from './envelope/trials.mjs'
import {shotReview} from './shot-review.mjs'

const [mode='league',count='2',jobs='4',file,base='theatre-a',filter='all',queue='court',sampling='shared',fleet='C1',pin]=process.argv.slice(2)
// For a paired airframe control keep AI, map and entry geometry unchanged.
// Only a lab process can switch physics. These are never scored fixtures.
installTrial(fleet)
const external=mode==='guest'||mode==='guest-kit'
const airframes=mode==='fleet'||mode==='kits'
const control=sampling==='balanced'&&!external?pin??'live':'live'
installPointer(control)
const locals=['rookie','hunter','ace']
const maps=filter==='all'?arenaIds:filter.split(',')
const lanes=mode==='revision'||external||sampling==='balanced'?undefined:pin?.split(',').map(Number)
function schedule(){
  const list=[]
  if(new Set(maps).size!==maps.length||!maps.every(id=>arenaIds.includes(id))||!['court','play'].includes(queue))throw Error('地图或赛制无效')
  if(!['shared','spread','routes','offsets','balanced'].includes(sampling))throw Error('请选择 shared、spread、routes、offsets 或 balanced')
  const balanced=sampling==='balanced'
  if(balanced&&((!external&&!airframes&&mode!=='league')||queue!=='court'||+count%(airframes?4*roster.length:4)))throw Error('换座测试须使用正式赛制，且每种驾驶要覆盖四条航线')
  const repeat=sampling==='routes'||sampling==='offsets'
  if(repeat&&queue!=='court')throw Error('航线对照需要独立的裁判开局编号')
  if(lanes&&(queue!=='court'||sampling!=='spread'||![1,maps.length].includes(lanes.length)||
      !lanes.every(i=>Number.isInteger(i)&&i>=1&&i<=4)))throw Error('固定航线须用 court spread，按地图顺序选择 1 到 4')
  if(!file || !file.endsWith('.json') || ![count,jobs].every(v=>Number.isSafeInteger(+v)&&+v>=1))throw Error('检查输出文件、开局数与并发数')
  for(let k=0;k<+count;k++)for(const map of maps){
    const add=(u,v,both=true)=>{
      for(const swap of both?[0,1]:[0])list.push({k,map,a:swap?v:u,b:swap?u:v,swap})
    }
    if(mode==='public' && queue==='play')for(const [i,id] of locals.entries())for(const rival of locals.slice(i+1))add(id,rival)
    else if(mode==='mirror')for(const id of roster)add(id,id,false)
    else if(mode==='revision'&&queue==='court')for(const id of roster)add(id,id+':old')
    else if(external)for(const id of roster)add('guest',id)
    else if(mode==='league')for(const [i,id] of roster.entries())for(const rival of roster.slice(i+1))add(id,rival)
    else if(airframes)for(const [i,jet] of jetIds.entries())for(const other of jetIds.slice(i+1)){
      // The same pilot and the same weapons on both sides of this probe.
      const id=roster[k%roster.length]
      add(id+'/'+jet,id+'/'+other)
    }
    else throw Error('guest | guest-kit | league | mirror | revision (court only) | fleet | kits | public (play only)')
  }
  if(balanced)return list.map(task=>({...task,index:(airframes?Math.floor(task.k/roster.length):task.k)%4}))
  if(lanes)return list.map(task=>({...task,index:lanes[lanes.length===1?0:maps.indexOf(task.map)]-1}))
  return repeat?list.flatMap(task=>[0,1,2,3].map(index=>({...task,index}))):list
}
async function guestFile(){
  if(!pin||queue!=='court'||(await stat(pin)).size>131072)throw Error('请在正式赛制提供有效的选手文件')
  return register(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await readFile(pin)))
}
const guest=external?await guestFile():null
const template=await readFile(new URL('../examples/challenge/flight.template.js',import.meta.url),'utf8')
if(mode==='revision'&&!pin)throw Error('驾驶版本对照需要旧版 flight.template.js 路径')
const previous=mode==='revision'?await readFile(pin,'utf8'):null
function pilot(name){
  if(guest&&name==='guest')return guest
  if(locals.includes(name))return {skill:name,card:{kit:packed({jet:'falcon',gun:'classic',missile:'standard'},defaultPack)}}
  if(previous&&name.endsWith(':old')){
    const id=name.slice(0,-4)
    return {card:{kit:assigned(id)},source:assemble(id,previous)}
  }
  const [id,jet]=name.split('/')
  const kit=mode==='guest-kit'?guest.card.kit:
    !jet?assigned(id):mode==='kits'?{...assigned(id),jet}:
    packed({jet,gun:'classic',missile:'standard'},defaultPack)
  return {card:{kit},source:assemble(id,template)}
}
async function ordinary(entries,map,seed,frame){
  const [blue,red]=entries.map(e=>e.card.kit)
  const s=create(false,seed,{map,blue,red,physics:'realistic'})
  const seats=[]
  try{
    for(const entry of entries)seats.push(entry.skill?{tick:v=>bot(v,entry.skill),dispose(){}}:await compile(entry.source,{competition:budget}))
    let actions
    frame(s)
    while(s.winner===null){
      if(!(s.tick%BRAIN))actions=seats.map((p,i)=>p.tick(sense(s,i)))
      step(s,actions)
      frame(s)
    }
    return {score:{winner:s.winner,tick:s.tick,life:s.p.map(p=>p.life)},failures:[]}
  }finally{for(const seat of seats)seat.dispose()}
}
async function game(task){
  const {k,map,a,b}=task
  const key=base+'/'+k+(sampling==='shared'?'':'/'+map+'/'+[a,b].sort().join(':'))
  let draw=(await digest(key)).slice(0,32)
  if(sampling==='routes'||sampling==='balanced'||lanes){
    const first=(parseInt(draw.slice(0,2),16)&0xf9)|(task.index<<1)
    draw=first.toString(16).padStart(2,'0')+draw.slice(2)
  }else if(sampling==='offsets'&&task.index>0){
    const offset=await digest(key+'/offset/'+task.index)
    draw=draw.slice(0,2)+offset.slice(2,8)+draw.slice(8,10)+offset.slice(10,16)+draw.slice(16)
  }
  const seed=parseInt(draw.slice(0,7),16)
  const entries=[pilot(a),pilot(b)]
  const samples=[0,1].map(()=>({low:0,outer:0,after:0,height:0,speed:0,fast:0,locked:0,cover:0,under:0,near:0,
    highCenter:0,lowAfter:0,extended:false,returned:false,climbed:false}))
  let lastRange=Infinity,pass=-Infinity,passY=[0,0]
  const shot=[null,null],hit=[null,null],flare=[null,null],terrain=[0,0],seen=[null,null]
  let gap=0,longest=0,firstGap=0,closest=Infinity,breaks=0,cuts=0
  let visible=null,merge=null,contact=false,crash=false,hidden=0,lost=0,last=0,started=false,broke=false,was=false
  const rounds=shotReview()
  const frame=s=>{
    const t=s.tick,d=skyDist(...s.p),canSee=s.sight?.tick===t
    rounds.frame(s,d)
    if(canSee)visible??=[t,Math.round(d)]
    closest=Math.min(closest,d)
    if(was&&!canSee&&d<7800&&!s.p[0].clouded){
      broke=true
      if(s.p.some(p=>p.lock>=12))cuts++
    }
    if(!canSee && started && d<7800 && !s.p[0].clouded){
      if(++gap===HZ/2){breaks++;firstGap||=t-gap+1}
      longest=Math.max(longest,gap)
    }else gap=0
    if(t && !canSee && d<7800 && !s.p[0].clouded){hidden++;if(started)lost++}
    was=canSee
    if(canSee)started=true
    if(d<=1000)merge??=[t,...s.p.map(p=>p.life)]
    if(d<340&&d<lastRange){pass=t;passY=s.p.map(p=>p.y)}
    lastRange=d
    if(s.collision)contact=true
    for(const c of s.contacts){
      if(c.part){hit[c.owner]??=[t,c.card||c.gun];last=t}
      else if(c.card && ['water','ground','building'].includes(c.surface))terrain[c.owner]++
    }
    for(let i=0;i<2;i++){
      const p=s.p[i]
      if(p.crashed)crash=true
      if(p.departure&&!shot[i])shot[i]=[t,p.missile,Math.round(d)]
      if(p.flareAge<.05)flare[i]??=t
      if(p.lock>0&&!seen[i])seen[i]=[t,p.missile]
      const u=samples[i]
      if(external){
        u.peak=Math.max(u.peak??0,Math.round(p.y))
        u.bank=Math.max(u.bank??0,Math.round(Math.abs(p.bank)*180/Math.PI))
        if(Math.abs(p.bank)>172*Math.PI/180&&p.y>2600)u.inverted=true
      }
      if(p.crashed)u.crashed=true
      if(t-pass<11*HZ){
        if(p.speed>231&&d>1050)u.extended=true
        if(p.speed>230&&p.y>passY[i]+175&&d>860)u.climbed=true
      }
      if(u.extended&&d<725)u.returned=true
      if(t%12 || !t)continue
      if(p.lock>0)u.locked++
      if(p.y<500)u.under++
      const agl=p.y-ground(p.x,p.z,map)
      if(agl<400)u.low++
      if(Math.abs(p.x)>1000)u.outer++
      if(p.speed>235)u.fast++
      if(d<1000)u.near++
      if(t>=12*HZ){
        u.after++
        if(agl<400)u.lowAfter++
        if(agl>800&&p.x*p.x+p.z*p.z<1500**2)u.highCenter++
        u.speed+=Math.round(p.speed)
        u.height+=Math.round(p.y)
        if(!canSee && d<7800 && !p.clouded)u.cover++
      }
    }
  }
  const {score,failures}=queue==='play'?await ordinary(entries,map,seed,frame):await runContest(entries,map,draw,{frame})
  if(failures.length)throw Error(JSON.stringify({task,failures}))
  return {...task,draw,seed,rounds:rounds.sides,points:score.points,win:score.winner,hp:score.life,t:score.tick,timeout:score.tick>=LIMIT,
    contact,crash,closest:Math.round(closest),longest,breaks,cuts,firstGap,visible,merge,shot,hit,terrain,flare,seen,hidden,lost,broke,last,samples}
}
if(!isMainThread){
  const out=[]
  for(const task of workerData)out.push(await game(task))
  parentPort.postMessage(out)
}else{
  const start=Date.now(),tasks=schedule().map((t,n)=>({...t,n}))
  const threads=Math.min(tasks.length,Math.min(16,+jobs))
  const parts=await Promise.all(Array.from({length:threads},(_,i)=>new Promise((ok,fail)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:tasks.filter(t=>t.n%threads===i),argv:process.argv.slice(2)})
    worker.on('error',fail).on('message',ok).on('exit',n=>{if(n)fail(Error('worker '+i+' exit '+n))})
  })))
  const rows=parts.flat().sort((a,b)=>a.n-b.n)
  const prior=previous&&await digest(previous.replaceAll('\r\n','\n'))
  await writeFile(file,JSON.stringify({edition,mode,queue,base,sampling,fleet,control,lanes,prior,guest:guest?.card.sha256,rows}))
  console.log(file,rows.length,((Date.now()-start)/1000).toFixed(1)+'s')
  for(const map of maps){
    const r=rows.filter(t=>t.map===map),n=f=>r.filter(f).length
    console.log(map,'B/D/R',n(t=>t.win===0),n(t=>t.win===2),n(t=>t.win===1),
      'first pilot',n(t=>t.win===t.swap),'blocked @0',n(t=>t.visible?.[0]!==0),
      'break >=0.5s',n(t=>t.breaks),'contact/crash/time',n(t=>t.contact),n(t=>t.crash),n(t=>t.timeout))
  }
}
