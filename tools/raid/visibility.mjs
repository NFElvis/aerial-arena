// Cockpit line-of-sight proxy, not a renderer. The camera, zoom and HUD
// never feed into the simulation. Run up to two workers for local checks.
import {Worker,parentPort,workerData,isMainThread} from 'node:worker_threads'
import {once} from 'node:events'
import {writeFile,mkdir} from 'node:fs/promises'
import {dirname} from 'node:path'
import {buildEngine,loadEngine,settings} from './train.mjs'

const cone=Math.cos(35*Math.PI/180),range=1500
const round=n=>+n.toFixed(2)
function sample(e,config){
  const s=e.createRaid(config),a=s.p[0],p=s.p[1]
  const chapters=[1,2,3].map(stage=>({stage,start:null,ticks:0,living:0,seen:0,near:0,shots:0,damage:0,loss:0,minRange:null}))
  let sign=0,quiet=0,longest=0,turning=0
  const highlights=[],damageByWeapon={}
  while(!s.winner){
    const vx=a.vx,vz=a.vz,shots=a.shots,life=a.life,damage=s.damage[0]
    e.stepRaid(s)
    const phase=chapters[(a.stage??1)-1]
    phase.start??=round(s.tick/60)
    phase.ticks++;phase.shots+=a.shots-shots;phase.damage+=s.damage[0]-damage;phase.loss+=life-a.life
    const rate=Math.atan2(vx*a.vz-vz*a.vx,vx*a.vx+vz*a.vz)*60
    if(Math.abs(rate)>.15&&Math.abs(a.vy)<a.speed*.33){
      if(sign!==Math.sign(rate)){sign=Math.sign(rate);turning=0}
      quiet=0;turning++;longest=Math.max(longest,turning)
    }else if(++quiet>27){turning=0;sign=0}
    // "seen" tests the first 1.5 s after a manoeuvre, warning or launch.
    // For weapons this measures the *aircraft* in the lead pilot's sight,
    // not the missile's path, charge duration, trail or HUD indication.
    // "during" is for manoeuvres only and follows the actual control mode.
    for(const v of s.events)if(v.actor===0){
      if(v.type==='hit'){
        const key=v.weapon??'other'
        damageByWeapon[key]=(damageByWeapon[key]??0)+(v.value??0)
      }else if(['maneuver','warning','launch'].includes(v.type))
        highlights.push({tick:s.tick,stage:phase.stage,kind:v.type,name:v.detail,target:v.target,frames:0,during:0,alive:!!p.life})
    }
    if(!p.life)continue
    phase.living++
    const x=a.x-p.x,y=a.y-p.y,z=a.z-p.z,d=Math.hypot(x,y,z)
    phase.minRange=Math.min(phase.minRange??Infinity,d)
    const dot=(-(x*Math.sin(p.yaw)+z*Math.cos(p.yaw))*Math.cos(p.pitch)+y*Math.sin(p.pitch))/Math.max(d,1)
    if(d>range||dot<cone||s.tracks[1].sight?.tick!==s.tick)continue
    phase.seen++
    if(d<650)phase.near++
    for(let j=highlights.length-1;j>=0&&s.tick-highlights[j].tick<360;j--){
      const event=highlights[j]
      if(s.tick-event.tick<90)event.frames++
      if(event.kind==='maneuver'&&a.tactics?.mode&&a.tactics.since===event.tick)event.during++
    }
  }
  for(const c of chapters)if(c.minRange!==null)c.minRange=round(c.minRange)
  return {seed:config.seed,winner:s.winner,seconds:round(s.tick/60),longest:round(longest/60),crash:!!a.crashed,
    chapters,highlights,damageByWeapon}
}
function summary(rows){
  const mean=(list,f)=>list.length?round(list.reduce((sum,x)=>sum+f(x),0)/list.length):null
  const count=(list,f)=>list.filter(f).length
  const result={games:rows.length,teamWins:count(rows,r=>r.winner==='team'),seconds:mean(rows,r=>r.seconds),
    crashes:count(rows,r=>r.crash),longestTurn:mean(rows,r=>r.longest),over15:count(rows,r=>r.longest>15)}
  const weapons=[...new Set(rows.flatMap(r=>Object.keys(r.damageByWeapon)))]
  result.meanDamage=Object.fromEntries(weapons.map(k=>[k,mean(rows,r=>r.damageByWeapon[k]??0)]))
  result.stages=[1,2,3].map(stage=>{
    const chapters=rows.map(r=>r.chapters[stage-1]).filter(c=>c.ticks)
    const living=chapters.filter(c=>c.living)
    const events=rows.flatMap(r=>r.highlights).filter(v=>v.stage===stage&&v.alive)
    const visible=list=>({count:list.length,seen:count(list,v=>v.frames>=15),
      ...(list.some(v=>v.kind==='maneuver')?{during:count(list,v=>v.during>=15)}:{})})
    const modes=[...new Set(events.map(v=>v.name))]
    return {stage,reached:chapters.length,begin:mean(chapters,c=>c.start),seconds:mean(chapters,c=>c.ticks/60),
      attacks:mean(chapters,c=>c.shots),damage:mean(chapters,c=>c.damage),loss:mean(chapters,c=>c.loss),
      seenSec:mean(living,c=>c.seen/60),nearSec:mean(living,c=>c.near/60),pass:mean(living,c=>c.minRange),
      maneuvers:visible(events.filter(v=>v.kind==='maneuver')),launch:visible(events.filter(v=>v.kind==='launch')),
      highlights:Object.fromEntries(modes.map(name=>[name,visible(events.filter(v=>v.name===name))]))}
  })
  return result
}
if(isMainThread){
  const args=process.argv.slice(2)
  if(args.includes('--help'))console.log(`node tools/raid/visibility.mjs --rules R4 --team 1 --games 12 --seed 7100 --out .cache/r4-1.json
默认 R4，使用内置驾驶员，最多两个并行线程。结果为长机机鼻前方 35° 半角、1.5 公里内能通视的敌机，已阵亡长机不纳入。
seen 取机动开始、武器预警或发射后 1.5 秒内的敌机可见时长，不计算弹道和提示本身。
during 仅用于机动，取实际动作从开始到结束的可见时长。两种统计各自累计至少 0.25 秒计一次。`)
  else{
    if(args.some(x=>/^--(pilot|save|replay)/.test(x)))throw Error('此工具仅分析内置驾驶员')
    if(!args.some(x=>/^--rules(=|$)/.test(x)))args.push('--rules','R4')
    const {config,games,workers,out}=await settings(args)
    const bundle=await buildEngine(),rows=[]
    let index=0
    await Promise.all(Array.from({length:Math.min(workers,2)},async()=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{engine:bundle}})
      const send=()=>w.postMessage(index<games?{...config,seed:config.seed+index++}:null)
      w.on('message',r=>{rows.push(r);send()})
      send()
      const [code]=await once(w,'exit')
      if(code)throw Error('模拟进程意外结束')
    }))
    if(rows.length!==games)throw Error('对局数不全')
    rows.sort((a,b)=>a.seed-b.seed)
    const report=summary(rows)
    console.log(JSON.stringify(report))
    if(out){
      await mkdir(dirname(out),{recursive:true})
      await writeFile(out,JSON.stringify({config,report,rows},null,2))
    }
  }
}else{
  const e=await loadEngine(workerData.engine)
  parentPort.on('message',config=>config?parentPort.postMessage(sample(e,config)):parentPort.close())
}
