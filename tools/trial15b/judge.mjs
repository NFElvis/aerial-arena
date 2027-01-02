// Host only. All untrusted scripts enter through the frozen trainer's four
// QuickJS seats. No participant code is ever evaluated by this Node process.
import {createHash,randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,mkdirSync,renameSync,unlinkSync} from 'node:fs'
import {isAbsolute,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {Worker,parentPort,workerData} from 'node:worker_threads'

const ids=[...'ABCDEFG'],players=ids.slice(0,4),refs=ids.slice(4)
const maps=['coast','canyon','fjord','city','caldera','pillars']
const sha=b=>createHash('sha256').update(b).digest('hex')
const hash=o=>sha(JSON.stringify(o))
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const write=(path,obj)=>writeFileSync(path,JSON.stringify(obj)+'\n',{flag:'wx',flush:true})
const read=path=>JSON.parse(readFileSync(path,'utf8'))

export function schedule(seeds){
  check(Array.isArray(seeds)&&seeds.length===6&&Array.from(seeds).every(n=>Number.isInteger(n)&&n>=1&&n<=2147483647),'需要六个地图开局编号')
  const games=[]
  for(const [i,a] of ids.entries())for(const b of ids.slice(i+1))
    for(const [m,map] of maps.entries())for(const [blue,red] of [[a,b],[b,a]])
      games.push({id:games.length+1,blue,red,map,seed:seeds[m]})
  return games
}

function plans(teams){
  const out={}
  for(const name of ids){
    const t=teams?.[name]
    check(t?.default&&t?.sources,'缺少 '+name+' 队完整交卷')
    out[name]={}
    for(const map of maps){
      const p=t.maps?.[map]??t.default
      check(Array.isArray(p.pilots)&&p.pilots.length===2&&Array.isArray(p.kits)&&p.kits.length===2&&
        p.kits.every(k=>typeof k==='string')&&['cruise','pincer','trail','cover'].includes(p.entry),name+' 队 '+map+' 出场方案异常')
      const source=Array.from(p.pilots,k=>{
        const src=Object.hasOwn(t.sources,k)&&t.sources[k]
        check(typeof k==='string'&&typeof src==='string'&&src.trim()&&src.length<=32768,name+' 队 '+map+' 机位缺少有效源码')
        return src
      })
      out[name][map]={entry:p.entry,kits:[...p.kits],pilots:[...p.pilots],source}
    }
  }
  return out
}
const nameOf=g=>String(g.id).padStart(3,'0')+'-'+g.blue+g.red+'-'+g.map
const len=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)
const looking=(p,q)=>((q.x-p.x)*p.vx+(q.y-p.y)*p.vy+(q.z-p.z)*p.vz)/Math.max(1,p.speed*len(p,q))
const guns=new Set(['stream','pod','classic','laser','heavy'])
const blueSeat=n=>n===1||n===2
const teammate=n=>[3,2,1,0][n]

