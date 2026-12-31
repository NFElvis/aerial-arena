// Read independent batches and construct an offline review, with the
// original rows alongside it. Never write to an existing release folder.
import {copyFileSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const base=resolve('.cache/lead11'),out=join(base,'review')
for(const name of ['数据','录像','程序'])mkdirSync(join(out,name),{recursive:true})
const load=(path,dst=path.replaceAll('/','-'))=>{
 const file=join(base,path+'.json')
 copyFileSync(file,join(out,'数据',dst+'.json'))
 return JSON.parse(readFileSync(file,'utf8'))
}
const round=v=>Math.round(v*100)/100
const avg=(rows,fn)=>round(rows.reduce((sum,x)=>sum+fn(x),0)/rows.length)
const data={pairs:{},pilot:{},mouse:{},tide:{},formation:load('matrix/matrix'),tries:0}
const games={}
for(const number of [10,11]){
 for(const key of ['pair','heavy','laser','normal',...(number===11?['adjusted','team','teamLaser']:[])]){
  const file='hold'+number+'/'+key
  const obj=load(file)
  const {config,rows,summary:s}=obj
  assert.equal(s.games,100)
  assert.equal(config.seed,885101)
  assert.equal(config.rules,'R'+number)
  const matches=f=>rows.filter(f).length,event=(type,name)=>matches(g=>g.detail.some(e=>e[1]===type&&(e[4]===name||e[5]===name)))
  games[key+number]=obj
  data.pilot[key+number]={name:key,rules:number,wins:s.wins,median:s.medianSeconds,limit:s.atLimit,
   third:event('phase','迎头截击'),lance:event('launch','lance'),cobra:event('maneuver','眼镜蛇反咬'),slice:event('maneuver','矢量斜切'),
   tide:event('launch','salvo'),tideKill:event('kill','salvo'),crashes:matches(g=>g.detail.some(e=>e[1]==='crash'&&e[2]===0))}
  data.tries+=matches(r=>r.hostRetry)
  copyFileSync(join(base,file+'.raid.json'),join(out,'录像','R'+number+'-'+key+'-885101.raid.json'))
 }
 for(const level of ['ace','elite']){
  const d=load('blind'+number+'-'+level)
  assert.equal(d.config.seed,915301);assert.equal(d.report.games,80)
  data.mouse[level+number]={wins:d.report.wins,stick:d.report.twoSecTail,tail:d.report.maxTail,damage:round(d.report.tailDamage/80),alive:d.report.leadAlive,seconds:d.report.seconds[1]}
 }
}
for(const [key,a,b] of [['pair','pair10','pair11'],['heavy','heavy10','heavy11'],['laser','laser10','laser11'],['normal','normal10','normal11'],['adjusted','heavy11','adjusted11']]){
 const c=[0,0,0,0],l=games[a],r=games[b]
 assert.deepEqual(l.config.team,r.config.team)
 if(key!=='adjusted')assert.deepEqual(l.pilots.map(x=>x.sha256),r.pilots.map(x=>x.sha256))
 for(const [i,g] of l.rows.entries()){
  assert.equal(g.seed,r.rows[i].seed)
  c[Number(g.winner==='team')*2+Number(r.rows[i].winner==='team')]++
 }
 data.pairs[key]={a,b,c}
}
const lab=load('tide-final')
for(const number of [10,11])for(const level of ['ace','elite']){
 const group=lab.rows.filter(q=>q.rules==='R'+number&&q.boss===level)
 data.tide[level+number]=['straight','turn','evade'].map(key=>{
  const rows=group.map(q=>q[key])
  return {n:rows.length,hits:rows.filter(r=>r.hits).length,damage:avg(rows,r=>r.dose),earliest:round(Math.min(...rows.map(q=>q.first??Infinity))/60),kills:rows.filter(r=>r.shotDown).length}
 })
}
const trials=load('final.lab'),used=trials.filter(r=>r.used)
data.cobra={total:trials.length,used:used.length,peak:used.filter(r=>r.base.peak>=90).length,groups:['base','alt'].map(key=>({
  dealt:avg(used,r=>r[key].given),received:avg(used,r=>r[key].lost),arc:avg(used,r=>r[key].arc/60),tail:avg(used,r=>r[key].tail/60)}))}
for(const name of ['pair.js','coop-pair.js','flight.js'])copyFileSync('examples/raid/'+name,join(out,'程序',name))
copyFileSync(join(base,'hold11/inertial-pair.js'),join(out,'程序/inertial-pair.js'))
for(const m of data.formation){
 copyFileSync(join(base,'matrix',m.name+'.json'),join(out,'数据','formation-'+m.name+'.json'))
 if(['3v3','1v3','2v3','3v2','1v1'].includes(m.name))copyFileSync(join(base,'matrix',m.name+'.raid.json'),join(out,'录像','R11-'+m.name+'-41077.raid.json'))
}
assert.equal(data.formation.length,15)
data.tries+=data.formation.reduce((n,r)=>n+r.retries,0)
writeFileSync(join(out,'数据/summary.json'),JSON.stringify(data,null,2))
const html=readFileSync('tools/raid/report11.html','utf8').replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
writeFileSync(join(out,'实战复盘.html'),html)
console.log('R11 实战复盘',out,'按原开局重试',data.tries)
