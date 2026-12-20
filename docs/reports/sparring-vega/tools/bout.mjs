// Round-2 stand-in referee ("pretend 旅者 is seat B"). Not an official tool; see README.md.
// Round-2 stand-in referee for seat A. Runs games with the event's sealed pilot-worker (AA enabled).
// usage (cwd = contestant Work):
//   node bout.mjs practice [--file=entrant.pilot.js] [--vs=v1-B|cross|circle|extend|pressure|all|all-opponents|self]
//        [--other=prev.pilot.js] [--map=all|coast|...] [--lane=1..4] [--pairs=1] [--seed=1] [--tapes] [--jobs=8]
//   node bout.mjs check [--file=try.pilot.js]
//   node bout.mjs halftime <outDir> <firstFile>      (organiser only)
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {join,resolve,dirname} from 'node:path'
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'

// Repo root is four levels up from this file. AA_CUP points at an event created by tools/duet/setup.mjs
// (its private/pilot-worker.cjs is the sealed, AA-enabled runner). Default: versions/duets/sonnet-bench1.
const REPO=resolve(dirname(fileURLToPath(import.meta.url)),'../../../..')
const CUP=resolve(process.env.AA_CUP??join(REPO,'versions/duets/sonnet-bench1'))
const COACH={cross:'gull',circle:'wick',extend:'post',pressure:'bell','v1-B':'voyager'}
const MAPS=['coast','canyon','fjord','city','caldera','pillars']
const u=p=>pathToFileURL(join(REPO,p)).href
const ev=JSON.parse(readFileSync(join(CUP,'private/event.json'),'utf8'))
const judge=ev.judge

async function engine(){
  const {register}=await import(u('src/contest.ts'))
  const {builtinPilot}=await import(u('tools/builtin-pilot.mjs'))
  const {loadRunner}=await import(u('tools/duet/open/host.mjs'))
  const {analyse,publicTape}=await import(u('tools/invite/review.mjs'))
  return {register,builtinPilot,run:loadRunner(CUP,judge).recordContest,analyse,publicTape}
}
function drawFor(salt,map,lane,i){
  const key=createHmac('sha256','bout').update(String(salt)).digest('hex')
  const hash=d=>createHmac('sha256',key).update(d).digest('hex')
  const prefix=['S1',map,lane].join('/'),code=hash(prefix+'/'+i)
  const orientation=(parseInt(hash(prefix+'/end').slice(0,2),16)+i)&1
  return ((parseInt(code.slice(0,2),16)&248)|((lane-1)<<1)|orientation).toString(16).padStart(2,'0')+code.slice(2,32)
}

// ---- child: run a list of games, print rows as JSON
if(process.argv[2]==='--child'){
  const job=JSON.parse(readFileSync(process.argv[3],'utf8'))
  const E=await engine()
  const cache={}
  const entry=async spec=>cache[spec]??=await E.register(spec.startsWith('ace:')?E.builtinPilot(spec.slice(4)):readFileSync(spec,'utf8'))
  const out=[]
  for(const g of job.games){
    const me=await entry(job.me),op=await entry(g.op)
    const pair=g.swap?[op,me]:[me,op]
    const r=await E.run(pair,g.map,g.draw,judge,()=>{})
    const game={no:g.no,map:g.map,lane:g.lane,draw:g.draw,blue:g.swap?g.label:'ME',red:g.swap?'ME':g.label,swap:g.swap}
    const {summary,events}=E.analyse(r,game,{detail:true})
    if(job.tapes){mkdirSync(job.tapes,{recursive:true});writeFileSync(join(job.tapes,String(g.no).padStart(3,'0')+'.sortie.json'),await E.publicTape(r,game,ev.session+':bout',judge))}
    out.push({row:{...summary,vs:g.label,seed:g.seed},events})
  }
  writeFileSync(process.argv[4],JSON.stringify(out))
  process.exit(0)
}

const args=process.argv.slice(2),cmd=args[0]
const opt=Object.fromEntries(args.filter(a=>a.startsWith('--')).map(a=>{const [k,...v]=a.slice(2).split('=');return [k,v.length?v.join('='):true]}))
const pos=args.slice(1).filter(a=>!a.startsWith('--'))
const self=fileURLToPath(import.meta.url)

async function runGames(me,games,tapes,jobs){
  const tmp=join(tmpdir(),'aa-bout-jobs');mkdirSync(tmp,{recursive:true})
  const n=Math.max(1,Math.min(jobs,Math.ceil(games.length/6)))
  const parts=Array.from({length:n},()=>[]);games.forEach((g,i)=>parts[i%n].push(g))
  const stamp=Date.now()+'-'+process.pid
  const res=await Promise.all(parts.map((list,i)=>new Promise((ok,bad)=>{
    const jf=join(tmp,stamp+'-'+i+'.job.json'),of=join(tmp,stamp+'-'+i+'.out.json')
    writeFileSync(jf,JSON.stringify({me,games:list,tapes}))
    const c=spawn(process.execPath,[self,'--child',jf,of],{stdio:['ignore','ignore','pipe']})
    let err='';c.stderr.on('data',d=>err+=d)
    c.on('exit',code=>code===0?ok(JSON.parse(readFileSync(of,'utf8'))):bad(Error(err.slice(-800)||'child failed')))
  })))
  return res.flat().sort((a,b)=>a.row.no-b.row.no)
}
function tally(rows){
  const t={games:0,wins:0,draws:0,losses:0,points:0,crashes:0},by={}
  for(const r of rows){
    const mine=r.swap?1:0,w=r.winner==='ME'?'W':r.winner===null||r.verdict==='draw'||(r.points[0]===r.points[1])?'D':'L'
    t.games++;t[w==='W'?'wins':w==='D'?'draws':'losses']++;t.points+=r.points[mine]
    if(/坠毁|撞上/.test(r.reason)&&w==='L')t.crashes++
    const k=r.vs+'/'+r.map;by[k]??={W:0,D:0,L:0};by[k][w]++
  }
  return {totals:t,tallies:by}
}