// Read the authoritative post-step state only. No camera data or extra pilot
// calls. Turn and shot geometry use the R15B lab's 0.25 s and damage windows.
function observe(){
  const turns=[],recent=[],peaks=[]
  const stats={damage:0,headOn:0,firstDamageTick:null,firstHeadOn:false,earlyDamage:0,
    crossfire:0,cover:0,dive:0,missileDamage:0,gunDamage:0,longestTurn:0,lastDamageTick:null,
    firstOutTick:null,firstDown:null,comeback:false,crashes:0,ground:0,requests:0,radio:0,launches:0}
  return {stats,record(s){
    const ps=s.p,t=s.tick
    if(t===1||t%15===0)for(const [i,p] of ps.entries()){
      if(!p.life)continue
      peaks[i]=Math.max(peaks[i]??p.y,p.y)
      const r=turns[i]??={yaw:p.yaw,dir:0,time:0}
      const d=p.yaw-r.yaw,dyaw=Math.atan2(Math.sin(d),Math.cos(d))
      const close=ps.some((q,j)=>q.life&&blueSeat(i)!==blueSeat(j)&&s.network.lines[i][j].sight?.tick===t&&len(p,q)<950)
      const dir=close&&Math.abs(p.vy)<40&&Math.abs(dyaw)>.04?Math.sign(dyaw):0
      r.time=dir&&r.dir===dir?r.time+.25:0
      r.yaw=p.yaw;r.dir=dir
      stats.longestTurn=Math.max(stats.longestTurn,r.time)
    }
    for(const {actor:i,target:j,value:v,type,weapon} of s.events){
      if(type==='crash'){stats.crashes++;if(ps[j].crashed)stats.ground++}
      if(type==='request')stats.requests++
      if(type==='radio')stats.radio++
      if(type==='launch')stats.launches++
      if(type==='kill'||type==='crash'){
        const down=blueSeat(j)?'blue':'red'
        if(stats.firstOutTick===null){stats.firstOutTick=t;stats.firstDown=down}
        else if(t===stats.firstOutTick&&down!==stats.firstDown)stats.firstDown='both'
      }
      if(type!=='hit'||blueSeat(i)===blueSeat(j)||!(v>0))continue
      const a=ps[i],b=ps[j],mate=teammate(i),p=ps[mate]
      const head=a.life>0&&looking(a,b)>.8660254&&looking(b,a)>.8660254
      if(stats.firstDamageTick===null){stats.firstDamageTick=t;stats.firstHeadOn=head}
      stats.lastDamageTick=t
      stats.damage+=v
      if(head)stats.headOn+=v
      if(t<=1200)stats.earlyDamage+=v
      stats[guns.has(weapon)?'gunDamage':'missileDamage']+=v
      if(peaks[i]-a.y>240&&a.vy< -26)stats.dive+=v
      if(p.life&&s.target[j]===mate&&len(b,p)<1600&&looking(b,p)>.866&&looking(p,b)<-.35)stats.cover+=v
      const prev=recent[mate],xyz=[a.x-b.x,a.y-b.y,a.z-b.z],d=len(a,b)
      if(d&&prev?.j===j&&t-prev.t<300&&prev.d&&xyz.reduce((n,x,k)=>n+x*prev.xyz[k],0)<.5*d*prev.d)stats.crossfire+=v
      recent[i]={t,j,d,xyz}
    }
    if(s.winner){
      stats.comeback=stats.firstDown==='blue'&&s.winner==='team'||stats.firstDown==='red'&&s.winner==='boss'
      stats.timedOut=t===s.config.limit
      stats.quietTail=stats.lastDamageTick===null?null:(t-stats.lastDamageTick)/60
    }
  }}
}

async function lineup(trainer,g,book,seconds){
  const plans=[book[g.blue][g.map],book[g.red][g.map]]
  const args=['--rules','R15B','--team','2','--red','2','--games','1','--map',g.map,'--seed',String(g.seed),'--seconds',String(seconds)]
  const pilots=[]
  for(const [side,p] of plans.entries()){
    args.push(side?'--redEntry':'--entry',p.entry)
    for(let n=0;n<2;n++){
      args.push((side?'--redKit':'--kit')+(n+1),p.kits[n])
      pilots.push({id:[[1,2],[0,3]][side][n],source:p.source[n]})
    }
  }
  const {config}=await trainer.settings(args)
  const titles=team=>[1,2].map(n=>({name:team+'-'+n}))
  config.roster=titles(g.blue);config.redRoster=titles(g.red)
  return {config,pilots}
}

