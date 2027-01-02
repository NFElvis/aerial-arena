import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {readFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync} from 'node:fs'
import {basicEnv,verifyCapacity} from '../director/process.mjs'
import {here} from './routes.mjs'
import {prepare,verify} from './prepare.mjs'
import {state,coordinate} from './control.mjs'
import {seats,folder,toolsFor} from './seat.mjs'
import {readJSON} from '../duet/files.mjs'
const base=resolve(here,'../../.cache')
mkdirSync(base,{recursive:true})
const root=await prepare(join(mkdtempSync(join(base,'trial-')),'演练 workspace'),{demo:true,paths:{}})
console.log('离线演练',root)
assert.equal(verify(root).mode,'demo')
assert.ok(state(root).every(r=>r.phase==='ready'&&r.starts===0))
await assert.rejects(coordinate(root,{confirmed:true}))
await assert.rejects(toolsFor(root,'A').act('arena',{args:['submit']}))
await verifyCapacity(3500)
const runs=[]
const test={limitMs:180000,command(id,resume,home,input){
 runs.push(id+(resume?'2':'1'))
 return {exe:process.execPath,args:[resolve(here,'../../tests/trial15b/mock.mjs'),root,id,join(here,'broker.mjs'),resume??''],input,cwd:join(home,'Gate'),env:basicEnv(),cpuRate:3500}
}}
const report=await coordinate(root,{test})
assert.equal(report.games,252)
assert.ok(!existsSync(join(root,'results')))
assert.equal(runs.length,8)
assert.ok(runs.slice(0,4).every(x=>['A','B'].includes(x[0])))
for(const {id,phase,starts} of state(root)){
 const dir=join(folder(root,id),'control')
 assert.equal(phase,'sealed')
 assert.equal(starts,2)
 const data=readFileSync(join(dir,'events.jsonl'),'utf8')
 assert.ok(!data.includes('MUST_NOT_APPEAR_TEST_FIXTURE'))
 assert.equal(readdirSync(join(dir,'history')).length,2)
 const saved=readJSON(join(dir,'sealed.json'))
 assert.ok(saved.team.sources['main.js'].includes('thrust: 0.9'))
 assert.ok(saved.notes)
 await assert.rejects(toolsFor(root,id).act('write',{path:'new.js',text:'x'}))
}
assert.equal((await coordinate(root,{test})).games,252)
assert.equal(runs.length,8)
console.log('PASS',runs)
