import {strict as assert} from 'node:assert'
import {mkdtempSync,readdirSync,readFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {farm} from '../../tools/trial15b/farm.mjs'
import {save,toolsFor,folder} from '../../tools/trial15b/seat.mjs'
import {hostTools,call} from '../../tools/trial15b/pipe.mjs'
const root=mkdtempSync(resolve('.cache/pressure-'))
const pool=farm(resolve('dist/raid-practice-r15b/tools/raid/train.mjs'))
console.log(root,pool.stats())
const work=id=>join(folder(root,id),'Work')
const holders=[]
const act=(id,...args)=>call(root,id,'arena',{args})
async function poll(id,tag,phase='done'){
 for(let i=0;i<2400;i++){
   const j=await act(id,'poll',tag)
   if(j.phase!=='running'){assert.equal(j.phase,phase,JSON.stringify(j));return j}
   await sleep(100)
 }
 throw Error('timeout')
}
function write(id,path,text){return call(root,id,'write',{path,text})}
try{
 for(const id of ['A','B']){
  mkdirSync(work(id),{recursive:true})
  for(const name of ['main.js','team.json'])copyFileSync('tools/trial15b/public/'+name,join(work(id),name))
  save(join(folder(root,id),'control','clock.json'),{phase:'running',start:Date.now(),end:Date.now()+600000})
  holders.push(await hostTools(root,id,toolsFor(root,id,pool)))
 }
 const start=Date.now()
 const a=await act('A','start','all','11000','50','2')
 assert.equal(a.total,600)
 await write('A','main.js','function pilot(){')
 await sleep(500)
 console.log('单席',pool.stats())
 const b=await act('B','start','all','11000','50','2')
 await sleep(1800)
 console.log('双席',pool.stats())
 const bad=await act('A','start','city','1001','1','2')
 await poll('A',bad.job,'failed')
 const done=await Promise.all([poll('A',a.job),poll('B',b.job)])
 const dt=(Date.now()-start)/1000
 const stats=pool.stats()
 console.log(dt+' s / 1200 games',stats)
 const rows=done.map((d,i)=>JSON.parse(readFileSync(join(work(i?'B':'A'),d.results),'utf8')))
 assert.equal(rows[0].length,600)
 assert.deepEqual(rows[0].map(r=>[r.map,r.seed,r.side,r.score,r.seconds]),rows[1].map(r=>[r.map,r.seed,r.side,r.score,r.seconds]))
 assert.equal(stats.seats.A.peak,stats.width)
 assert(stats.seats.B.peak>1)
 const task=await act('B','start','all','4300','1000','150')
 await sleep(100)
 await act('B','cancel',task.job)
 await poll('B',task.job,'cancelled')
 const f=await act('B','practice','all','11100','2','10')
 assert.equal(f.games,24)
 console.log('24 games 10s /',pool.stats())
 await act('B','export',b.job,'stats.json')
 await write('B','read.py','import json, statistics\nr=json.load(open("stats.json"))\nprint(len(r),statistics.mean(t["seconds"] for t in r))')
 const analysis=await act('B','run','read.py')
 assert.match(analysis.stdout,/600/)
 const code='if (!list().includes("previous.json")) write("next.json", JSON.stringify([{map:"city",count:2,seconds:4},{map:"coast",seconds:2}]))\nelse write("analysis.txt",String(JSON.parse(read("previous.json")).length))'
 await write('B','auto.js',code)
 const sw=await act('B','sweep','auto.js')
 const out=await poll('B',sw.job)
 assert.equal(out.done,6)
 assert.equal(readFileSync(join(work('B'),'analysis.txt'),'utf8'),'6')
 await assert.rejects(write('B','../A/main.js','test'))
 assert.equal((await act('B','submit')).ok,true)
 if(process.argv.includes('--full')){
    await write('A','main.js',readFileSync('tools/trial15b/public/main.js','utf8'))
    const t=Date.now()
    const pair=await Promise.all(['A','B'].map(id=>act(id,'practice','all','9881','2','150')))
    assert.deepEqual(pair[0].rows,pair[1].rows)
    const secs=pair[0].rows.map(r=>r.end)
    console.log('48 games 150s', (Date.now()-t)/1000,'s, endpoints',Math.min(...secs),Math.max(...secs))
 }
 console.log('PASS',analysis.stdout,out)
}finally{
 for(const f of holders)await f()
 await pool.close()
}