// A host exception must not become a loss. Only recognized guest faults are
// punishable. Replay a failure with the other team evaluated first to detect
// same-frame faults on both sides without giving the first seat priority.
function pilotFault(error,g){
  const m=/^第 ([0-3]) 席(?: ([0-9]+) 帧|(初始化失败))，([\s\S]+)$/u.exec(error.message)
  if(!m||!(/^(请检查语法并定义 pilot|pilot |驾驶决策超过预算|程序初始化超过预算|无法读取操作对象|操作对象无法解析|目标编号不合法|R14 及以上 request|只有长机|未知的|pointer |select 必须|radio |radio\.|整条|电文|[a-zA-Z]+ 的类型)/u.test(m[4])))throw error
  const seat=Number(m[1])
  return {seat,side:blueSeat(seat)?g.blue:g.red,tick:m[3]?-1:Number(m[2]),message:m[4].slice(0,160)}
}
async function game(trainer,e,book,g,seconds){
  const {config,pilots}=await lineup(trainer,g,book,seconds)
  const {row,tape}=await trainer.practiceRound(config,async()=>{
    const observer=observe()
    const watched={...e,stepRaid(s,cmd){e.stepRaid(s,cmd);observer.record(s)}}
    try{
      const {row,tape}=await trainer.play(watched,config,pilots,true)
      check(tape.format==='AA-R15B'&&tape.config.seed===g.seed&&hash(tape.config)===hash(config),'回放席位与对局不符')
      const winner=row.winner==='team'?g.blue:row.winner==='boss'?g.red:null
      return {row:{winner,score:winner?[+(winner===g.blue),+(winner===g.red)]:[.5,.5],run:row,tactics:observer.stats},tape}
    }catch(error){
      const first=pilotFault(error,g)
      let second
      try{await trainer.play(e,config,[...pilots.slice(2),...pilots.slice(0,2)],false)}
      catch(next){second=pilotFault(next,g)}
      check(second&&second.tick===first.tick,'程序异常未能复现')
      const faults=second.side===first.side?[first]:[first,second]
      const score=[g.blue,g.red].map(t=>+!faults.some(f=>f.side===t))
      return {row:{winner:score[0]?g.blue:score[1]?g.red:null,score,faults}}
    }
  })
  return {row:{...g,...row},tape}
}

if(workerData?.trial15b===true){
  const {book,engine,bytes,seconds}=workerData
  const trainer=await import(pathToFileURL(engine))
  const e=await trainer.loadEngine(bytes)
  parentPort.on('message',async g=>{
    try{parentPort.postMessage(await game(trainer,e,book,g,seconds))}
    catch(error){parentPort.postMessage({error:error.message.slice(0,320)})}
  })
}

// Publish a game only after its replay and result have both reached disk.
// An interrupted write leaves an unreferenced temporary directory.
function commitGame(out,key,data){
  const {row,tape}=data
  const folder=join(out,'games',nameOf(row))
  const tmp=folder+'.part-'+randomUUID()
  mkdirSync(tmp)
  if(tape){
    const filename='full.raid.json'
    const payload=JSON.stringify(tape)+'\n'
    writeFileSync(join(tmp,filename),payload,{flag:'wx',flush:true})
    row.replay={path:'games/'+nameOf(row)+'/'+filename,sha256:sha(payload),signature:tape.signature}
  }
  write(join(tmp,'result.json'),{key,row,digest:hash({key,row})})
  renameSync(tmp,folder)
  return row
}
function resumeGame(out,key,g){
  const folder=join(out,'games',nameOf(g))
  if(!existsSync(folder))return
  const saved=read(join(folder,'result.json')),row=saved.row
  check(saved.key===key&&saved.digest===hash({key,row})&&Object.keys(g).every(k=>row[k]===g[k]),'断点对局不匹配 '+g.id)
  if(row.replay){
    const payload=readFileSync(join(folder,'full.raid.json'))
    check(sha(payload)===row.replay.sha256,'断点录像不匹配 '+g.id)
  }else check(row.faults?.length,'缺少录像或判罚 '+g.id)
  return row
}
function table(rows,seats,opponents){
  const totals=seats.map(team=>{
    const t={team,games:0,points:0,wins:0,draws:0,losses:0,faults:0}
    for(const r of rows){
      const idx=[r.blue,r.red].indexOf(team)
      if(idx<0||!opponents.includes(idx?r.blue:r.red))continue
      const p=r.score[idx]
      t.games++;t.points+=p
      t[p===1?'wins':p===.5?'draws':'losses']++
      if(r.faults?.some(f=>f.side===team))t.faults++
    }
    return t
  }).sort((a,b)=>b.points-a.points)
  totals.forEach((r,i)=>{r.rank=i&&r.points===totals[i-1].points?totals[i-1].rank:i+1})
  return totals
}

