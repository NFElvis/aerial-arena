// Offline, after the score sheet is published. Verify saved recordings independently.
import {readFileSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {Worker,workerData,parentPort} from 'node:worker_threads'
import assert from 'node:assert/strict'
import {readJSON,atom} from '../duet/files.mjs'
import {trainer,folder,seats,digest,encode} from './seat.mjs'
import {verify} from './prepare.mjs'
import {renderDesk} from './editor.mjs'
import {renderStandings} from './standings.mjs'
import {schedule} from './judge.mjs'
import {standingsData} from './standings.mjs'

const rel=(root,...parts)=>join(root,'results',...parts)
async function validate(root,rows,key){
 const api=await import(pathToFileURL(trainer(root)))
 const engine=await api.loadEngine(await api.buildEngine())
 let replays=0,forfeits=0
 for(const r of rows){
   const dir=String(r.id).padStart(3,'0')+'-'+r.blue+r.red+'-'+r.map
   const saved=readJSON(rel(root,'games',dir,'result.json'))
   assert.equal(saved.key,key)
   assert.equal(saved.digest,digest(JSON.stringify({key,row:r})))
   if(r.faults){assert(!r.replay&&r.faults.length);forfeits++;continue}
   const bytes=readFileSync(rel(root,'games',dir,'full.raid.json'))
   assert.equal(digest(bytes),r.replay.sha256)
   const tape=JSON.parse(bytes.toString('utf8')),projection=new engine.Projection(tape)
   assert.equal(tape.signature,r.replay.signature)
   assert.equal(tape.config.seed,r.seed)
   assert.equal(tape.config.map,r.map)
   assert(projection.index(),'复算失败 #'+r.id)
   assert.equal(projection.state.winner,r.run.winner)
   assert.equal(projection.state.tick,r.run.ticks)
   replays++
 }
 return {replays,forfeits}
}
function split(root,rows,key,threads=6){
 return Promise.all(Array.from({length:threads},(_,i)=>new Promise((resolve,reject)=>{
   const w=new Worker(new URL(import.meta.url),{execArgv:[],workerData:{root,rows:rows.filter((_,j)=>j%threads===i),key}})
   w.once('message',resolve)
   w.once('error',reject)
   w.once('exit',()=>reject(Error('录像核对中断')))
 })))
}
function activity(root,id,demo){
 const dir=join(folder(root,id),'control')
 const events=readFileSync(join(dir,'events.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s))
 const picks=kind=>events.filter(e=>e.kind===kind)
 const completed=picks('practice').filter(e=>e.games>0),versions=events.filter(e=>['submit','finish'].includes(e.kind))
 const sealed=readJSON(join(dir,'sealed.json')),clock=readJSON(join(dir,'clock.json'))
 assert(clock.phase==='sealed'&&sealed.at<=clock.end)
 assert.equal(sealed.tag,digest(encode(sealed.team)))
 assert.equal(sealed.tag,versions.at(-1).tag)
 assert.equal(clock.end-clock.start,demo?180000:3600000)
 assert(!sealed.notes||existsSync(join(dir,sealed.notes)))
 for(const record of completed){
   const data=readFileSync(join(dir,record.details.record))
   assert.equal(record.details.record,'blobs/'+digest(data)+'.txt')
   assert.equal(JSON.parse(data.toString('utf8')).length,record.games)
 }
 return {id,starts:clock.starts,edits:picks('write').length,practice:completed.reduce((total,e)=>total+e.games,0),
   submits:versions.length,versions:new Set(versions.map(v=>v.tag)).size,notes:picks('note').length,document:!!sealed.notes,
   scripts:events.filter(e=>e.title==='完成脚本').length,pauses:picks('pause').length,
   firstSave:versions[0].sec,lastSave:versions.at(-1).sec,hash:sealed.tag}
}
async function main(root){
 const demo=existsSync(join(root,'DEMO'))
 assert.equal(verify(root).mode,demo?'demo':'staged')
 const line=readJSON(join(root,'lineup.json')),openings=readJSON(join(root,'host/openings.json'))
 assert.equal(line.openingCommitment,digest(encode(openings)))
 const report=readJSON(rel(root,'results.json'))
 assert.equal(report.mode,demo?'rehearsal':'match')
 assert.equal(report.games,252)
 const expected=schedule(openings)
 assert.equal(report.rows.length,expected.length)
 for(const [i,r] of report.rows.entries())for(const [k,v] of Object.entries(expected[i]))assert.equal(r[k],v)
 standingsData(report,line,Object.fromEntries(seats.map(id=>[id,readJSON(join(folder(root,id),'control','sealed.json'))])))
 const stats=seats.map(id=>activity(root,id,demo))
 const checked=await split(root,report.rows,report.key)
 const tests={games:report.games,replays:checked.reduce((n,r)=>n+r.replays,0),forfeits:checked.reduce((n,r)=>n+r.forfeits,0),stats}
 assert.equal(tests.games,tests.replays+tests.forfeits)
 atom(join(root,'核对记录.json'),JSON.stringify(tests,null,2))
 await renderDesk(root)
 renderStandings(root)
 console.log(tests)
}
if(parentPort)parentPort.postMessage(await validate(workerData.root,workerData.rows,workerData.key))
else await main(resolve(process.argv[2]))
