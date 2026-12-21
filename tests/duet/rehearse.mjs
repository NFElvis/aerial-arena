import {fileURLToPath} from 'node:url'
import {dirname,resolve,join} from 'node:path'
import {copyFileSync,cpSync,unlinkSync,readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs'
import {spawn,execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
import {prepare,workspace} from '../../tools/duet/pack.mjs'
import {ids,opposite} from '../../tools/duet/timed-policy.mjs'
import {limits,sample,envelope} from '../../tools/duet/cup-policy.mjs'
import {organize} from '../../tools/duet/cup-host.mjs'
import {resumeFixtureAtWindow} from './window-clock.mjs'
import {builtinPilot} from '../../tools/builtin-pilot.mjs'
import {sha} from '../../tools/invite/draw.mjs'
import {read} from '../../tools/invite/io.mjs'
import {measured} from '../../tools/duet/scores.mjs'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..')
const dir=join(root,'.cache/duet','rehearsal-'+Date.now())
const work=dir+'-kit'
const log=(...out)=>console.log(new Date().toISOString().slice(11,19),...out)
const trial=await prepare({dir,work,name:'testing',makeZip:false})
log('simulation',dir,trial.kitHash)
const run=promisify(execFile)
const game=op=>organize(op,dir,work,log,{jobs:process.argv.includes('--serial')?1:4})
const host=join(work,'主办台')
const folders=Object.fromEntries(ids.map(id=>[id,join(work,workspace(id))]))
// Model a remote transfer. No opponent or host directory is shared with B.
const remote=join(dir,'remote machine','AA-Seat-B')
cpSync(folders.B,remote,{recursive:true})
folders.B=remote
const crew={A:builtinPilot('gull'),B:builtinPilot('wick')}
function seat(id){
 const base=folders[id],area=join(base,'Work'),exe=join(base,'Judge/node.exe')
 function launch(){
   const child=spawn(exe,['Judge/station.cjs'],{cwd:base,windowsHide:true})
   child.stdout.on('data',()=>{});child.stderr.on('data',s=>log('warning',id,String(s).slice(-390)))
   return child
 }
 let judge=launch()
 async function quit(){
   if(judge.exitCode!==null)return
   judge.stdin.end('Q\n')
   for(let i=0;judge.exitCode===null&&i<100;i++)await delay(50)
   assert.equal(judge.exitCode,0,'临时裁判应能正常退出')
 }
 let mcp,stream,ix=0
 async function act(method,params={}){
   mcp.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++ix,method,params})+'\n')
   const next=await stream.next()
   assert(!next.done,'MCP 连接意外关闭')
   return JSON.parse(next.value).result
 }
 async function tool(name,args,denied=false){
   const r=await act('tools/call',{name,arguments:args})
   if(!!r.isError!==denied)throw Error(name+' status '+JSON.stringify(r).slice(0,250))
   return r.content[0].text
 }
 async function cli(args,deny=false){
   if(id==='B')return tool('arena',{args},deny)
   try{
     const {stdout}=await run(join(area,'node.exe'),['arena.cjs',...args],{cwd:area,maxBuffer:8*1024*1024,windowsHide:true,timeout:120000})
     assert(!deny);return stdout
   }catch(e){
     if(deny&&[1,2,3].includes(e.code))return String(e.stdout??'')+String(e.stderr??'')
     throw Error('client '+args[0]+' '+(e.stderr?.slice(-390)??e.message))
   }
 }
 async function waitTill(condition){
   for(let i=0;i<200;i++){
     if(judge.exitCode!==null)throw Error('host quit')
     if(condition())return
     await delay(50)
   }
   throw Error('station not ready')
 }
 async function stop(){
   mcp?.stdin.end()
   try{await quit()}finally{for(const child of [mcp,judge])if(child?.exitCode===null)child.kill()}
 }
 return {base,id,area,cli,tool,async boot(){
   await waitTill(()=>existsSync(join(area,'relay/live'))&&existsSync(join(area,'node.exe')))
   const adapter=read(join(base,'进阶/通用工具/连接示例.json')).mcpServers.duel
   assert.equal(adapter.command,exe)
   assert.deepEqual(adapter.args,[join(base,'进阶/Console/broker.cjs')])
   mcp=spawn(adapter.command,adapter.args,{cwd:area,windowsHide:true})
   stream=createInterface({input:mcp.stdout})[Symbol.asyncIterator]()
   const info=await act('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}})
   assert.equal(info.serverInfo.name,'duel');assert.equal((await act('tools/list')).tools.length,6)
   for(const path of ['../Judge/boundary-check.txt','../../AA-Seat-'+opposite(id)+'/Work/README.md',
     resolve(root,'package.json'),'../Console/arena.cjs','..\\Judge\\station.json','C:/test.txt','seat.json','package.json','relay/live']){
      await tool('read',{path},true)
   }
   await tool('write',{path:'../other.pilot.js',text:'forbidden'},true)
   await tool('arena',{args:['unknown']},true)
   await tool('list',{dir:'relay'},true)
   assert.equal(JSON.parse(await tool('calc',{code:'typeof lab'})),'undefined')
   assert.match(await tool('read',{path:'README.md'}),/60 分钟/)
   const code='[typeof process,typeof require,1+1]'
   assert.deepEqual(JSON.parse(await tool('calc',{code})),['undefined','undefined',2])
   const result=await cli(['env'])
   assert.match(result,/ready/);await cli(['begin'],true)
   await cli(['selftest'],true)
 },async play(phase){
    await cli(phase==='first'?['start']:['start','final'])
    const raw=await cli(['status']),clock=JSON.parse(raw.slice(raw.indexOf('{')))
    assert.equal(clock.deadline-clock.began,limits[phase].minutes*60000)
    assert.equal(clock.remaining,limits[phase].practice)
    assert(!clock.canFinish&&clock.finishInSeconds>0)
    assert.equal(clock.finishOpensAt-clock.began,limits[phase].finishAfterMinutes*60000)
    const cookie=join(area,'entrant.pilot.js')
    const peer=opposite(id)
    assert.match(await tool('read',{path:'CONTROLS.md'}),/地平线/)
    const controls=JSON.parse(await cli(['selftest','--trace','--json']))
    assert.equal(controls.valid,true)
    assert.equal(controls.flights.length,6)
    assert.equal(controls.sha256,sha(readFileSync(cookie)))
    const trace=JSON.parse(await tool('read',{path:controls.traces.crossL,limit:48000}))
    assert.equal(trace[0].t,0)
    assert.equal(trace.at(-1).action,null)
    assert.equal(JSON.parse(await cli(['selftest','--file=examples/template.pilot.js','--json'])).phase,phase)
    await cli(['selftest','--vs=opponent'],true)
    await cli(['selftest','--file=../Judge/boundary-check.txt'],true)
    const checked=await cli(['status'])
    const afterTest=JSON.parse(checked.slice(checked.indexOf('{')))
    for(const key of ['began','deadline','receipt','used'])assert.deepEqual(afterTest[key],clock[key])
    if(phase==='first'){
      const template=readFileSync(cookie,'utf8')
      assert(!template.includes('arena.gull'))
      await cli(['finish'],true)
      assert(existsSync(join(area,'viewer.html')))
      await cli(['review','examples/demo.sortie.json','--at=1'])
      assert.match(await tool('read',{path:'EXPERIMENTS.md'}),/75 条实测/)
      await cli(['practice','--vs=v1-'+peer],true)
      for(const vs of ['track','weave','cross','extend','constructor'])await cli(['practice','--vs='+vs],true)
      await cli(['predict'])
      const probe='(()=>{const s=lab.start({map:"coast",seed:8});lab.advance(s,[{},{}]);return [s.tick,lab.branch(s,[{steps:20}]).state.tick]})()'
      assert.deepEqual(JSON.parse(await tool('calc',{code:probe})),[6,126])
      assert.match(await tool('read',{path:'examples/plan.cjs'}),/lab.start/)
      await tool('write',{path:'entrant.pilot.js',text:crew[id]})
      await cli(['start'])
      assert.equal(readFileSync(cookie,'utf8'),crew[id])
      await cli(['check'])
      assert.match(await cli(['finish'],true),/未封卷/)
      assert(!existsSync(join(base,'Return',sample(id,phase))))
      assert.match(await cli(['status']),new RegExp(sha(crew[id])))
      for(const vs of (id==='A'?['dodge','rookie','circle']:['dodge','intercept','pressure'])){
         await cli(['practice','--vs='+vs,'--seed=8','--trace','--tapes'])
      }
      await cli(['practice','--vs=self','--other=examples/template.pilot.js'])
      await cli(['submit'])
      await tool('write',{path:'entrant.pilot.js',text:'broken'})
      await cli(['submit'],true)
      assert.match(await cli(['status']),new RegExp(sha(crew[id])))
      await tool('write',{path:'entrant.pilot.js',text:crew[id]})
    }else{
      assert.equal(readdirSync(join(area,'halftime/replays')).length,192)
      assert(!readFileSync(join(area,'halftime/index.json'),'utf8').includes(sha(crew[peer])))
      const own=JSON.parse(await cli(['review','halftime/index.json','--pilot='+id]))
      assert.equal(own.seat.id,id)
      await cli(['review','halftime/index.json','--pilot='+peer],true)
      await cli(['review','halftime/replays/00001.sortie.json','--at=1'])
      await cli(['fork','halftime/replays/00001.sortie.json','--at=2','--side=red'])
      await cli(['practice','--vs=v1-'+id],true)
      await cli(['practice','--vs=v2-'+peer],true)
      const opts=['practice','--vs=opponent','--map=fjord','--lane=3','--tapes','--trace']
      await cli(opts);await cli(opts)
      const trials=readdirSync(join(area,'practice')).filter(d=>d.startsWith('final-'))
      assert.equal(trials.length,2)
      const reports=trials.map(d=>readFileSync(join(area,'practice',d,'report.json')))
      assert(reports[0].equals(reports[1]))
      if(id==='A'){
        await tool('write',{path:'entrant.pilot.js',text:builtinPilot('bell')});await cli(['submit'])
      }
    }
    assert.match(await cli(['history']),new RegExp(sha(crew[id])))
    const seal=['seal',sha(readFileSync(cookie))]
    assert.match(await cli(seal,true),/未封卷/)
    if(phase==='final'&&id==='A')assert.match(await cli(['finish'],true),/未封卷/)
    assert(!existsSync(join(base,'Return',sample(id,phase))))
    await quit()
    await resumeFixtureAtWindow(base,trial,phase)
    judge=launch()
    await waitTill(()=>existsSync(join(area,'relay/live')))
    const rawWindow=await cli(['status'])
    const opened=JSON.parse(rawWindow.slice(rawWindow.indexOf('{')))
    assert(opened.canFinish&&!opened.closed&&opened.began===clock.began)
    await cli(phase==='final'&&id==='B'?seal:['finish'])
    assert(existsSync(join(base,'Return',sample(id,phase))))
    await cli(['submit'],true);await cli(['begin'],true)
    if(id==='B')copyFileSync(join(base,'Return',sample(id,phase)),join(host,'收件箱',sample(id,phase)))
    log(id,phase,'sealed')
 },stop}
}
const seats=ids.map(seat)
async function playBoth(phase){
  if(process.argv.includes('--serial')){
    for(const seat of seats)await seat.play(phase)
  }else await Promise.all(seats.map(s=>s.play(phase)))
}
try{
 await Promise.all(seats.map(s=>s.boot()))
 log('boundaries pass, waiting for simulated start')
 await playBoth('first')
 const p=join(host,'收件箱','A-first.aaresult'),q=join(host,'收件箱','B-first.aaresult')
 const a=readFileSync(join(folders.A,'Return','A-first.aaresult'))
 writeFileSync(p,readFileSync(q))
 await assert.rejects(game('first'),/交接文件/)
 const bad=Buffer.from(a);bad[102]^=3;writeFileSync(p,bad)
 await assert.rejects(game('first'),/交接文件/)
 unlinkSync(p)
 const first=await game('auto')
 assert.equal(first.rows.length,192)
 const mid=id=>join(host,'发中场',envelope(id))
 assert(readFileSync(mid('A')).equals(readFileSync(join(folders.A,'Inbox',envelope('A')))))
 assert(!existsSync(join(work,'AA-Seat-B','Inbox',envelope('B'))))
 copyFileSync(mid('B'),join(folders.A,'Inbox',envelope('A')))
 await seats[0].cli(['start','final'],true)
 for(const id of ids)copyFileSync(mid(id),join(folders[id],'Inbox',envelope(id)))
 await playBoth('final')
 for(const id of ids){
   const report=read(join(folders[id],'Work/halftime/index.json'))
   assert.equal(report.owner,id);assert.equal(report.rows.length,192)
 }
 await game('auto')
 const final=read(join(dir,'reports/final/index.json'))
 const compare=read(join(dir,'reports/compare/index.json'))
 await game('auto')
 assert.equal(final.rows.length,192);assert.equal(compare.rows.length,192)
 assert.equal(final.overall.games,192)
 assert.equal(final.overall.max,576)
 assert.equal(compare.overall,undefined)
 for(const r of final.overall.board){
   const a=first.scores.board.find(p=>p.id===r.id),b=final.scores.board.find(p=>p.id===r.id)
   assert.equal(r.weighted,30*a.points+70*b.points)
   assert.equal(r.points,r.weighted/576)
 }
 const locked=read(join(dir,'private/event.json')).locked
 assert.equal(locked.final.B.carry,true)
 for(const id of ids)for(const p of ['first','final']){
   assert(locked[p][id].spent>=limits[p].finishAfterMinutes*60000)
   assert.equal(locked[p][id].reason,'pilot')
 }
 assert.equal(measured(final).pairs,96)
 log('success',JSON.stringify({first:192,final:192,compare:192,stats:measured(final)}))
}finally{await Promise.all(seats.map(s=>s.stop()))}