function metrics(rows){
  const scored=rows.flatMap(r=>r.tactics?[r.tactics]:[])
  const count=f=>scored.filter(f).length
  const sum=k=>scored.reduce((s,t)=>s+t[k],0)
  return {
    games:rows.length,simulated:scored.length,forfeits:rows.length-scored.length,
    hostRetries:rows.filter(r=>r.hostRetry).length,
    withDamage:count(t=>t.firstDamageTick!==null),firstHeadOn:count(t=>t.firstHeadOn),
    crossfire:count(t=>t.crossfire>0),cover:count(t=>t.cover>0),dive:count(t=>t.dive>0),
    circle15s:count(t=>t.longestTurn>=15),quiet35s:count(t=>t.quietTail>=35),
    comeback:count(t=>t.comeback),timedOut:count(t=>t.timedOut),crash:count(t=>t.crashes>0),
    damage:sum('damage'),headOnDamage:sum('headOn'),earlyDamage:sum('earlyDamage'),missileDamage:sum('missileDamage')
  }
}

function render(r){
  const lines=['# R15B 双机测试 · '+(r.mode==='rehearsal'?'离线演练，不计成绩':'计分结果'),'',
    '共 '+r.games+' 场。胜 1 分、平 0.5 分。队内任一机位程序违规，本局该队 0 分。同帧双方违规，双方 0 分。同分并列。','']
  for(const [label,table] of [['参赛队主榜',r.standings],['参赛队对固定陪测队',r.benchmarks],['全体对照',r.all]]){
    lines.push('## '+label,'','| 排名 | 席位 | 场次 | 胜 | 平 | 负 | 判负 | 分数 |','|---:|---|---:|---:|---:|---:|---:|---:|')
    for(const t of table)lines.push('| '+[t.rank,t.team,t.games,t.wins,t.draws,t.losses,t.faults,t.points].join(' | ')+' |')
    lines.push('')
  }
  lines.push('## 对局观察','','| 范围 | 实战 | 迎头首伤 | 双向命中 | 掩护命中 | 俯冲命中 | 盘旋 ≥15 秒 | 逆转 | 到时 |','|---|---:|---:|---:|---:|---:|---:|---:|---:|')
  for(const [label,t] of [['参赛队互赛',r.mainMetrics],['全部',r.metrics]])
    lines.push('| '+[label,t.simulated,t.firstHeadOn,t.crossfire,t.cover,t.dive,t.circle15s,t.comeback,t.timedOut].join(' | ')+' |')
  lines.push('','表中按局统计，程序判负不计入轨迹样本。双向命中与掩护按飞行方位估计，不能直接说明程序意图。逆转表示先单方减员后获胜。','',
    '## 对局索引','','| 场 | 蓝 | 红 | 地图 | 开局 | 胜方 | 秒 | 留档 |','|---:|---|---|---|---:|---|---:|---|')
  for(const t of r.rows)lines.push('| '+[t.id,t.blue,t.red,t.map,t.seed,t.winner??(t.faults?'双负':'平局'),t.run?.seconds??'—',
    t.replay?'[录像]('+t.replay.path+')':'[判罚](games/'+nameOf(t)+'/result.json)'].join(' | ')+' |')
  return lines.join('\n')+'\n'
}

