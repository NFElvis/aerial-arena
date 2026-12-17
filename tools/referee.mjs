// The official 1v1 runner and the offline page use exactly the same judge.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {mkdir,mkdtemp,readFile,writeFile,readdir,stat} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {arenaIds} from '../src/catalog.ts'
import {assemble,isChallenger,roster} from '../src/challengers.ts'
import {register,randomDraw,validDraw} from '../src/contest.ts'
import {budget,rulesId,edition} from '../src/contestRules.ts'
import {schedule,seats,standings,playLeg} from '../src/contestSeries.ts'
import {recordContest,encodeSortie,decodeSortie,reviewSortie,maxSortieBytes} from '../src/sortie.ts'
import {ruleBuild} from './rule-build.mjs'

const hint='node tools/referee.mjs ace:wick ace:post --maps=all --pairs=1 --jobs=2 [--out=新目录] [--key=32位十六进制]\n'+
  'node tools/referee.mjs --verify=文件.sortie.json或目录 [蓝方.pilot.js 红方.pilot.js]'
if(!isMainThread){
  const {entries,leg,judge}=workerData
  try{
    const record=await recordContest(entries,leg.map,leg.draw,judge,tick=>parentPort.postMessage({tick}))
    parentPort.postMessage({record})
  }catch(e){parentPort.postMessage({error:e.message||'裁判进程出错'})}
}
export async function entrant(name){
  if(name.startsWith('ace:')){
    const id=name.slice(4)
    if(!isChallenger(id))throw Error('请选择现役王牌 '+roster.join(' / '))
    const body=await readFile(new URL('../examples/challenge/flight.template.js',import.meta.url),'utf8')
    return register(assemble(id,body))
  }
  if((await stat(name)).size>131072)throw Error('飞行员文件过大')
  try{return await register(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await readFile(name)))}
  catch(e){throw Error(name+' · '+e.message)}
}

function launch(entries,leg,judge){
  return new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{entries,leg,judge}})
    let done=false
    function stop(error,record){
      if(done)return
      done=true
      clearTimeout(timer)
      void w.terminate()
      if(error)reject(error)
      else resolve(record)
    }
    const timer=setTimeout(()=>stop(Error('裁判进程失去响应')),30000)
    w.on('message',m=>{
      if(m.tick!==undefined){timer.refresh();return}
      if(m.error||!m.record)stop(Error(m.error||'裁判进程缺少记录'))
      else stop(null,m.record)
    })
    w.on('error',e=>stop(e))
    w.on('exit',code=>stop(Error('裁判进程提前结束 '+code)))
  })
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export async function verify(path,players,judge){
  const dir=(await stat(path)).isDirectory()
  const names=dir?(await readdir(path)).filter(f=>f.endsWith('.sortie.json')).sort():[path]
  if(!names.length)throw Error('没有可验证的 .sortie.json')
  if(dir&&players)throw Error('核对选手源码时请指定单场文件和两席程序，蓝方在前')
  let corrections=0
  const records=[]
  for(const file of names){
    const name=dir?join(path,file):file
    try{
      if((await stat(name)).size>maxSortieBytes)throw Error('记录过大')
      const r=await decodeSortie(await readFile(name,'utf8'),judge)
      corrections+=reviewSortie(r,judge,false).corrections
      if(players){
        if(!same(players.map(p=>p.card),r.fixture.players))throw Error('参赛文件指纹或座位不匹配')
        const live=await launch(players,r.fixture,judge)
        if(!same(live.actions,r.actions)||!same(live.decision,r.decision))throw Error('重新执行后的指令或判罚不一致')
      }
      records.push({file,decision:r.decision,...r.fixture})
    }catch(e){throw Error(file+' · '+e.message)}
  }
  if(dir){
    const summary=JSON.parse(await readFile(join(path,'summary.json'),'utf8'))
    const fixtures=JSON.parse(await readFile(join(path,'fixtures.json'),'utf8'))
    if(!Array.isArray(summary.maps)||!summary.maps.length||new Set(summary.maps).size!==summary.maps.length||
      !summary.maps.every(m=>arenaIds.includes(m))||!Number.isSafeInteger(summary.pairs)||summary.pairs*summary.maps.length>5000)
      throw Error('赛程参数不完整')
    const expected=await schedule(summary.maps,summary.pairs,summary.key)
    const {rows,totals,...meta}=summary
    if(!same(fixtures,{...meta,legs:expected}))throw Error('原始赛程与汇总不一致')
    if(!same(summary.judge.fingerprint,judge.fingerprint)||summary.rules!==rulesId||summary.version!==edition||
      !same(summary.budget,budget)||summary.rows.length!==expected.length||
      summary.rows.some(({map,draw,swap},i)=>!same({map,draw,swap},expected[i])))throw Error('赛程或版本不匹配')
    if(!same(standings(summary.rows),summary.totals)||summary.totals.pending||records.length!==summary.rows.length)
      throw Error('积分或场数不符，检查待重赛的场次')
    const byName=new Map(records.map(r=>[r.file,r]))
    for(const row of summary.rows){
      const r=byName.get(row.file)
      if(!r||!same(r.decision,row.decision)||r.draw!==row.draw||r.map!==row.map||
        !same(r.players,seats(summary.players,row.swap)))throw Error('比赛记录与汇总不符 '+row.file)
      byName.delete(row.file)
    }
  }
  return {verified:records.length,corrections,rejudged:!!players,version:edition,rules:rulesId,
    ...(!dir?{decision:records[0].decision}:{})}
}
export async function main(args){
  if(!args.length||args.includes('--help')){console.log(hint);return}
  const flags=new Map(),names=[]
  for(const arg of args){
    if(!arg.startsWith('--')){names.push(arg);continue}
    const opt=/^--(map|maps|pairs|key|out|verify|jobs)=(.+)$/.exec(arg)
    if(!opt||flags.has(opt[1]))throw Error(hint)
    flags.set(opt[1],opt[2])
  }
  if(names.length===3&&/^\d+$/.test(names[2])&&!flags.has('pairs')){
    const n=Number(names.pop())
    if(n%2)throw Error('正式试赛必须完整换座，请填写偶数局')
    flags.set('pairs',String(n/2))
  }
  if(flags.has('verify')&&(flags.size!==1||names.length!==0&&names.length!==2)||
    !flags.has('verify')&&names.length!==2||flags.has('map')&&flags.has('maps'))throw Error(hint)
  const [build,players]=await Promise.all([ruleBuild(),names.length?Promise.all(names.map(entrant)):null])
  const judge={...build,runtime:'Node '+process.version+' · '+process.platform+' '+process.arch}
  if(flags.has('verify')){console.log(JSON.stringify(await verify(flags.get('verify'),players,judge),null,2));return}
  const arg=flags.get('maps')??flags.get('map')??'coast',maps=arg==='all'?arenaIds:arg.split(',')
  const pairs=Number(flags.get('pairs')??1),key=flags.get('key')??randomDraw()
  const jobs=Number(flags.get('jobs')??2)
  const {dir,totals}=await series({judge,players,maps,key,jobs,pairs,out:flags.get('out')})
  console.log(JSON.stringify({version:edition,rules:rulesId,dir,key,players:players.map(p=>p.card.callsign),...totals},null,2))
  if(totals.pending)process.exitCode=2
}

