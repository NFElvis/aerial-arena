// Measure both the target's line of sight at release and the result of
// the actual round. Counting a charge, overflight or tracking inset here
// would overstate what the player would see from the chase camera.
import {buildEngine,loadEngine,settings} from './train.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {dirname} from 'node:path'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {once} from 'node:events'
const round=n=>Math.round(n*100)/100
function aspect(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.hypot(dx,dy,dz)
  const dot=(-(dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw))*Math.cos(a.pitch)+dy*Math.sin(a.pitch))/Math.max(.01,d)
  return Math.acos(Math.min(1,Math.max(-1,dot)))*180/Math.PI
}
function sample(engine,config){
  const s=engine.createRaid(config),[a,p]=s.p,shots=[],legs=[],damage={},refs=new Map()
  let stage=0,merged=0,entered=0,initial=0,closest=1e6,front=0,prev,turns=0
  let cobras=0,shoulders=0,volleys=0,splitWaves=0,second=0,departure=0,vent,live=0
  while(!s.winner){
    engine.stepRaid(s)
    if(a.stage===2){merged||=s.tick;second++}
    if(a.stage===3&&p.life)live++
    const leg=a.run?.leg
    if(leg==='extend'||leg==='reverse')departure++
    if(leg!==prev){
      if(leg)legs.push([leg,s.tick,a.run.target,Math.round(a.speed)])
      prev=leg
    }
    if(a.stage===3&&stage!==3){entered=s.tick;initial=Math.ceil(a.life)}
    stage=a.stage
    if(stage===3&&p.life){
      const dist=Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z)
      closest=Math.min(closest,dist)
      if(dist<=1500&&aspect(p,a)<=35&&s.tracks[1].sight?.tick===s.tick)front++
    }
    for(const e of s.events){
      if(e.actor===0&&e.type==='maneuver'&&e.detail==='眼镜蛇反咬')cobras++
      if(e.actor===0&&e.type==='launch'&&e.detail==='越肩霜刃')shoulders++
      if(e.actor===0&&e.type==='launch'&&e.weapon==='salvo')volleys++
      if(e.actor===0&&e.type==='hit')damage[e.weapon]=(damage[e.weapon]||0)+e.value
      if(e.type==='maneuver'&&stage===3)turns++
    }
    for(const q of s.projectiles){
      if(q.special==='salvo'&&q.rail===3&&q.born===s.tick&&a.arsenal?.spread)splitWaves++
      if(q.special!=='lance')continue
      const b=s.p[q.target]
      if(q.born===s.tick){
        const angle=aspect(b,a),counter=aspect(a,b),range=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
        const closure=((a.vx-b.vx)*(b.x-a.x)+(a.vy-b.vy)*(b.y-a.y)+(a.vz-b.vz)*(b.z-a.z))/range
        const frontal=angle<=35&&counter<=35&&closure>140&&s.tracks[q.target].sight?.tick===s.tick
        const shot={tick:s.tick,stage:a.stage,id:q.target,angle:round(angle),counter:round(counter),closure:round(closure),range:Math.round(range),
          frontal,leg,miss:9999,hit:0}
        refs.set(q.id,shot);shots.push(shot)
        vent=shot
      }
      const h=refs.get(q.id),x=b.x-q.x,y=b.y-q.y,z=b.z-q.z
      const dx=q.dx*q.pace-b.vx/60,dy=q.dy*q.pace-b.vy/60,dz=q.dz*q.pace-b.vz/60
      const u=Math.min(1,Math.max(0,(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz)))
      h.miss=Math.min(h.miss,round(Math.hypot(x-u*dx,y-u*dy,z-u*dz)))
    }
    for(const h of s.contacts)if(h.special==='lance'&&refs.has(h.id)){
      const v=refs.get(h.id)
      if(v.id===h.target)v.hit=h.power
      else v.blocked=true
    }
    if(vent&&a.vent&&s.p[vent.id].life){
      // A round fired before the dodge is a hit, not evidence of a reaction.
      // The muzzle time is recorded when the defending pilot actually fires.
      const src=s.p[vent.id]
      for(const q of s.projectiles)if(q.owner===vent.id&&q.born===s.tick&&q.kind==='bolt'&&s.tick>vent.tick+10){
        (vent.rounds??=new Set()).add(q.id)
        vent.fireAfter??=s.tick-vent.tick
      }
      if(s.tracks[vent.id].sight?.tick===s.tick&&s.tick>vent.tick+10&&aspect(src,a)<9&&Math.hypot(a.x-src.x,a.y-src.y,a.z-src.z)<1250)vent.aim=(vent.aim??0)+1
      for(const h of s.contacts)if(h.target===0&&h.owner>0&&h.power&&['hull','engine'].includes(h.part)){
        if(h.owner===vent.id){
          vent.weakHit=true
          if(vent.rounds?.has(h.id))vent.reply=true
        }else vent.wing=true
      }
    }
  }
  for(const h of shots)delete h.rounds
  return {merged,cobras,shoulders,volleys,splitWaves,seed:config.seed,winner:s.winner,duration:round(s.tick/60),reason:s.reason,entered,initial,hp:round(a.life),second,departure,live,
    front:round(front/60),closest:Math.round(closest),turns,damage,legs,shots,crash:a.crashed}
}
function summary(rows){
  const n=(list,f)=>list.filter(f).length
  const last=rows.filter(x=>x.entered),shots=rows.flatMap(x=>x.shots),face=shots.filter(x=>x.frontal)
  const mean=(list,f)=>round(list.reduce((a,b)=>a+f(b),0)/Math.max(1,list.length))
  const threats=rows.flatMap(x=>Object.keys(x.damage))
  const past=face.filter(x=>!x.hit&&!x.blocked)
  return {games:rows.length,wins:n(rows,r=>r.winner==='team'),clock:n(rows,r=>r.reason==='时间耗尽'),crashes:n(rows,r=>r.crash),
    p2:mean(rows.filter(r=>r.merged),r=>r.merged/60),p3:mean(last,r=>r.entered/60),
    cobras:rows.reduce((n,r)=>n+r.cobras,0),shoulders:rows.reduce((n,r)=>n+r.shoulders,0),
    volleys:rows.reduce((n,r)=>n+r.volleys,0),splitWaves:rows.reduce((n,r)=>n+r.splitWaves,0),
    avoided:past.length,aim:n(past,x=>x.aim>=9),counter:n(past,x=>x.weakHit),reply:n(past,x=>x.reply),wing:n(past,x=>x.wing),
    leadGames:n(rows,r=>r.shots.some(x=>x.frontal&&x.id===1)),noRail:n(rows,r=>!r.shots.length),
    leadFinal:n(rows,r=>r.shots.some(x=>x.stage===3&&x.frontal&&x.id===1)),
    opener:n(rows,r=>r.shots.some(x=>x.stage===1)),finalRail:n(rows,r=>r.shots.some(x=>x.stage===3)),
    phase2:mean(rows,r=>r.second/60),depart:mean(rows,r=>r.departure/60),
    draws:n(rows,r=>r.winner==='draw'),
    sec:mean(rows,r=>r.duration),final:last.length,life:mean(last,r=>r.initial),sight:mean(last,r=>r.front),
    legs:['extend','reverse','attack','pass'].map(k=>last.flatMap(r=>r.legs.filter(j=>j[0]===k)).length),
    rails:shots.length,hits:n(shots,h=>h.hit),face:face.length,frontHit:n(face,h=>h.hit),near:n(face,h=>!h.hit&&!h.blocked&&h.miss<70),
    leader:n(face,h=>h.id===1),gamesFront:n(rows,r=>r.shots.some(h=>h.frontal)),damage:Object.fromEntries([...new Set(threats)].map(k=>[k,mean(rows,r=>r.damage[k]||0)]))}
}
if(isMainThread){
  const args=process.argv.slice(2)
  if(!args.includes('--rules'))args.push('--rules','R5')
  const {config,games,workers,out}=await settings(args)
  const rows=[],engine=await buildEngine()
  let i=0
  await Promise.all(Array.from({length:Math.min(5,games,workers)},async()=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{engine}})
    const go=()=>w.postMessage(i<games?{...config,seed:config.seed+i++}:null)
    w.on('message',r=>{rows.push(r);go()})
    go()
    if((await once(w,'exit'))[0])throw Error('试飞线程异常')
  }))
  if(rows.length!==games)throw Error('局数异常')
  rows.sort((a,b)=>a.seed-b.seed)
  const report=summary(rows)
  console.log(config.rules,config.team.length,config.boss,JSON.stringify(report))
  if(out){
    await mkdir(dirname(out),{recursive:true})
    await writeFile(out,JSON.stringify({config,report,rows},null,2))
  }
}else{
  const engine=await loadEngine(workerData.engine)
  parentPort.on('message',c=>c?parentPort.postMessage(sample(engine,c)):parentPort.close())
}