async function pool(options,jobs,n,append){
  const active=[]
  let at=0
  try{
    await Promise.all(Array.from({length:Math.min(n,jobs.length)},()=>new Promise((resolve,reject)=>{
      const worker=new Worker(new URL(import.meta.url),{execArgv:[],workerData:options})
      active.push(worker)
      let job
      function next(){
        job=jobs[at++]
        if(job)worker.postMessage(job)
        else resolve()
      }
      worker.once('error',reject)
      worker.once('exit',()=>{if(job)reject(Error('裁判线程中断 '+job.id))})
      worker.on('message',data=>{
        try{
          if(data.error)throw Error('第 '+job.id+' 场裁判中断，'+data.error)
          check(Object.keys(job).every(k=>data.row[k]===job[k]),'裁判线程场号不符')
          append(data)
          next()
        }catch(e){reject(e)}
      })
      next()
    })))
  }finally{await Promise.all(active.map(w=>w.terminate()))}
}

function lockDirectory(out){
  const lock=join(out,'.judge.lock')
  if(existsSync(lock)){
    const old=read(lock)
    check(Number.isInteger(old.pid)&&old.pid>0,'裁判锁异常')
    try{process.kill(old.pid,0);throw Error('有裁判正在运行，进程 '+old.pid)}
    catch(e){if(e.code!=='ESRCH')throw e}
    renameSync(lock,lock+'.interrupted-'+randomUUID())
  }
  write(lock,{pid:process.pid})
  return ()=>unlinkSync(lock)
}
function replaceReport(out,filename,body){
  const path=join(out,filename),tmp=path+'.part-'+randomUUID()
  writeFileSync(tmp,body,{flag:'wx',flush:true})
  renameSync(tmp,path)
}

async function run({teams,seeds,out,engine,workers=4,onProgress},mode,seconds,limit){
  check(isAbsolute(out)&&isAbsolute(engine),'需使用绝对路径')
  check(Number.isInteger(workers)&&workers>=1&&workers<=16,'裁判线程数应为 1 到 16')
  check(Number.isInteger(seconds)&&seconds>0&&seconds<=150&&Number.isInteger(limit)&&limit>=1&&limit<=252,'排程长度或时限错误')
  const games=schedule(seeds).slice(0,limit),book=plans(teams)
  const trainer=await import(pathToFileURL(engine))
  const bytes=await trainer.buildEngine()
  // The judge consumes only the host copy of the portable trainer.
  const manifest={format:'AA-R15B-trial-1',mode,seconds,games,engine:sha(bytes),trainer:sha(readFileSync(engine)),
    judge:sha(readFileSync(fileURLToPath(import.meta.url))),teams:Object.fromEntries(ids.map(team=>[team,hash(book[team])]))}
  const key=hash(manifest)
  mkdirSync(out,{recursive:true})
  const release=lockDirectory(out)
  try{
    const path=join(out,'manifest.json')
    if(existsSync(path))check(hash(read(path))===key,'开局、裁判、赛制或交卷已变化，不能复用此赛区')
    else{
      check(!existsSync(join(out,'games')),'缺少赛区清单')
      const tmp=path+'.part-'+randomUUID()
      write(tmp,manifest);renameSync(tmp,path)
    }
    mkdirSync(join(out,'games'),{recursive:true})
    const rows=games.map(g=>resumeGame(out,key,g)),pending=games.filter(g=>!rows[g.id-1])
    let done=games.length-pending.length
    await pool({trial15b:true,book,bytes,engine,seconds},pending,workers,data=>{
      const row=commitGame(out,key,data)
      rows[row.id-1]=row
      done++
      onProgress?.(done,games.length,structuredClone(row))
    })
    check(done===games.length,'裁判未完成全部对局')
    const report={key,mode,games:done,standings:table(rows,players,players),benchmarks:table(rows,players,refs),
      all:table(rows,ids,ids),metrics:metrics(rows),mainMetrics:metrics(rows.filter(t=>players.includes(t.blue)&&players.includes(t.red))),rows}
    replaceReport(out,'results.md',render(report))
    replaceReport(out,'results.json',JSON.stringify(report)+'\n')
    return report
  }finally{release()}
}

export function judge(options){return run(options,'match',150,252)}
export function rehearse(options){return run(options,'rehearsal',options.seconds??1,options.limit??252)}
