import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync,mkdtempSync,cpSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
const kit=resolve(process.argv[2]??'dist/raid-practice-r15c')
const cwd=mkdtempSync(resolve('.cache/选手试飞 空格-'))
cpSync(kit,cwd,{recursive:true,filter:p=>!/[\\/]runs$/.test(p)})
const run=(...args)=>execFileSync(process.execPath,['aa.mjs',...args],{cwd,encoding:'utf8',windowsHide:true,timeout:180000})
const read=p=>JSON.parse(readFileSync(join(cwd,p),'utf8'))
const data=read('team.json')
assert.equal(data.default.pilots.length,2)
const bytes=await buildEngine()
assert.ok(Buffer.from(bytes).equals(readFileSync(join(cwd,'tools/raid/engine.mjs'))))
const e=await loadEngine(bytes)
for(const dir of ['new','old','opponent']){
 mkdirSync(join(cwd,dir))
 const blue=dir!=='opponent',file=blue?'pass15c':'ridge15b'
 const k=blue?'volt:heavy:PPRRRRSL:horizon':'wisp:classic:PPDDSSFF:twin'
 cpSync('examples/raid/'+file+'.js',join(cwd,dir,'test.js'))
 const p={kits:[k,k],pilots:['test.js','test.js'],entry:blue?dir==='new'?'right':'left':'mask'}
 writeFileSync(join(cwd,dir,'team.json'),JSON.stringify({default:p,maps:{city:{...p,entry:'cover'}}}))
}
const common=['--workers','2']
run('check','--out','preflight',...common)
assert.equal(read('preflight/report.json').rows.length,12)
run('test','--seat','2','--out','target','--detail','--save',...common)
for(const row of read('target/report.json').rows){
 assert.equal(row.planes.length,2)
 const other=+!row.ours[0]
 assert.equal(row.planes[other].shots,0)
 assert.equal(row.planes[other].damage,0)
 assert(row.log.seats[0].id===row.ours[0])
}
run('test','--lanes','--seconds','3','--out','lanes',...common)
assert.deepEqual(read('lanes/report.json').rows.map(r=>r.lane),[1,1,2,2,3,3,4,4])
const seen=new Set()
for(const id of ['regular','ridge','pass']){
 run('test','--map','caldera','--seed','41216','--seconds','45','--out',id,'--detail','--save',...common,...(id==='regular'?[]:['--vs',id]))
 const a=read(id+'/report.json'),setup=read(id+'/setup.json')
 assert.equal(a.opponent.id,id)
 seen.add(a.opponent.signature)
 assert.equal(a.rows.length,2)
 assert(!setup.teams.enemy.sources)
 for(const r of a.rows){
   assert.equal(r.planes.length,4)
   const enemy=r.planes.filter((_,i)=>!r.ours.includes(i))
   assert(enemy.some(m=>m.damage>0||m.shots>0)||r.log.events.some(v=>v[2]==='launch'&&!r.ours.includes(v[1])))
   const replay=new e.Projection(read(id+'/'+r.replay))
   assert(replay.index());assert.equal(replay.state.winner,r.winner)
 }
}
assert.equal(seen.size,3)
assert.throws(()=>run('test','--seat','1','--vs','pass'))
const args=['test','--team','new/team.json','--before','old/team.json','--vs','opponent/team.json','--map','pillars','--seed','5173001','--save',...common]
run(...args,'--detail','--out','paired')
run(...args,'--out','plain')
const rows=read('paired/report.json').rows
assert.equal(rows.length,4)
for(const [i,r] of rows.entries()){
 const tape=read('paired/'+r.replay),untouched=read('plain/'+r.replay)
 assert.deepEqual(tape,untouched)
 assert.equal(tape.format,'AA-R15C');assert.equal(tape.config.rules,'R15C')
 assert.equal(r.name,i%2?'now':'old');assert.equal(r.side,i<2?'blue':'red')
 const p=new e.Projection(tape);assert(p.index());assert.equal(p.state.winner,r.winner)
 assert(r.log.events.length>0)
}
assert(rows.some(r=>r.log.moments.some(m=>m.events.length>0)))
const line=JSON.parse(run('map','pillars','0','900','3200','0','900','-3200'))
assert.equal(line.sight,false);assert(line.minClearance<0)
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking']})
try{
 const p=await b.newPage({viewport:{width:1330,height:940}}),errors=[]
 await p.context().setOffline(true)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(/^http/.test(r.url()))errors.push(r.url())})
 await p.goto(pathToFileURL(join(cwd,'航线沙盘.html')).href)
 await p.screenshot({path:'.cache/atlas.jpg',fullPage:true})
 for(const map of ['coast','fjord','pillars','caldera','canyon','city']){
   await p.locator('[data-map="'+map+'"]').click()
   const loc=p.locator('#map')
   await loc.click({position:{x:105,y:150}});await loc.click({position:{x:165,y:350}})
   await p.fill('#a','1050')
   assert.match(await p.innerText('#coord'),/1050/)
   const text=await p.innerText('#coord');await p.click('#swap')
   assert.notEqual(text,await p.innerText('#coord'))
 }
 await p.setViewportSize({width:390,height:844})
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 assert.deepEqual(errors,[])
}finally{await b.close()}
console.log('PASS 6 图沙盘离线与移动宽度、12 次体检、单机靶、双机新旧换边、精细记录与原始录像完全一致',cwd)
