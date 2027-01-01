// Local pilot-vs-pilot experiment. The coach records outcomes after the step.
// Only the official openPilot sandbox observes or controls the aircraft.
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {dirname,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {createHash} from 'node:crypto'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {buildEngine,loadEngine,settings,play,practiceRound} from './train.mjs'
import {HZ} from '../../src/contestRules.ts'

const arenas=['coast','canyon','fjord','city','caldera','pillars']
const kits={
  whale:'orca:classic:MMMMSSLB',wasp:'wisp:classic:MMMMSSLB',crow:'raven:classic:MMMMSSLB',
  stock:'falcon:classic:MMMMSSLB',rush:'volt:classic:PPDDRRFF:comet',
  gun:'falcon:classic:PPSSSSFF:swift',beam:'falcon:laser:PPSSSSFF:swift',
  twin:'raven:classic:PPDDSSFF:twin',cut:'wisp:laser:PPSSSSFF:swift',
  close:'wisp:classic:PPSSSSFF:swift',pair:'raven:classic:PPDDRRBB:comet',
  range:'volt:heavy:LLLLLLBB:horizon',high:'falcon:classic:LLSSSSFF:horizon',
  clean:'falcon:laser:FFBB----',burst:'raven:stream:PPDDSSFF:twin'
}
const variants=['press','rush','brace','long','kite','cut','curve','hook']
const callsign={wing:'雁阵',flight:'双翼',auto:'内置标杆',guest:'外部参赛',press:'疾矢',brace:'疾矢·侧切',long:'疾矢·远击',
  rush:'疾矢·冲刺',cut:'疾矢·截击',kite:'疾矢·脱离',curve:'疾矢·长弯',hook:'疾矢·抢圈'}
const sum=values=>values.reduce((a,b)=>a+b,0)
const round=n=>+n.toFixed(2)
const digest=v=>createHash('sha256').update(v).digest('hex')
const save=async(path,value)=>{await mkdir(dirname(path),{recursive:true});await writeFile(path,JSON.stringify(value)+'\n','utf8')}
const help=`node tools/raid/r15-pilot-lab.mjs --a press@gun,rush@rush --b wing@stock --size 11,22 --seed 610151 --count 6 --seconds 120 --workers 4
--a / --b  逗号分隔的 程序@配装，双方所有选项两两比较。
程序 press、rush、brace、long、kite、cut、curve、hook 使用疾矢的不同打法。wing 雁阵，flight 双翼，auto 内置。guest 从 --guest 指定的脚本读取。
配装可用完整 机型:主炮:挂载:首选，或以下简写
${JSON.stringify(kits)}
--size 11,22,23,33  第一个数字为候选方人数，第二个为对照方。每个开局都交换红蓝。
--seed 首个开局，--count 组数，默认按顺序轮换六图，也可 --map 指定。
--plan 只检查排程。--out 路径 保存逐局结果。--reels 目录 导出并验证每局完整录像。
--rules 默认为 R14。需在仓库根目录运行。执行前请使用新文件名避免覆盖已有结果。`

async function pilotSource(id,path){
  if(id==='auto')return null
  if(variants.includes(id)){
    const source=await readFile('examples/raid/lance15.js','utf8')
    const pattern=/^const tactic='[a-z]+'$/m
    if(!pattern.test(source))throw Error('没有找到疾矢的打法开关')
    return source.replace(pattern,"const tactic='"+id+"'")
  }
  const file={wing:'examples/raid/wing14.js',flight:'examples/raid/flight.js',guest:path}[id]
  if(!file)throw Error('未知程序或缺少 --guest '+id)
  return readFile(file,'utf8')
}
const planSide=label=>{
  const [id,kit,extra]=label.split('@')
  if(!kit||extra)throw Error('需要 程序@配装')
  return {label,id,kit:kits[kit]??kit}
}

async function plan(v){
  const jobs=[],sources={},groups=new Set()
  const first=+v.seed,count=+v.count
  if(!Number.isSafeInteger(first)||!Number.isSafeInteger(count)||count<1||count>1000)throw Error('开局编号或组数不合法')
  if(v.map&&!arenas.includes(v.map))throw Error('未知地图')
  const candidates=v.a.split(',').map(planSide),opponents=v.b.split(',').map(planSide)
  for(const p of [...candidates,...opponents]){
    if(!Object.hasOwn(sources,p.id))sources[p.id]=await pilotSource(p.id,v.guest)
  }
  for(const a of candidates)for(const b of opponents)for(const size of v.size.split(',')){
    if(!/^[123]{2}$/.test(size))throw Error('人数应为 11 至 33')
    const label=a.label+' vs '+b.label+' '+size
    if(groups.has(label))throw Error('组别重复 '+label)
    groups.add(label)
    for(let k=0;k<count;k++)for(const swapped of [false,true]){
      const map=v.map??arenas[k%arenas.length],seed=first+k
      const n=Number(size[swapped?1:0]),m=Number(size[swapped?0:1])
      const [blue,red]=swapped?[b,a]:[a,b]
      const args=['--rules',v.rules,'--team',String(n),'--red',String(m),'--map',map,'--seed',String(seed),'--seconds',v.seconds]
      for(let i=1;i<=n;i++)args.push('--kit'+i,blue.kit)
      for(let i=1;i<=m;i++)args.push('--redKit'+i,red.kit)
      const {config}=await settings(args)
      if(v.reels){
        config.roster=config.team.map(()=>({name:callsign[blue.id]}))
        config.redRoster=config.rivals.map(()=>({name:callsign[red.id]}))
      }
      jobs.push({group:label,map,seed,config,side:swapped?'red':'blue',blue:blue.id,red:red.id})
    }
  }
  return {jobs,sources}
}

function report(row,job,trace){
  function team(side){
    const planes=row.planes.filter(p=>p.side===side)
    const byWeapon={}
    for(const p of planes)for(const [name,n] of Object.entries(p.byWeapon))byWeapon[name]=round((byWeapon[name]??0)+n)
    return {hp:round(sum(planes.map(p=>p.life))/planes.length),byWeapon,
      out:Math.min(...planes.map(p=>p.outAt??Infinity)),friendly:round(sum(planes.map(p=>p.friendly))),
      peak:Math.max(...planes.map(p=>p.usage?.peak??0)),...trace[side]}
  }
  const a=team(job.side),b=team(job.side==='red'?'blue':'red')
  const win=row.winner==='draw'?0:(row.winner==='team')===(job.side==='blue')?1:-1
  const first=a.out===b.out?0:a.out<b.out?-1:1
  return {group:job.group,seed:job.seed,map:job.map,side:job.side,win,first,
    seconds:row.seconds,atLimit:row.ticks===job.config.limit,reason:row.reason,retry:row.hostRetry,a,b}
}

async function game(engine,job,sources,saveTape){
  const pilots=[],config=job.config
  for(let id=0;id<config.team.length+config.rivals.length;id++){
    const source=sources[id>0&&id<=config.team.length?job.blue:job.red]
    if(source)pilots.push({id,source})
  }
  const stats=()=>({crash:0,launch:0,beyond:0,flares:0,opening:0,hitNear:0,hitFar:0})
  const trace={blue:stats(),red:stats()}
  const observed={...engine,stepRaid(s,c){
    engine.stepRaid(s,c)
    for(const e of s.events){
      const team=trace[s.sides[e.actor]?'blue':'red']
      if(e.type==='crash')team.crash++
      if(e.type==='flare')team.flares++
      if(e.type==='launch'){
        const x=s.p[e.actor],y=s.p[e.target],range=Math.hypot(x.x-y.x,x.y-y.y,x.z-y.z)
        team.launch++
        if(range>3000)team.beyond++
        if(team.firstLaunch===undefined)team.firstLaunch=Math.round(range)
      }
      if(e.type==='hit'&&s.sides[e.actor]!==s.sides[e.target]){
        if(s.tick<=HZ*20)team.opening+=e.value
        const x=s.p[e.actor],y=s.p[e.target],range=Math.hypot(x.x-y.x,x.y-y.y,x.z-y.z)
        if(range<600)team.hitNear+=e.value
        if(range>1800)team.hitFar+=e.value
      }
    }
  }}
  const result=await play(observed,config,pilots,saveTape)
  return {...result,trace}
}

function summary(rows){
  const out={}
  for(const [group,matches] of Object.entries(Object.groupBy(rows,r=>r.group))){
    const n=matches.length,count=fn=>matches.filter(fn).length
    const mean=fn=>round(sum(matches.map(fn))/n)
    const weapons={}
    for(const r of matches)for(const [w,k] of Object.entries(r.a.byWeapon))weapons[w]=(weapons[w]??0)+k
    const pairs=Object.values(Object.groupBy(matches,r=>r.seed))
    out[group]={n,w:count(r=>r.win>0),l:count(r=>r.win<0),d:count(r=>!r.win),
      sweep:pairs.filter(p=>p.every(r=>r.win>0)).length,swept:pairs.filter(p=>p.every(r=>r.win<0)).length,
      limit:count(r=>r.atLimit),firstLoss:count(r=>r.first<0),recover:count(r=>r.first<0&&r.win>0),
      seconds:mean(r=>r.seconds),hpDiff:mean(r=>r.a.hp-r.b.hp),first20Diff:mean(r=>r.a.opening-r.b.opening),
      friendly:sum(matches.map(r=>r.a.friendly)),crash:sum(matches.map(r=>r.a.crash)),
      longLaunch:sum(matches.map(r=>r.a.beyond)),hitNear:mean(r=>r.a.hitNear),hitFar:mean(r=>r.a.hitFar),
      launch:sum(matches.map(r=>r.a.launch)),flares:sum(matches.map(r=>r.a.flares)),peak:Math.max(...matches.map(r=>r.a.peak)),
      retries:count(r=>r.retry),weapons}
  }
  return out
}

async function main(){
  const defaults={a:'press@gun',b:'wing@stock',size:'11',seed:'610151',count:'6',seconds:'240',workers:'4',rules:'R14'}
  const params=Object.fromEntries(Object.entries(defaults).map(([k,value])=>[k,{type:'string',default:value}]))
  const {values:v}=parseArgs({options:{...params,guest:{type:'string'},map:{type:'string'},reels:{type:'string'},out:{type:'string'},plan:{type:'boolean'},help:{type:'boolean'}}})
  if(v.help)return console.log(help)
  if(!/^[1-4]$/.test(v.workers))throw Error('线程数 1 至 4')
  const {jobs,sources}=await plan(v)
  const fingerprints=Object.fromEntries(Object.entries(sources).map(([key,src])=>[key,src?digest(src):'internal']))
  if(v.plan)return console.log(JSON.stringify({groups:[...new Set(jobs.map(j=>j.group))],games:jobs.length,fingerprints}))
  const bytes=await buildEngine(),rows=[],workers=[],done={}
  let cursor=0
  const start=performance.now()
  try{
    await Promise.all(Array.from({length:Math.min(+v.workers,jobs.length)},()=>new Promise((resolveJob,reject)=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:{bytes,sources,tapes:!!v.reels}})
      workers.push(worker)
      const next=()=>{
        if(cursor===jobs.length)return resolveJob()
        const index=cursor++
        worker.postMessage({job:jobs[index],index})
      }
      worker.on('error',reject)
      worker.on('message',async({index,data,error,tape})=>{
        try{
          if(error)throw Error('对局 '+(index+1)+' '+error)
          rows[index]=data
          if(tape)await save(resolve(v.reels,String(index+1).padStart(4,'0')+'-'+data.seed+'-'+data.side+'.raid.json'),tape)
          const group=data.group
          done[group]=(done[group]??0)+1
          if(done[group]===2*(+v.count))console.log(group,JSON.stringify(summary(rows.filter(r=>r.group===group))[group]))
          next()
        }catch(e){reject(e)}
      })
      next()
    })))
  }finally{await Promise.all(workers.map(w=>w.terminate()))}
  const elapsed=round((performance.now()-start)/1000)
  if(v.out)await save(v.out,{options:v,fingerprints,engine:digest(bytes),elapsed,summary:summary(rows),rows})
  console.log(rows.length+' 局，耗时 '+elapsed+' 秒')
}

if(isMainThread)await main()
else{
  const e=await loadEngine(workerData.bytes)
  parentPort.on('message',async({job,index})=>{
    try{
      const {row,tape,trace}=await practiceRound(job.config,()=>game(e,job,workerData.sources,workerData.tapes))
      parentPort.postMessage({index,data:report(row,job,trace),tape})
    }catch(e){parentPort.postMessage({index,error:e.message})}
  })
}