// Freeze both entries in memory before generating any fixtures. A batch may
// reuse the very same submitted text across multiple independent opponents.
export async function series({judge,players,maps,key,jobs,pairs,out}){
  if(!Number.isSafeInteger(jobs)||jobs<1||jobs>16||maps.some(m=>!arenaIds.includes(m))||new Set(maps).size!==maps.length||
    !validDraw(key)||!Number.isSafeInteger(pairs)||pairs<1||pairs*maps.length>5000)throw Error(hint)
  const legs=await schedule(maps,pairs,key)
  let dir=out
  if(dir){dir=resolve(dir);await mkdir(dir,{recursive:true});if((await readdir(dir)).length)throw Error('输出目录须为空，避免覆盖已有比赛')}
  else {await mkdir('.cache',{recursive:true});dir=await mkdtemp('.cache/referee-')}
  const rows=[]
  const meta={version:edition,rules:rulesId,judge,budget,key,pairs,maps,players:players.map(p=>p.card)}
  await writeFile(join(dir,'fixtures.json'),JSON.stringify({...meta,legs},null,2),{flag:'wx'})
  let next=0
  async function run(){
    while(next<legs.length){
      const index=next++,leg=legs[index],order=seats(players,leg.swap)
      const {record,...row}=await playLeg(leg,async()=>{
        const record=await launch(order,leg,judge)
        reviewSortie(record,judge,false)
        return record
      })
      if(record){
        const file=String(index+1).padStart(5,'0')+'-'+leg.map+'-'+(leg.swap?'ba':'ab')+'.sortie.json'
        await writeFile(join(dir,file),await encodeSortie(record),{flag:'wx'})
        rows[index]={...row,file,decision:record.decision}
      }else rows[index]=row
    }
  }
  await Promise.all(Array.from({length:Math.min(jobs,legs.length)},run))
  const totals=standings(rows)
  await writeFile(join(dir,'summary.json'),JSON.stringify({...meta,totals,rows},null,2),{flag:'wx'})
  return {dir,totals,rows}
}

if(isMainThread&&import.meta.main)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
