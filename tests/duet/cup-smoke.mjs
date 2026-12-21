// Small file-cup acceptance test. A test-local import hook trims only
// schedule size. No real event, player, live clock or desktop is used.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,existsSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawn,execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {Station} from '../../tools/duet/station.mjs'
import {loadRunner} from '../../tools/duet/open/host.mjs'
import {read} from '../../tools/invite/io.mjs'
const root=fileURLToPath(new URL('../../',import.meta.url))
const cache=join(root,'.cache','duet');mkdirSync(cache,{recursive:true})
const base=mkdtempSync(join(cache,'demo-cup-')),dir=join(base,'host'),work=join(base,'work')
const hook=registerHooks({load(url,ctx,next){
 const result=next(url,ctx)
 if(!url.endsWith('/duet/cup-policy.mjs'))return result
 return {...result,source:String(result.source).replace('...shared(count),mode','...shared(count),maps:["coast"],lanes:[1],draws:{first:1,final:1,compare:1},mode')}
}})
// Load these modules after the hook, including the policy in a new process.
const {prepare}=await import('../../tools/duet/pack.mjs')
const {organize}=await import('../../tools/duet/cup-host.mjs')
const p=await prepare({name:'demo',count:3,dir,work,includeRuntime:false,makeZip:false})
const {checkPilot}=loadRunner(dir,read(join(dir,'private/event.json')).judge)
const ids=p.seats
const fn=(id,key)=>join(work,'AA-Seat-'+id,key)
const flight=id=>readFileSync(join(root,'tools/invite/kit/template.pilot.js'),'utf8').replace('pilot.local','trial.'+id).replace('0.35,level:true','1,manual:true,up:AA.predictFlight({manual:true},1)&&view.self.pitch>-.8?-1:0')
const auto=()=>organize('auto',dir,work)
const start=Date.now()-50*60000
const seats={}
for(const id of ids){
 const folder=fn(id,'.'),config=read(join(folder,'Judge/station.json'))
 assert.equal(config.personal,4)
 const session={now:start}
 const seat=seats[id]=new Station({dir:folder,config,now:()=>session.now,run:(op,{file})=>checkPilot(file)})
 seat.enable('first');seat.begin()
 session.now+=50*60000
 const sealed=await seat.process({id,session:config.session,op:'finish',args:{file:flight(id)}})
 assert(sealed.status.closed)
}
const move=fn('C','Return/C-first.aaresult')
const {renameSync}=await import('node:fs')
renameSync(move,join(base,'pending.aaresult'))
await assert.rejects(auto(),/C-first/)
renameSync(join(base,'pending.aaresult'),join(work,'主办台','收件箱','C-first.aaresult'))
const first=await auto()
assert.equal(first.rows.length,6)
assert(!existsSync(fn('C','Inbox/C-mid.aamid')))
copyFileSync(fn('A','Inbox/A-mid.aamid'),fn('C','Inbox/C-mid.aamid'))
assert.throws(()=>seats.C.enable('final'))
copyFileSync(join(work,'主办台/发中场/C-mid.aamid'),fn('C','Inbox/C-mid.aamid'))
for(const id of ids){
 const s=seats[id]
 s.enable('final')
 const opened=s.begin()
 assert.equal(opened.files,8)
 const folder=fn(id,'Work/halftime')
 assert.match(readFileSync(join(folder,'README.md'),'utf8'),/30%.*70%/)
 const index=read(join(folder,'index.json'))
 assert.equal(index.owner,id);assert.equal(index.rows.length,4)
 assert.equal(index.scores.board.length,3);assert.equal(index.scores.pilots.length,1)
 assert(!index.key)
 const replays=readdirSync(join(folder,'replays'))
 assert.equal(replays.length,4)
 assert.equal(index.rows.filter(g=>g.blue===id||g.red===id).length,4)
 for(const r of replays)assert(read(join(folder,'replays',r)).record.fixture.players.some(q=>q.callsign===id))
 const eventLines=readFileSync(join(folder,'events.csv'),'utf8').trim().split('\n').slice(1)
 assert(eventLines.every(row=>index.rows.some(g=>row.startsWith('"'+g.no+'",'))))
 assert.deepEqual(s.status().opponents,ids.filter(x=>x!==id))
 assert.equal(opened.prior,flight(id))
 for(const other of ids)if(other!==id)assert(!JSON.stringify(opened).includes('trial.'+other))
 for(const other of ids)assert.equal(!!s.middle.sources[other],other!==id)
}
const folder=fn('A','.'),cwd=join(folder,'Work')
copyFileSync(process.execPath,join(folder,'Judge/node.exe'))
const judge=spawn(join(folder,'Judge/node.exe'),['Judge/station.cjs'],{cwd:folder,windowsHide:true})
let log=''
judge.stdout.on('data',s=>log+=s);judge.stderr.on('data',s=>log+=s)
try{
 for(let i=0;i<100&&!log.includes('裁判已就绪')&&judge.exitCode===null;i++)await delay(70)
 assert.match(log.slice(-800),/裁判已就绪/)
 const run=(...args)=>promisify(execFile)(join(cwd,'node.exe'),['arena.cjs',...args],{cwd,windowsHide:true,timeout:20000})
 await run('start','final')
 await assert.rejects(run('practice','--vs=v1-A'))
 await assert.rejects(run('practice','--vs=v2-B'))
 await assert.rejects(run('practice','--vs=opponent'))
 const result=await run('practice','--vs=all-opponents')
 assert.match(result.stdout,/"games":4/)
}finally{judge.stdin.end('Q\n');for(let i=0;i<80&&judge.exitCode===null;i++)await delay(50)}
for(const id of ids){
 const config=read(fn(id,'Judge/station.json'))
 const seat=new Station({dir:fn(id,'.'),config,now:()=>start+80*60000,run:(op,{file})=>checkPilot(file)})
 await seat.resume()
 const locked=await seat.process({id,session:config.session,op:'seal',args:{hash:seat.status().firstHash}})
 assert(locked.status.closed)
}
await auto()
await auto()
for(const [phase,count]of [['first',6],['final',6],['compare',24]])assert.equal(read(join(dir,'reports',phase,'index.json')).rows.length,count)
await organize('verify',dir,work,()=>{})
assert.match(readFileSync(join(work,'主办台','终版成绩.html'),'utf8'),/综合总榜/)
assert.match(readFileSync(join(dir,'reports/final/standings.csv'),'utf8'),/武器击毁胜/)
const audit=readFileSync(join(work,'主办台','收卷核对.csv'),'utf8')
assert.equal(audit.trim().split('\n').length,7)
assert(audit.includes('自动沿用首版')&&!audit.includes('trial.'))
assert(readFileSync(join(dir,'reports/compare/changes.csv'),'utf8').includes('对终版变化'))
for(const r of Object.values(read(join(dir,'reports/compare/index.json')).scores.changes)){
 assert.equal(r.average,0);assert.equal(r.gap,0)
}
const viewer=await organize('view',dir,work)
try{
 const data=await fetch(viewer.origin+'/final/index').then(r=>r.json())
 assert.equal(data.rows.length,6)
 assert.equal(data.overall.board.length,3);assert.equal(data.overall.games,4)
 assert.equal(data.overall.max,12)
 assert.equal((await fetch(viewer.origin+'/final/timeline/6')).status,200)
}finally{await viewer.close()}
hook.deregister()
console.log('personal reports, local and remote, practice and both rounds OK',work)
