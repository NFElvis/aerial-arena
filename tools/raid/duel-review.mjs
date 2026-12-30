// Paired routes for the two boss editions. Metrics count actual events, not
// requested turns, speculative locks, camera transitions, or animation time.
import {buildEngine,loadEngine,settings} from './train.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'

function sample(engine,c){
  const s=engine.createRaid(c),boss=s.p[0]
  const shots=[],figures=[],phases=[]
  let longest=0,turn=0,heading=Math.atan2(boss.vx,-boss.vz),gap=0,vertical=0,near=0,merge=0,inside=false
  let first=Infinity,alive=0
  while(!s.winner){
    engine.stepRaid(s)
    const angle=Math.atan2(boss.vx,-boss.vz)
    const arc=Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading))
    heading=angle
    if(Math.abs(boss.vy)<.45*boss.speed&&Math.abs(arc)>.002){
      if(Math.sign(arc)!==Math.sign(turn))turn=0
      turn+=Math.sign(arc);gap=0;longest=Math.max(longest,Math.abs(turn))
    }else if(++gap>25)turn=0
    if(Math.abs(boss.vy)>75)vertical++
    let closest=Infinity
    for(let j=1;j<s.p.length;j++){
      const p=s.p[j]
      if(p.life)closest=Math.min(closest,Math.hypot(p.x-boss.x,p.y-boss.y,p.z-boss.z))
    }
    if(closest<600)near++
    if(closest<270&&!inside){merge++;inside=true}
    if(closest>550)inside=false
    for(const e of s.events){
      if(e.type==='maneuver')figures.push([s.tick,e.detail])
      if(e.type==='phase')phases.push(s.tick)
      if(e.type==='launch'&&e.actor===0){
        shots.push([s.tick,e.weapon??e.detail,e.target])
        first=Math.min(first,s.tick)
      }
    }
  }
  for(let j=1;j<s.p.length;j++)if(s.p[j].life>0)alive++
  const seconds=n=>Number.isFinite(n)?Math.round(n/6)/10:null
  return {seed:c.seed,winner:s.winner,reason:s.reason,alive,life:s.p.map(p=>p.life),
    seconds:seconds(s.tick),longest:seconds(longest),vertical:seconds(vertical),near:seconds(near),
    merges:merge,first:seconds(first),shots,figures,phases}
}
if(!isMainThread){
  const {code,config,ids}=workerData
  const engine=await loadEngine(code)
  parentPort.postMessage(ids.map(seed=>sample(engine,{...config,seed})))
}else{
  process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
  const bundle=await buildEngine(),engine=createHash('sha256').update(bundle).digest('hex')
  const [n=32,seed=7100]=process.argv.slice(2).map(Number)
  if(!Number.isInteger(n)||n<1||n>5000)throw Error('对照局数需在 1 至 5000 之间')
  await mkdir('.cache',{recursive:true})
  for(const [rules,team,boss] of [['R2',2,'ace'],['R3',2,'ace'],['R3',1,'ace'],['R3',3,'elite']]){
    const {config}=await settings(['--team',String(team),'--seed',String(seed),'--rules',rules,'--boss',boss])
    const parts=Array.from({length:Math.min(n,4)},()=>[])
    for(let i=0;i<n;i++)parts[i%parts.length].push(seed+i)
    const rows=(await Promise.all(parts.map(ids=>new Promise((ok,no)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{code:bundle,config,ids}})
      w.once('message',ok);w.once('error',no)
      w.once('exit',code=>{if(code)no(Error('worker '+code))})
    })))).flat().sort((a,b)=>a.seed-b.seed)
    const avg=k=>+(rows.reduce((a,b)=>a+b[k],0)/n).toFixed(2)
    const count=f=>rows.filter(f).length
    const name=rules+'-'+team+'-'+boss
    const summary={wins:count(x=>x.winner==='team'),over15:count(x=>x.longest>=15),avgLongest:avg('longest'),
      vertical:avg('vertical'),near:avg('near'),merges:avg('merges'),duration:avg('seconds'),
      thirdStage:count(x=>x.phases.length===2),
      ...Object.fromEntries(['lance','salvo','sun'].map(w=>[w,count(x=>x.shots.some(v=>v[1]===w))])),
      ...Object.fromEntries(['过失速反咬','跃升翻顶','倒扣俯冲','加力脱离','折返截击'].map(w=>[w,count(x=>x.figures.some(v=>v[1]===w))]))}
    console.log(name,JSON.stringify(summary))
    await writeFile('.cache/duel-'+name+'.json',JSON.stringify({engine,config,summary,rows}))
  }
}
