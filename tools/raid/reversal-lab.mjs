// Matched branches from real survey12.mjs starts. Both pilots fly again
// from tick zero, including their VM memories. The one experimental change
// is to defer the new nozzle cycle by five seconds. Never ship this switch
// in the flight model or change a recording to produce a demonstration.
// node tools/raid/reversal-lab.mjs survey.json engine.mjs pilot.js result.json [workers] [entry|pressure|close]
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import {loadEngine,practiceRound} from './train.mjs'
import {openPilot} from './pilot.mjs'
const sha=b=>createHash('sha256').update(b).digest('hex')
const dot=(p,x,y,z)=>-Math.cos(p.pitch)*(x*Math.sin(p.yaw)+z*Math.cos(p.yaw))+Math.sin(p.pitch)*y
const fixed=x=>Math.round(x*1000)/1000

async function fight(engine,config,source,move,delay){
  const s=engine.createRaid(config),a=s.p[0],vms=[],input=[]
  const row={events:[],gun:0,opportunity:0,held:0,tail:0,tempo:0,fire:0,beam:0,postBeam:0,incoming:0,outgoing:0,stalls:0,peak:0}
  const at=move.t,end=at+300
  try{
    for(let i=1;i<s.p.length;i++)vms[i]=await openPilot(source,config.seed,i,config.rules)
    while(!s.winner&&s.tick<end-1){
      if(s.tick===at-1){
        row.pre=sha(JSON.stringify(s))
        row.hp=fixed(a.life);row.speed=fixed(a.speed);row.reserve=fixed(a.boost)
        if(delay)a.drive.ready=end
      }
      if(s.tick%6===0)for(let i=1;i<s.p.length;i++){
        if(!s.p[i].life){input[i]=undefined;continue}
        try{input[i]=vms[i].tick(engine.senseRaid(s,i))}
        catch(e){throw Error('第 '+i+' 席 '+s.tick+' 帧，'+e.message)}
      }
      engine.stepRaid(s,input)
      if(s.tick<at)continue
      const k=s.tick-at
      if(!delay&&!k&&a.tactics?.mode!==move.m)throw Error('未重现原动作 '+move.t)
      row.tempo++
      row.peak=Math.max(row.peak,Math.round(a.alpha*180/Math.PI))
      if(a.stalled)row.stalls++
      let gun=false,inArc=false,tail=false
      for(let id=1;id<s.p.length;id++){
        const b=s.p[id]
        if(!a.life||!b.life||s.tracks[id].sight?.tick!==s.tick)continue
        const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,d=Math.max(1,Math.hypot(x,y,z))
        const nose=dot(a,x,y,z)/d,enemy=-dot(b,x,y,z)/d
        if(d<950&&nose<-.66913&&enemy>.93969)tail=true
        if(d<1100&&enemy>.99863)gun=true
        if(d<1240&&d>=58&&nose>.98481)inArc=true
      }
      if(tail)row.tail++
      if(gun)row.gun++
      if(inArc)row.opportunity++
      if(gun&&k<180)row.held++
      for(const e of s.events){
        if(e.type==='hit'){
          if(!e.actor&&e.target)row.outgoing+=e.value
          if(e.actor&&!e.target){
            row.incoming+=e.value
            if(e.weapon==='laser'){
              row.beam+=e.value
              if(k>=60&&k<180)row.postBeam+=e.value
            }
          }
        }
        if(e.type==='burst'&&e.weapon==='talon')row.fire++
        if(['kill','launch','maneuver','crash','burst','module'].includes(e.type)&&(!e.actor||e.type==='kill'||e.type==='crash'))
          row.events.push([k,e.type,e.target,e.detail])
      }
    }
    if(!row.pre)throw Error('没有抵达同一起点')
    row.life=fixed(a.life);row.finalSpeed=fixed(a.speed)
    row.result=s.winner
    return {row}
  }finally{for(const vm of vms)vm?.dispose()}
}
if(isMainThread){
  const [data,engine,pilot,out,n='5',mode='pressure']=process.argv.slice(2)
  const report=JSON.parse(readFileSync(data)),bytes=readFileSync(engine),source=readFileSync(pilot,'utf8')
  if(report.config.rules!=='R12'||sha(bytes)!==report.engineSha256||report.pilots.length!==report.config.team.length||
     report.pilots.some(p=>p.sha256!==sha(source))||!['entry','pressure','close'].includes(mode))throw Error('请核对 R12 报告、引擎、队伍程序和筛选条件')
  const jobs=report.rows.flatMap(r=>{
    const move=r.measure.moves.find(m=>mode==='entry'?m.m===15:m.m>=16&&(mode==='pressure'?m.pre>0:true))
    return move?[{seed:r.seed,move}]:[]
  })
  if(!jobs.length)throw Error('此报告没有符合条件的动作')
  const rows=[],pool=[]
  let i=0
  try{
    await Promise.all(Array.from({length:Math.min(8,Number(n),jobs.length)},()=>new Promise((resolve,reject)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{bytes,source,config:report.config},execArgv:[]})
      pool.push(w)
      const next=()=>w.postMessage(jobs[i++]??null)
      w.once('error',reject)
      w.once('exit',code=>code?reject(Error('worker exit '+code)):resolve())
      w.on('message',r=>{
        if(r.error)return reject(Error(r.error))
        rows.push(r);next()
      })
      next()
    })))
  }finally{await Promise.all(pool.map(w=>w.terminate()))}
  if(rows.length!==jobs.length)throw Error('对照场次不足')
  rows.sort((a,b)=>a.seed-b.seed)
  const summary={}
  for(const field of ['incoming','outgoing','held','tail','gun','opportunity','postBeam','fire','tempo','peak','stalls','finalSpeed']){
    summary[field]=['go','wait'].map(k=>fixed(rows.reduce((n,r)=>n+r[k][field],0)/rows.length))
  }
  for(const [name,condition] of Object.entries({hurt:r=>r.incoming>0,hit:r=>r.outgoing>0,fireGames:r=>r.fire>0,died:r=>!r.life,beamAgain:r=>r.postBeam>0})){
    summary[name]=['go','wait'].map(k=>rows.filter(r=>condition(r[k])).length)
  }
  console.log(mode,rows.length,summary)
  writeFileSync(out,JSON.stringify({engineSha256:sha(bytes),pilot:sha(source),config:report.config,mode,summary,rows})+'\n')
}else{
  const {bytes,source,config}=workerData,e=await loadEngine(bytes)
  parentPort.on('message',async item=>{
    if(!item)return parentPort.close()
    const {seed,move}=item,setup={...config,seed}
    try{
      const run=async delay=>(await practiceRound(setup,()=>fight(e,setup,source,move,delay))).row
      const go=await run(false),wait=await run(true)
      if(go.pre!==wait.pre||Math.abs(move.life-go.hp)>.01||Math.abs(move.in5-go.incoming)>.01||Math.abs(move.out5-go.outgoing)>.01)
        throw Error('无法对齐两个分支或原局后五秒')
      parentPort.postMessage({seed,tick:move.t,stage:move.stage,name:move.name,go,wait})
    }catch(e){parentPort.postMessage({error:seed+' '+String(e.stack).slice(0,370)})}
  })
}
