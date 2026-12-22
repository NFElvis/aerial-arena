// Windows-only file-cup rehearsal. Test clocks and a shortened test-local schedule.
// No provider account, actual tournament folder or actual game clock is used.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,existsSync,copyFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {spawn,execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {Station} from '../../tools/duet/station.mjs'
import {loadRunner} from '../../tools/duet/open/host.mjs'
import {read} from '../../tools/invite/io.mjs'
import {sha} from '../../tools/invite/draw.mjs'

const cache=join(import.meta.dirname,'../../.cache/duet')
mkdirSync(cache,{recursive:true})
const base=mkdtempSync(join(cache,'second-half-'))
const hook=registerHooks({load(url,ctx,next){
  const out=next(url,ctx)
  if(!url.endsWith('/duet/cup-policy.mjs'))return out
  return {...out,source:String(out.source).replace('...shared(count),mode',
    '...shared(count),maps:["coast"],lanes:[1],draws:{first:1,final:1,compare:1},mode')}
}})
const {prepare}=await import('../../tools/duet/pack.mjs')
const {organize,decodeEntry}=await import('../../tools/duet/cup-host.mjs')
const {readFirst}=await import('../../tools/duet/qualification.mjs')
const {openMeet,verifySeat}=await import('../../tools/director/meet.mjs')
const {message}=await import('../../tools/director/stories.mjs')
function spec(name){
  return {name,count:3,dir:join(base,name),work:join(base,name+'-work'),includeRuntime:false,makeZip:false,jobs:2}
}
const old=spec('before'),fresh=spec('after')
const loc=(cup,id,p='')=>join(cup.work,'AA-Seat-'+id,p)
const host=(cup,p)=>join(cup.work,'主办台',p)
const state=cup=>read(join(cup.dir,'private/event.json'))
const input=readFileSync(new URL('../../tools/invite/kit/template.pilot.js',import.meta.url),'utf8')
const program=id=>input.replace('pilot.local','trial.'+id).replace('0.35,level:true','1,manual:true,up:-1')
const silent=()=>{}
const ids=(await prepare(old)).seats
const check=loadRunner(old.dir,state(old).judge).checkPilot
const importCheck=()=>readFirst(old,state(old).config,state(old).judge,decodeEntry)
const first=new Map()
let time=Date.now()-3600000
function seat(cup,id){
  const dir=loc(cup,id),config=read(join(dir,'Judge/station.json'))
  return new Station({dir,config,now:()=>time,run:(op,x)=>check(x.file)})
}
const op=(s,op,args={})=>s.process({session:s.config.session,id:s.config.id,op,args})
for(const id of ids){
  const s=seat(old,id)
  s.enable('first');s.begin();first.set(id,s)
}
time+=3000000
for(const id of ids){
  const s=first.get(id)
  assert.equal((await op(s,'finish',{file:program(id)})).status.closed,time)
}
const remote=loc(old,'C','Return/C-first.aaresult'),mail=host(old,'收件箱/C-first.aaresult')
renameSync(remote,join(base,'pending.aaresult'))
await assert.rejects(importCheck(),/缺少首卷 C/)
copyFileSync(loc(old,'A','Return/A-first.aaresult'),mail)
await assert.rejects(importCheck(),/C 席/)
renameSync(join(base,'pending.aaresult'),mail)
assert.equal(Object.keys((await importCheck()).input).length,3)
const prevIndex=await organize('first',old.dir,old.work,silent)
const before=state(old)
for(const s of first.values()){
  const id=s.config.id
  if(id==='C')copyFileSync(host(old,'发中场/C-mid.aamid'),loc(old,id,'Inbox/C-mid.aamid'))
  s.enable('final');s.begin()
}
time+=2400000
for(const s of first.values())s.tick()
const options={...fresh,fromFirst:old}
await prepare(options)
await assert.rejects(prepare(options),/拒绝覆盖/)
assert.notEqual(state(fresh).session,before.session)
assert.deepEqual(state(fresh).commitments,before.commitments)
assert.deepEqual(state(fresh).locked.first,before.locked.first)
const meet=await openMeet(fresh.dir,fresh.work,join(base,'director'))
assert.match(message('final','open',3,null,meet.meta.kitVersion,true),/新会话/)
assert.doesNotMatch(readFileSync(loc(fresh,'A','发令卡.html'),'utf8'),/复制首轮提示词/)
const replays=await organize('first',fresh.dir,fresh.work,silent)
assert.deepEqual(replays.scores,prevIndex.scores)
assert.deepEqual(replays.rows.map(r=>r.draw),prevIndex.rows.map(r=>r.draw))
const desk=state(fresh)
for(const id of ids){
  verifySeat(meet,id)
  assert(!existsSync(loc(fresh,id,'Return/'+id+'-first.aaresult')))
  assert(!existsSync(loc(fresh,id,'Work/entrant.pilot.js')))
  assert(!existsSync(loc(fresh,id,'Judge/station.dat')))
  assert.throws(()=>decodeEntry(desk,readFileSync(loc(old,id,'Return/'+id+'-final.aaresult')),id,'final'))
  const s=seat(fresh,id)
  assert.equal(s.state.final.start,null)
  assert.throws(()=>s.enable('first'))
  const dest=loc(fresh,id,'Inbox/'+id+'-mid.aamid')
  const correct=readFileSync(dest)
  for(const wrong of [loc(old,id,'Inbox/'+id+'-mid.aamid'),host(fresh,'发中场/'+(id==='A'?'B':'A')+'-mid.aamid')]){
    copyFileSync(wrong,dest)
    assert.throws(()=>s.enable('final'))
    assert.equal(s.state.final.start,null)
  }
  writeFileSync(dest,correct)
}
// Use the same station executable and CLI as a remote Windows entrant.
const folder=loc(fresh,'A'),cwd=join(folder,'Work')
copyFileSync(process.execPath,join(folder,'Judge/node.exe'))
const judge=spawn(join(folder,'Judge/node.exe'),['Judge/station.cjs'],{cwd:folder,windowsHide:true})
let log=''
judge.stdout.on('data',s=>log+=s);judge.stderr.on('data',s=>log+=s)
try{
  for(let i=0;i<250&&!log.includes('裁判已就绪')&&judge.exitCode===null;i++)await delay(70)
  assert.match(log,/裁判已就绪/)
  const run=(...args)=>promisify(execFile)(join(cwd,'node.exe'),['arena.cjs',...args],{cwd,windowsHide:true,timeout:45000})
  await assert.rejects(run('start'))
  assert.equal(seat(fresh,'A').state.final.start,null)
  await run('start','final')
  assert.equal(readFileSync(join(cwd,'entrant.pilot.js'),'utf8'),program('A'))
  assert.equal(readFileSync(join(cwd,'history/first.pilot.js'),'utf8'),program('A'))
  assert(existsSync(join(cwd,'START.md')))
  assert(existsSync(join(cwd,'physics.cjs')))
  const summary=read(join(cwd,'halftime/index.json'))
  assert.equal(summary.owner,'A')
  assert.equal(summary.rows.length,4)
  assert(!JSON.stringify(summary).includes('trial.B'))
  assert(!existsSync(join(folder,'Return/A-first.aaresult')))
  const beforeStart=seat(fresh,'A').state.final.start
  await run('start','final')
  assert.equal(seat(fresh,'A').state.final.start,beforeStart)
  await run('practice','--vs=v1-B','--pairs=1')
  await assert.rejects(run('practice','--vs=v1-A'))
}finally{
  const closed=new Promise(resolve=>judge.once('close',resolve))
  if(judge.exitCode===null){judge.stdin.write('Q\n');await closed}
}
for(const id of ids){
  const s=seat(fresh,id)
  await s.resume()
  s.enable('final')
  const packet=s.begin()
  assert.equal(packet.prior,program(id))
  assert(!JSON.stringify(packet).includes('trial.'+(id==='A'?'B':'A')))
  assert.equal(s.current.deadline-s.current.start,2400000)
  assert.equal(s.status().canFinish,false)
  if(id==='B'){
    time=s.current.start+1800000
    assert.equal(s.status().canFinish,true)
    assert.equal((await op(s,'finish',{file:program('B').replace('up:-1','up:-0.8')})).status.closed,time)
  }else{
    time=s.current.deadline;s.tick()
  }
  const file=readFileSync(loc(fresh,id,'Return/'+id+'-final.aaresult'))
  const e=decodeEntry(desk,file,id,'final')
  assert.equal(e.firstHash,sha(program(id)))
  assert.equal(e.receipt.hash===e.firstHash,id!=='B')
}
await organize('auto',fresh.dir,fresh.work,silent)
await organize('verify',fresh.dir,fresh.work,silent)
assert.equal(read(join(fresh.dir,'reports/final/index.json')).overall.board.length,3)
assert.equal(read(join(fresh.dir,'reports/compare/index.json')).rows.length,24)
assert.deepEqual(state(old),before)
assert.equal(state(fresh).stage,'complete')
hook.deregister()
console.log('Three seats, detached lower half, authenticated first round, CLI, practice, replay verification and overall standings OK')