if(cmd==='check'){
  const E=await engine(),file=resolve(opt.file??'entrant.pilot.js')
  const e=await E.register(readFileSync(file,'utf8'))
  const rows=await runGames(file,[0,1].map(s=>({no:s+1,op:'ace:gull',label:'cross',map:'coast',lane:1,swap:s,seed:0,draw:drawFor('check','coast',1,0)})),null,2)
  console.log(JSON.stringify({ok:true,card:e.card,games:rows.map(r=>({swap:r.row.swap,winner:r.row.winner,reason:r.row.reason}))},null,1))
}else if(cmd==='practice'){
  const file=resolve(opt.file??'entrant.pilot.js'),vs=opt.vs??'v1-B'
  const list=vs==='all'?['cross','circle','extend','pressure']:vs==='all-opponents'?['v1-B']:[vs]
  for(const v of list)if(v!=='self'&&!COACH[v])throw Error('未知对手 '+v+'。可用 v1-B、all-opponents、cross、circle、extend、pressure、all、self')
  if(list.includes('self')&&!opt.other)throw Error('self 需要 --other=旧版文件')
  const maps=opt.map&&opt.map!=='all'?[opt.map]:MAPS,pairs=+(opt.pairs??1),seed=opt.seed??1
  const games=[];let no=0
  for(const v of list)for(const map of maps)for(let i=0;i<pairs;i++){
    const lane=opt.lane?+opt.lane:(i%4)+1,draw=drawFor('p'+seed,map,lane,i)
    for(const swap of [0,1])games.push({no:++no,op:v==='self'?resolve(opt.other):'ace:'+COACH[v],label:v==='self'?'self':v,map,lane,swap,seed:+seed,draw})
  }
  const dir=join(process.cwd(),'practice2','p'+Date.now())
  const rows=await runGames(file,games,opt.tapes?join(dir,'replays'):null,+(opt.jobs??8))
  mkdirSync(dir,{recursive:true})
  const sum={file:opt.file??'entrant.pilot.js',vs,map:opt.map??'all',seed:+seed,pairs,...tally(rows.map(r=>r.row))}
  writeFileSync(join(dir,'summary.json'),JSON.stringify(sum,null,1))
  writeFileSync(join(dir,'rows.json'),JSON.stringify(rows.map(r=>r.row)))
  if(opt.trace)writeFileSync(join(dir,'events.json'),JSON.stringify(rows.flatMap(r=>r.events)))
  console.log(JSON.stringify(sum,null,1));console.log('详细记录 '+dir)
}else if(cmd==='halftime'){
  const [out,first]=pos
  const games=[];let no=0
  for(const map of MAPS)for(const lane of [1,2,3,4]){const draw=drawFor('halftime',map,lane,0);for(const swap of [0,1])games.push({no:++no,op:'ace:voyager',label:'B',map,lane,swap,seed:0,draw})}
  const rows=await runGames(resolve(first),games,join(out,'replays'),8)
  const head=['no','map','lane','swap','blue','red','winner','verdict','reason','seconds','lifeBlue','lifeRed','path']
  const csv=[head.join(',')].concat(rows.map(({row:r})=>[r.no,r.map,r.lane,r.swap,r.blue==='ME'?'A':'B',r.red==='ME'?'A':'B',r.winner==='ME'?'A':r.winner?'B':'',r.verdict,r.reason,r.seconds,r.life[0],r.life[1],'replays/'+String(r.no).padStart(3,'0')+'.sortie.json'].join(',')))
  writeFileSync(join(out,'overview.csv'),'﻿'+csv.join('\n'))
  const rel=rows.map(({row})=>({...row,blue:row.blue==='ME'?'A':'B',red:row.red==='ME'?'A':'B',winner:row.winner==='ME'?'A':row.winner?'B':null}))
  writeFileSync(join(out,'games.json'),JSON.stringify(rel,null,1))
  writeFileSync(join(out,'events.json'),JSON.stringify(rows.flatMap(r=>r.events.map(e=>e.map(x=>x==='ME'?'A':x)))))
  const t=tally(rows.map(r=>r.row))
  const board=[{id:'A',...t.totals},{id:'B',games:t.totals.games,wins:t.totals.losses,draws:t.totals.draws,losses:t.totals.wins}]
  writeFileSync(join(out,'index.json'),JSON.stringify({phase:'first',seats:['A','B'],board,byMap:t.tallies,files:{overview:'overview.csv',games:'games.json',events:'events.json',replays:'replays/'}},null,1))
  console.log(JSON.stringify(board))
}else{
  console.log('命令：practice / check')
}
