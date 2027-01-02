import {copyFileSync,mkdtempSync,readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import {unzipSync} from '../../.cache/zip/node_modules/fflate/esm/index.mjs'
import {digest,encode,collect} from '../../tools/trial15b/seat.mjs'
const source=resolve(process.argv[2]),dir=mkdtempSync(join(tmpdir(),'Opus WSL 副本 '))
assert.equal(readdirSync(source).length,2)
const app=join(dir,'arena.mjs')
copyFileSync(join(source,'arena.mjs'),app)
const run=(...args)=>execFileSync(process.execPath,[app,...args],{encoding:'utf8',cwd:dir,windowsHide:true,env:{...process.env,NODE_OPTIONS:'',NODE_PATH:'',ARENA_WORKERS:'4'},stdio:'pipe',timeout:120000}).trim().split(/\r?\n/).filter(s=>s.startsWith('{')).map(s=>JSON.parse(s))
const read=name=>readFileSync(join(dir,name),'utf8')
const write=(name,value)=>writeFileSync(join(dir,name),value)
const [start]=run('start')
assert(start.remaining>=3598&&start.remaining<=3600)
assert.equal(run('start')[0].deadline,start.deadline)
assert.throws(()=>run('pack'))
for(const n of ['main.js','team.json','FLIGHT.md']){
 const control=readFileSync('tools/trial15b/public/'+n,'utf8').replaceAll('\r\n','\n').trimEnd()+'\n'
 assert.equal(read(n),control)
}
assert.equal(run('check')[0].checked,12)
assert.equal(run('practice','all','2211','1','150')[0].games,12)
assert.equal(run('trace','city','1122','1','3')[0].games,2)
const prior=read('main.js')
write('custom.js',prior.replace('0.85','0.9'))
const team=JSON.parse(read('team.json'))
team.maps.fjord={...team.default,entry:'trail',pilots:['custom.js','main.js']}
write('old.json',read('team.json'))
write('team.json',JSON.stringify(team))
write('batch.json',JSON.stringify([{name:'one',vs:'old.json',seconds:3},{name:'two',map:'fjord',seconds:3}]))
assert.deepEqual(run('batch','batch.json').map(r=>r.games),[12,2])
run('note','测试材料')
write('notes.md','示例说明')
const ready=collect(dir)
const [sub]=run('submit')
assert(sub.submitted&&sub.tag===digest(encode(ready)))
write('main.js','function pilot(v){')
assert.throws(()=>run('submit'))
assert.equal(run('status')[0].saved,sub.tag)
write('outside.txt','EXCLUDE_ME_PRIVATE_FILE')
const clock=JSON.parse(read('records/clock.json'))
clock.start-=3700000;clock.end-=3700000
write('records/clock.json',encode(clock))
assert.throws(()=>run('submit'))
write('records/clock.json',encode({...clock,start:clock.start+3700000,end:clock.end+3700000}))
run('pack')
const archive=unzipSync(readFileSync(join(dir,'Opus56-return.zip')))
const raw=n=>Buffer.from(archive[n]).toString('utf8')
const f=JSON.parse(raw('sealed.json'))
assert.deepEqual(f.team,ready)
assert.equal(raw('notes.md'),'示例说明')
assert.equal(raw('main.js'),prior)
assert.equal(raw('custom.js'),read('custom.js'))
assert(!Object.keys(archive).includes('outside.txt'))
assert(raw('records/events.jsonl').includes('测试材料'))
assert(!existsSync(join(source,'records')))
console.log('PASS · portable start / six-map swap / trace / batch / snapshot / expiry / ZIP',Object.keys(archive).length,'files',sub.tag)
