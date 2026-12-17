// node tools/brain-budget.mjs [--busy] [--browser]  (browser needs playwright-core + Chromium)
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {availableParallelism,cpus,release} from 'node:os'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {seed,setup,match} from './budget/match.mjs'

const text=path=>readFile(path,'utf8')
const version=async name=>JSON.parse(await text('node_modules/'+name+'/package.json')).version
const hash=data=>createHash('sha256').update(data).digest('hex')
const repeats=5,competition={loadLimit:8,tickLimit:10,matchLimit:9000,watchdogMs:1000}
const search=await text('tools/budget/search.js')
const cases={
  pilot:await text('examples/pilot.js'),
  rival:await text('examples/rival.js'),
  search,
  loop:'function pilot(v){if(v.time>=2)while(true){};return {}}',
  loadLoop:'while(true){}',
  matchLimit:search
}
const report={
  node:process.version,os:release(),cpu:cpus()[0].model,cpus:availableParallelism(),
  core:await version('quickjs-emscripten-core'),variant:await version('@jitl/quickjs-singlefile-cjs-release-sync'),
  seed,setup,red:'hunter',competition,testMatchLimit:32,
  sources:Object.fromEntries(Object.entries(cases).map(([name,src])=>[name,hash(src)]))
}
const reference=new Map()
function stats(values){
  if(!values.length)return null
  const a=values.toSorted((a,b)=>a-b)
  return [0,.5,.9,.99,1].map(q=>+a[Math.max(0,Math.ceil(q*a.length)-1)].toFixed(4))
}

async function batch(run,n){
  const results={}
  for(const [name,source] of Object.entries(cases)){
    const budget=name==='matchLimit'?{...competition,matchLimit:report.testMatchLimit}:competition
    const all=[],times=[],runs=[]
    for(let i=0;i<n;i++){
      const {loadMs,callMs,load,counts,...outcome}=await run(source,budget)
      const trace=JSON.stringify([load,counts])
      const result=JSON.stringify(outcome)
      if(!reference.has(name))reference.set(name,{trace,result})
      const first=reference.get(name)
      if(trace!==first.trace||result!==first.result||outcome.event?.type==='host_abort')process.exitCode=1
      runs.push({...outcome,load,loadMs:+loadMs.toFixed(4),calls:counts.length,
        total:counts.reduce((a,b)=>a+b,0),sha256:hash(trace),
        sameCounts:trace===first.trace,sameOutcome:result===first.result})
      all.push(...counts)
      times.push(...callMs)
    }
    results[name]={n:all.length,interrupts:stats(all),callMs:stats(times),runs}
  }
  return results
}

function cpuTime(){
  let idle=0,total=0
  for(const {times} of cpus()){
    idle+=times.idle
    for(const value of Object.values(times))total+=value
  }
  return {idle,total}
}

async function nodeBatch(workers){
  // 独立进程，每轮占用约 50 ms 后检查父进程是否还在。
  const children=[]
  try{
    await Promise.all(Array.from({length:workers},()=>{
      const child=spawn(process.execPath,['-e',`
        process.send('ready')
        function spin(){
          const end=performance.now()+50
          while(performance.now()<end){}
          if(process.connected)setImmediate(spin)
        }
        spin()
      `],{stdio:['ignore','ignore','inherit','ipc']})
      children.push(child)
      return once(child,'message')
    }))
    const before=cpuTime(),results=await batch(match,repeats),after=cpuTime()
    const busy=1-(after.idle-before.idle)/(after.total-before.total)
    return {workers,busyPct:+(busy*100).toFixed(2),results}
  }finally{
    await Promise.all(children.filter(child=>child.kill()).map(child=>once(child,'exit')))
  }
}

async function browserBatch(){
  const {chromium}=await import('playwright-core')
  const {build}=await import('esbuild')
  const bundle=await build({entryPoints:['tools/budget/match.mjs'],bundle:true,write:false,
    platform:'browser',format:'iife',globalName:'benchmark',external:['fs','path','crypto','node:*','module']})
  const browser=await chromium.launch({args:['--mute-audio']})
  try{
    const page=await browser.newPage()
    await page.goto('about:blank?silent=1')
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    const results=await batch((src,budget)=>page.evaluate(args=>benchmark.match(...args),[src,budget]),1)
    return {chromium:browser.version(),results}
  }finally{await browser.close()}
}

report.idle=await nodeBatch(0)
if(process.argv.includes('--busy'))report.busy=await nodeBatch(report.cpus)
if(process.argv.includes('--browser'))report.browser=await browserBatch()
// 单独触发墙钟兜底，不把这里的回调次数混进确定性对照。
report.watchdog=[]
for(let i=0;i<3;i++){
  const row=await match('function pilot(){while(true){}}',{loadLimit:8,tickLimit:1000000,watchdogMs:20})
  if(row.event?.type!=='host_abort'||row.winner!==null)process.exitCode=1
  report.watchdog.push(row)
}
console.log(JSON.stringify(report,null,2))
