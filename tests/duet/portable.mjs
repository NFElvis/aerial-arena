// Opt-in Windows acceptance test. Uses disposable freshly signed identities,
// Does not start models or real seats. Optional --with-sandbox adds a native
// isolation probe alongside the generic clean-environment test.
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync} from 'node:fs'
import {dirname,join,resolve,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as sleep} from 'node:timers/promises'
import {unzipSync} from 'fflate'
import assert from 'node:assert/strict'
import {prepare,workspace} from '../../tools/duet/pack.mjs'
import {openSettings,toolSettings} from '../../tools/duet/opencode.mjs'
import {decodeEntry} from '../../tools/duet/cup-host.mjs'
import {resumeFixtureAtWindow} from './window-clock.mjs'
import {ids,opposite} from '../../tools/duet/policy.mjs'

const run=promisify(execFile)
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..')
const cache=join(root,'.cache/duet')
mkdirSync(cache,{recursive:true})
const base=mkdtempSync(join(cache,'windows-'))
const dir=join(base,'sealed'),work=join(base,'host'),moved=join(base,'选手电脑 甲乙')
const info=await prepare({dir,work,name:'portable'})
console.log('仅验证离线样包，未调用模型。',info.kitHash)
const seat=id=>join(moved,workspace(id))
const entries=id=>unzipSync(readFileSync(join(work,'分发',workspace(id)+'.zip')))
for(const id of ids){
 const files=entries(id)
 for(const [k,v] of Object.entries(files)){
   assert(k.startsWith(workspace(id)+'/')&&!k.includes('..')&&!k.includes(':'))
   const file=join(moved,k)
   mkdirSync(dirname(file),{recursive:true})
   assert(Buffer.from(v).equals(readFileSync(join(work,k))))
   writeFileSync(file,v,{flag:'wx'})
 }
 assert(!existsSync(join(seat(id),'Work','entrant.pilot.js')))
 assert(!existsSync(join(seat(id),'Judge','station.dat')))
}
const host=JSON.parse(readFileSync(join(dir,'private','event.json'),'utf8'))
const stamps={}
const native=process.argv.includes('--with-sandbox')
const timingOnly=process.argv.includes('--timing-only')
const win=process.env.SystemRoot
const clean={SystemRoot:win,PATHEXT:'.COM;.EXE;.BAT;.CMD',windir:win,TEMP:process.env.TEMP,TMP:process.env.TMP,ComSpec:join(win,'System32/cmd.exe'),Path:join(win,'System32')}
const ps=join(win,'System32/WindowsPowerShell/v1.0/powershell.exe')
for(const id of ids){
 const cwd=seat(id),wk=join(cwd,'Work'),entry=join(wk,'pilot-smoke.cjs')
 const probes=[join(root,'package.json'),join(seat(opposite(id)),'Work','README.md'),join(cwd,'Judge','boundary-check.txt'),
   join(cwd,'进阶','OpenCode','boundary-check.txt'),join(cwd,'开始比赛.cmd'),join(cwd,'进阶/通用工具/接入.txt')]
 assert(probes.every(p=>existsSync(p)&&relative(wk,p).startsWith('..')))
 const env={...process.env,CODEX_HOME:join(cwd,'进阶','CodexProfile')}
 delete env.NODE_OPTIONS;delete env.NODE_PATH
 const opts={cwd,env,windowsHide:true,timeout:110000}
 const launch=()=>spawn('cmd.exe',['/d','/c','开始比赛.cmd'],{cwd,env:clean,windowsHide:true})
 let official=launch()
 let output=''
 official.stdout.on('data',s=>output+=String(s));official.stderr.on('data',s=>output+=String(s))
 try{
   for(let i=0;i<400&&official.exitCode===null&&!output.includes('S + ');i++)await sleep(60)
   if(!output.includes('S + '))throw Error('未显示裁判窗口的操作提示。'+output.slice(-190))
   assert.deepEqual(JSON.parse(readFileSync(join(cwd,'进阶','OpenCode','opencode.json'),'utf8')),openSettings(cwd))
   assert.deepEqual(JSON.parse(readFileSync(join(cwd,'进阶','通用工具','连接示例.json'),'utf8')),toolSettings(cwd))
   const testSandbox=native&&id==='B'
   if(testSandbox){
     const pre=await run('cmd.exe',['/d','/c','进阶\\隔离启动Codex.cmd','--check'],opts)
     assert.match(pre.stdout,/外部标记不可读/)
     writeFileSync(entry,[
       "const fs=require('node:fs'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');",
       "for(const p of "+JSON.stringify(probes)+")assert.throws(()=>fs.readFileSync(p),e=>['ENOENT','EPERM','EACCES'].includes(e.code));",
       "const run=(...args)=>execFileSync(process.execPath,['arena.cjs',...args],{windowsHide:true,encoding:'utf8',timeout:60000});",
       "const status=()=>{const s=run('status');return JSON.parse(s.slice(s.indexOf('{')))};",
       "assert.match(run('env'),/环境正常/);assert.equal(status().began,null);assert.equal(status().remaining,null);",
       "assert(!fs.existsSync('entrant.pilot.js'));run('start');const start=status();assert.equal(start.deadline-start.began,3600000);",
       "assert.equal(require('./physics.cjs').start({map:'coast',seed:7}).tick,0);run('predict');",
       "const name='entrant.pilot.js';fs.writeFileSync(name,fs.readFileSync(name,'utf8').replace('新飞行员','白鸥').replace('0.35,level:true','0.47,level:true'));",
       "run('check');run('practice','--vs=rookie','--map=city','--pairs=1','--tapes');",
       "run('submit');const receipt=status();assert.equal(receipt.used,2);assert.equal(receipt.receipt.version,1);",
       "assert.throws(()=>run('finish'),e=>e.status===3);assert.equal(status().closed,null);console.log('AIR-SEAT OK');"
     ].join('\n'),{flag:'wx'})
     const job=await run('codex.exe',['-c','windows.sandbox=mxc','sandbox','--include-managed-config','--permission-profile','air-seat',
       '-C',wk,'--',join(wk,'node.exe'),'pilot-smoke.cjs'],opts)
     assert.match(job.stdout,/AIR-SEAT OK/)
   }else{
     // No Codex, OpenCode, installed Node, provider keys or profile on PATH.
     const sandbox={windowsHide:true,env:clean,cwd:wk,timeout:200000,maxBuffer:4*1024*1024}
     const shell=(...parts)=>run(clean.ComSpec,['/d','/c','.\\aa.cmd',...parts],sandbox).then(v=>v.stdout)
     const power=(...parts)=>run(ps,['-NoProfile','-NonInteractive','-Command',
       '[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); .\\aa.cmd '+parts.join(' ')+'; exit $LASTEXITCODE'],sandbox).then(v=>v.stdout)
     const status=async()=>{const s=await shell('status');return JSON.parse(s.slice(s.indexOf('{')))}
     assert.match(await power('env'),/环境正常/)
     assert.equal((await status()).began,null)
     await assert.rejects(shell('selftest'),e=>e.code===1&&/领包/.test(e.stderr))
     await power('start')
     assert.equal((await status()).remaining,null)
     const file=join(wk,'entrant.pilot.js')
     const flight=JSON.parse(await shell('selftest','--file=examples/template.pilot.js','--trace','--json'))
     assert.equal(flight.valid,true)
     assert.equal(flight.flights.length,6)
     assert.equal(Object.keys(flight.traces).length,6)
     assert.ok(existsSync(join(wk,flight.path)))
     assert.equal((await status()).used,0)
     assert.equal((await status()).receipt,null)
     assert.match(await power('selftest'),/驾驶自测/)
     await assert.rejects(shell('selftest','--file=../Judge/boundary-check.txt'))
     assert(existsSync(join(wk,'reference','aero.ts')))
     assert.equal(JSON.parse(readFileSync(join(wk,'data','tools.json'),'utf8')).version,6)
     writeFileSync(file,readFileSync(file,'utf8').replace('新飞行员','白鸥').replace('0.35,level:true','AA.version===6?0.47:0.35,level:true'))
     await shell('predict')
     const checked=await power('check')
     assert.match(checked,/字段探测 5\/5/)
     writeFileSync(join(wk,'typo.pilot.js'),readFileSync(file,'utf8').replace('function pilot(view){','function pilot(view){ const {self}=view;void self.clearance;'))
     assert.match(await shell('check','typo.pilot.js'),/view\.self\.clearance.*view\.clearance/)
     await assert.rejects(shell('practice','--vs=cross'))
     assert.equal((await status()).used,0)
     // The short clock/launcher probe deliberately omits battle batches.
     // The default acceptance path still exercises every coach and map.
     if(timingOnly){
       await power('submit')
       const s=await status()
       assert.equal(s.canFinish,false)
       assert.equal(s.finishOpensAt-s.began,50*60000)
       assert.equal(s.used,0)
       await assert.rejects(shell('seal',s.receipt.hash),e=>e.code===1&&/未封卷/.test(e.stderr+e.stdout))
       await assert.rejects(power('finish'),e=>e.code===3&&/未封卷/.test(e.stderr+e.stdout))
       const saved=await status()
       assert.equal(saved.receipt.hash,s.receipt.hash)
       assert.equal(saved.began,s.began)
       assert.equal(saved.closed,null)
     }else{
       const params=id==='A'?['--vs=rookie','--map=city','--pairs=13','--seed=9']:['--vs=all','--map=all','--pairs=1']
       await shell('practice',...params)
       const folder=join(wk,'practice',readdirSync(join(wk,'practice'))[0])
       const data=JSON.parse(readFileSync(join(folder,'summary.json')))
       const games=id==='A'?26:48
       assert.equal(data.totals.games,games)
       assert.deepEqual(data.opponents,id==='A'?['rookie']:['rookie','intercept','circle','pressure'])
       assert.equal(data.feedback.overall.games,games)
       assert.equal(data.feedback.overall.zeroDamage,games)
       assert.equal(data.feedback.overall.meanFirstHitSeconds,null)
       assert.equal(data.feedback.overall.gun.hitRate,null)
       assert.deepEqual(Object.keys(data.feedback.byOpponent),data.opponents)
       assert.equal(data.feedback.byOpponent.rookie.games,id==='A'?26:12)
       assert.equal(data.parts,id==='A'?2:4)
       assert.equal(data.totals.penalties,0)
       assert.equal(Object.keys(data.tallies).length,id==='A'?1:24)
       assert.equal(Object.values(data.tallies).reduce((sum,g)=>sum+g.W+g.D+g.L,0),games)
       assert.equal((await status()).used,games)
       const rows=Array.from({length:data.parts},(_,i)=>JSON.parse(readFileSync(join(folder,String(i+1).padStart(4,'0'),'report.json'))).rows).flat()
       if(id==='A')assert.deepEqual(rows.map(g=>g.seed),Array.from({length:26},(_,i)=>9+Math.floor(i/2)))
       assert.equal((await status()).receipt.auto,true)
       await assert.rejects(power('finish'),e=>e.code===3&&/未封卷/.test(e.stderr+e.stdout))
       assert.equal((await status()).closed,null)
       console.log(id,'仅用系统命令行与工作目录，实战',games,'局自动归档、汇总、提前交卷拦截通过。')
     }
   }
   assert(!existsSync(join(cwd,'Return',id+'-first.aaresult')))
   official.stdin.end('Q\r\n')
   for(let n=0;n<100&&official.exitCode===null;n++)await sleep(70)
   assert.equal(official.exitCode,0)
   await resumeFixtureAtWindow(cwd,info,'first')
   official=launch()
   output=''
   official.stdout.on('data',s=>output+=String(s));official.stderr.on('data',s=>output+=String(s))
   for(let i=0;i<350&&official.exitCode===null&&!output.includes('可以封卷');i++)await sleep(60)
   assert.match(output,/可以封卷/)
   const locked=await run(clean.ComSpec,['/d','/c','.\\aa.cmd','finish'],{cwd:wk,env:clean,windowsHide:true,timeout:60000})
   assert.match(locked.stdout,/交卷已锁定/)
   const payload=decodeEntry(host,readFileSync(join(cwd,'Return',id+'-first.aaresult')),id,'first')
   assert.equal(payload.used,testSandbox?2:timingOnly?0:id==='A'?26:48)
   assert.equal(payload.requestedAt-payload.start,50*60000)
   assert.match(payload.file,/白鸥/)
   stamps[id]=payload.kitHash
   console.log(id,testSandbox?'权限隔离与跨席拒读通过。':'通用入口通过。','打包、迁移、领包、物理、检查、提前交卷拦截、准点封卷和主办台核验通过。')
 }finally{
   official.stdin.end('Q\r\n')
   for(let n=0;n<50&&official.exitCode===null;n++)await sleep(100)
   if(official.exitCode===null)official.kill()
 }
}
assert(stamps.A===stamps.B&&stamps.A===info.kitHash)
