// Post-step telemetry. No values from the observer are passed to either pilot.
// node tools/raid/survey12.mjs path.json --rules R12 --games 50 --seed 3214101 --all examples/raid/flight.js
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {createHash} from 'node:crypto'
import {buildEngine,loadEngine,play,practiceRound,settings,summarize} from './train.mjs'

const rnd=n=>Math.round(n*100)/100
const deg=180/Math.PI
const dot=(p,x,y,z)=>-Math.cos(p.pitch)*(x*Math.sin(p.yaw)+z*Math.cos(p.yaw))+Math.sin(p.pitch)*y
function inspect(engine,config,pilots,save){
  const hits=[],moves=[],bursts=[],kills=[],cues=[],events=[],track=[]
  const tail=[],aim=[],maxTail=[],maxAim=[]
  let first,merge,turn,visible,peak=0,low=500,crash,aimTime=0,entry,started,win3,firstExit
  const pre=engine.createRaid(config)
  const a0=pre.p[0]
  const d0=rnd(Math.hypot(a0.x-pre.p[1].x,a0.y-pre.p[1].y,a0.z-pre.p[1].z))
  const dy=rnd(a0.y-pre.p[1].y)
  const watch={...engine,stepRaid(s,commands){
    const a=s.p[0],hp=a.life,v0=a.speed,energy=a.boost
    const start=s.p.slice(1).filter(b=>b.life>0).length
    engine.stepRaid(s,commands)
    const t=s.tick,c=a.tactics
    if(s.phase?.merge!=null)merge??=s.phase.merge
    if(s.tracks[1].sight?.tick===t)visible??=t
    if(t===900)entry=[a.life,s.damage[0],a.speed,a.boost].map(rnd)
    if(t===1800)win3=[a.life,s.damage[0],a.speed,a.boost].map(rnd)
    peak=Math.max(peak,a.normalG)
    low=Math.min(low,a.speed)
    let best=-1,threat=-1,tailHere=false
    for(let i=1;i<s.p.length;i++){
      const b=s.p[i]
      const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,d=Math.max(1,Math.hypot(x,y,z))
      const nose=dot(a,x,y,z)/d,other=-dot(b,x,y,z)/d
      const live=b.life&&a.life&&s.tracks[i].sight?.tick===t
      if(live&&d>58&&d<1240){
        best=Math.max(best,nose)
        threat=Math.max(threat,other)
      }
      const behind=live&&d<950&&nose<-.66913060636&&other>.93969262078
      if(behind)tailHere=true
      tail[i]=behind?(tail[i]??0)+1:0
      aim[i]=live&&d<1100&&other>.99863?(aim[i]??0)+1:0
      maxTail[i]=Math.max(maxTail[i]??0,tail[i])
      maxAim[i]=Math.max(maxAim[i]??0,aim[i])
    }
    if(best>.985)aimTime++
    if(merge&&!firstExit&&best>.985&&t>merge+36)firstExit=t
    if(t%3===0)track.push([t,best,threat,tailHere])
    for(const e of s.events){
      const {type:k,actor:i,target:j,weapon:w,detail:d,value:q}=e
      if(k==='hit'){
        if(!j&&i)first??=t
        hits.push([t,i,j,w,q]);continue
      }
      if(k==='maneuver'&&!i&&c?.since===t&&c.mode&&turn?.t!==t){
        turn={t,name:d,m:c.mode,id:j,n:start,life:rnd(hp),v:rnd(v0),power:rnd(energy),stage:a.stage,side:c.side,
          bank:rnd(a.bank*deg),ticks:0,extra:0,g:0,alpha:0,rate:0,min:rnd(v0),max:rnd(v0)}
        moves.push(turn)
      }
      if(k==='burst'&&w==='talon')bursts.push([t,j,q,a.stage])
      if(k==='warning'&&w==='talon')cues.push([t,j,q])
      if(k==='kill'&&!i)kills.push([t,j,w])
      if(k==='crash'&&!i)crash=[t,d]
      if(['module','launch','maneuver','phase','crash','kill','warning','flare'].includes(k))
        events.push([t,k,i,j,w,d])
    }
    if(turn&&c?.mode===turn.m&&c.since===turn.t){
      turn.ticks++
      if(Math.abs(c.extraMoment)>1e-6)turn.extra++
      turn.g=Math.max(turn.g,rnd(a.normalG));turn.alpha=Math.max(turn.alpha,rnd(a.alpha*deg))
      turn.rate=Math.max(turn.rate,rnd(Math.abs(a.pitchVelocity)*deg))
      turn.min=Math.min(turn.min,rnd(a.speed));turn.max=Math.max(turn.max,rnd(a.speed))
      turn.end=rnd(a.speed)
    }else turn=null
  }}
  return play(watch,config,pilots,save).then(({row,tape})=>{
    for(const m of moves){
      const from=m.t
      const dmg=(test,lo,hi)=>rnd(hits.reduce((sum,[t,i,j,w,p])=>sum+(t>=from+lo&&t<from+hi&&test(i,j,w)?p:0),0))
      const pre=(i,j,w)=>!j&&i&&w==='laser'
      m.pre=dmg(pre,-60,0);m.later=dmg(pre,60,180);m.beam=dmg(pre,0,180)
      m.in5=dmg((i,j)=>!j&&i,0,300);m.out5=dmg(i=>!i,0,300)
      m.talon=bursts.some(([t])=>t>=from&&t<from+300);m.hit=dmg((i,j,w)=>!i&&w==='talon',0,300)
      const arc=track.filter(([t])=>t>=from&&t<from+300)
      m.shot=3*arc.filter(([,b])=>b>.985).length
      m.under=3*arc.filter(([t,,q])=>q>.99863&&t<from+180).length
      m.tail=3*arc.filter(([t,,,q])=>q&&t<from+180).length
    }
    const talon=hits.filter(([,i,,w])=>!i&&w==='talon').map(([t,,j,,v])=>[t,j,v])
    const lethal=kills.filter(([,j,w])=>w==='talon').map(([t,j])=>{
      const h=talon.filter(([q,k])=>k===j&&q>t-60&&q<=t)
      return [t,j,h.length,h.reduce((a,b)=>a+b[2],0)]
    })
    return {row:{...row,measure:{d0,dy,visible,first,merge,entry,win3,firstExit,aimTime,peak:rnd(peak),low:rnd(low),crash,
      longest:Math.max(...maxTail.slice(1)),aligned:Math.max(...maxAim.slice(1)),moves,events,bursts,cues,talon,lethal}},tape}
  })
}
if(isMainThread){
  const [out,...args]=process.argv.slice(2)
  const {workers,games,config,pilots,replay,save}=await settings(args)
  if(!out||!out.endsWith('.json')||config.boss==='spar')throw Error('请提供战报文件和王牌难度')
  const bytes=process.env.SNAPSHOT?readFileSync(process.env.SNAPSHOT):await buildEngine()
  const rows=new Array(games),pool=[]
  let n=0,k=0,reel
  const hash=createHash('sha256').update(bytes).digest('hex')
  if(process.env.WRITE_ENGINE)writeFileSync(process.env.WRITE_ENGINE,bytes)
  const start=performance.now()
  try{
    await Promise.all(Array.from({length:workers},()=>new Promise((resolve,reject)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{bytes,config,pilots,replay},execArgv:[]})
      pool.push(w)
      const next=()=>w.postMessage(n<games?config.seed+n++:null)
      w.once('exit',code=>code?reject(Error('exit '+code)):resolve())
      w.on('error',reject)
      w.on('message',({error,row,tape})=>{
        if(error)return reject(Error(error))
        rows[row.seed-config.seed]=row
        if(tape)reel=tape
        if(++k%50===0)console.log(out,k,games)
        next()
      })
      next()
    })))
  }finally{await Promise.all(pool.map(w=>w.terminate()))}
  if(k!==games||save&&!reel)throw Error('场次或录像不全')
  const store=(path,v)=>{mkdirSync(dirname(path),{recursive:true});writeFileSync(path,JSON.stringify(v)+'\n')}
  const summary=summarize(rows,config)
  store(out,{config,workers,pilots:pilots.map(({id,name,sha256})=>({id,name,sha256})),engineSha256:hash,summary,rows})
  if(save)store(save,reel)
  console.log(out,'胜',summary.wins,'平',summary.draws,'时长',summary.medianSeconds,'触地/碰撞',rows.filter(r=>r.measure.crash).length,'耗时',rnd((performance.now()-start)/1000))
}else{
  const {bytes,config,pilots,replay}=workerData,engine=await loadEngine(bytes)
  parentPort.on('message',async seed=>{
    if(seed===null)return parentPort.close()
    try{
      const result=await practiceRound(config,()=>inspect(engine,{...config,seed},pilots,seed===replay))
      parentPort.postMessage(result)
    }catch(e){parentPort.postMessage({error:seed+' '+String(e.stack).slice(0,600)})}
  })
}
