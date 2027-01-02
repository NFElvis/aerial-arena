// Rebuild a recorded pair of practice variants after the invitation is over.
// Only the frozen referee executes code. Source is never loaded as a host module.
import {join,resolve} from 'node:path'
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {Worker,parentPort,workerData} from 'node:worker_threads'
import assert from 'node:assert/strict'
import {verify} from './prepare.mjs'
import {readJSON,textFile} from '../duet/files.mjs'
import {trainer,folder,encode,digest,maps} from './seat.mjs'
import {pairedScreen} from './screen.mjs'

const heavy=r=>r.planes.reduce((n,p)=>n+(p.byWeapon.heavy||0),0)
const sum=rows=>({wins:rows.filter(r=>r.score===1).length,draws:rows.filter(r=>r.score===0.5).length,
 losses:rows.filter(r=>!r.score).length,gun:rows.reduce((s,r)=>s+heavy(r),0)/rows.length})
async function reproduce({root,out,group}){
 const api=await import(pathToFileURL(trainer(root))),engine=await api.loadEngine(await api.buildEngine())
 const results=[]
 for(const {expected,team,other,seconds,file} of group){
   const {map,side,seed}=expected,flip=side==='red',pilots=[]
   const flags=['--rules','R15B','--team','2','--red','2','--map',map,'--seed',String(seed),'--seconds',String(seconds)]
   for(const [i,t] of (flip?[other,team]:[team,other]).entries()){
     if(!t)continue
     const cfg=t.maps[map]??t.default
     flags.push(i?'--redEntry':'--entry',cfg.entry)
     for(let k=0;k<2;k++){
       flags.push((i?'--redKit':'--kit')+(k+1),cfg.kits[k])
       pilots.push({id:(i?[0,3]:[1,2])[k],source:t.sources[cfg.pilots[k]]})
     }
   }
   const {config}=await api.settings(flags)
   const {row,tape}=await api.practiceRound(config,()=>api.play(engine,config,pilots,true))
   const score=row.winner==='draw'?.5:+(row.winner===(flip?'boss':'team'))
   assert.equal(score,expected.score,file+' 得分')
   assert.equal(row.seconds,expected.seconds,file+' 时长')
   assert.equal(row.reason,expected.reason,file+' 原因')
   const planes=row.planes.filter(p=>p.side===side)
   for(const [i,p] of planes.entries()){
     for(const k of ['id','life','damage','byWeapon','outAt','friendly'])assert.deepEqual(p[k],expected.planes[i][k],file+' '+k)
   }
   const bytes=encode(tape)
   writeFileSync(join(out,file),bytes,{flag:'wx'})
   results.push({...expected,sha256:digest(bytes),winner:row.winner,file})
 }
 return results
}
async function restore(root,seat,job,n0,n1){
 assert.equal(verify(root).mode,'staged')
 assert.equal(readJSON(join(root,'results/results.json')).games,252)
 const dir=join(folder(root,seat),'control')
 const ev=readFileSync(join(dir,'events.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s))
 const logged=ev.find(e=>e.games>0&&e.details?.job===job)
 assert(logged)
 const read=p=>{
   assert(/^blobs\/[a-f0-9]{64}\.txt$/.test(p))
   const data=textFile(dir,p,256000000)
   assert.equal('blobs/'+digest(data)+'.txt',p)
   return JSON.parse(data)
 }
 const plans=read(logged.details.plan),records=read(logged.details.record)
 function lookup(hash){
   if(hash==='auto')return null
   assert(/^[a-f0-9]{64}$/.test(hash))
   const team=JSON.parse(textFile(dir,'versions/'+hash+'.json',4000000))
   assert.equal(digest(encode(team)),hash)
   return team
 }
 const [p,q]=[n0,n1].map(name=>{
   const hits=plans.filter(v=>v.name===name)
   assert.equal(hits.length,1)
   return hits[0]
 })
 for(const k of ['group','count','seconds','seed','size','opponent'])assert.deepEqual(p[k],q[k])
 const [a,b]=[p,q].map(plan=>lookup(plan.tag)),other=lookup(p.opponent)
 const outRoot=join(root,'analysis')
 mkdirSync(outRoot,{recursive:true})
 const out=mkdtempSync(join(outRoot,seat+'-'+job+'-'))
 const data=[p,q].flatMap((plan,index)=>{
   const rows=records.filter(v=>v.plan===plan.name)
   assert.equal(rows.length,plan.size,'该方案未跑完或已取消')
   return rows.map(expected=>{
     assert(maps.includes(expected.map)&&Number.isInteger(expected.seed)&&['red','blue'].includes(expected.side))
     const file=expected.map+'-'+expected.seed+'-'+expected.side+'-'+index+'.raid.json'
     return {expected,team:index?b:a,other,seconds:p.seconds,file}
   })
 })
 const workers=Math.min(data.length,8)
 const results=(await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
   const w=new Worker(new URL(import.meta.url),{execArgv:[],workerData:{root,out,group:data.filter((_,k)=>k%workers===i)}})
   w.once('message',resolve);w.once('error',reject);w.once('exit',()=>reject(Error('复飞中断')))
 })))).flat()
 const pairs=results.filter(r=>r.plan===n0).map(early=>{
    const {map,side,seed}=early
    const late=results.find(r=>r.plan===n1&&r.map===map&&r.side===side&&r.seed===seed)
    assert(late)
    const delta=late.score-early.score
    return {map,side,seed,early,late,delta,bonus:delta*1000+heavy(late)-heavy(early)}
 }).sort((a,b)=>a.seed-b.seed||a.side.localeCompare(b.side))
 const summary=[sum(pairs.map(p=>p.early)),sum(pairs.map(p=>p.late))]
 const report={seat,job,sec:logged.sec,early:p,late:q,pairs,summary,experiment:{
   title:'训练复飞 · '+seat+' 席',caption:'同条件各 '+pairs.length+' 局　｜　每局 '+p.seconds+' 秒上限　｜　练习记录复算，不计分',
   labels:[n0,n1]}}
 if(seat==='C'&&job==='j839e73f876'&&n0==='dg0-dog'&&n1==='dg1-dog'){
   assert.equal(Object.values(a.sources).length,1)
   assert.equal(Object.values(b.sources).length,1)
   const src=Object.values(a.sources)[0]
   assert.equal(src.replace('"pred": 0,','"pred": 0.24,'),Object.values(b.sources)[0])
   assert.deepEqual(a.default.kits,b.default.kits)
   assert.equal(a.default.entry,b.default.entry)
   assert.deepEqual(a.maps,b.maps)
   report.experiment.title='Astra　·　多算 0.24 秒'
   report.experiment.labels=['原版　0 秒　·　6 胜 1 平 17 负','改版　0.24 秒　·　16 胜 1 平 7 负']
   assert.deepEqual(summary,[{wins:6,draws:1,losses:17,gun:26},{wins:16,draws:1,losses:7,gun:79.75}])
 }
 const api=await import(pathToFileURL(trainer(root)))
 await pairedScreen(api,out,report)
 const wins=pairs.filter(x=>x.delta===1).length,lost=pairs.filter(x=>x.delta===-1).length
 writeFileSync(join(out,'experiment.json'),encode(report))
 writeFileSync(join(out,'对照索引.md'),['# '+report.experiment.title,'','[双屏同步播放](双屏复飞.html)','',
  '重建开发阶段第 '+logged.sec+' 秒完成的 '+job+' 练习中两套配置。双方共用对手 '+p.vs+'、地图、开局和阵营，每局上限 '+p.seconds+' 秒。逐机伤害、武器、机况、出局、结算和胜负均与存档逐项核对。','',
  ...summary.map((s,i)=>'- '+[n0,n1][i]+'　'+s.wins+' 胜 '+s.draws+' 平 '+s.losses+' 负，雷鸣场均 '+s.gun.toFixed(2)+'。'),
  '','同开局负转胜 '+wins+' 场，胜转负 '+lost+' 场。仅用于验证这项训练，不计正式积分。','',
  '| 地图 | 编号 | 本席 | 左屏 | 右屏 | 雷鸣伤害 |','|---|---:|---|---|---|---|',
  ...pairs.map(r=>'| '+[r.map,r.seed,r.side==='red'?'红':'蓝',...[r.early,r.late].map(v=>'['+['负','平','胜'][v.score*2]+']('+v.file+')'),heavy(r.early)+' → '+heavy(r.late)].join(' | ')+' |')].join('\n'))
 console.log({out,summary,wins,lost,focus:pairs.toSorted((a,b)=>b.bonus-a.bonus)[0].late.file})
}
if(parentPort)parentPort.postMessage(await reproduce(workerData))
else await restore(resolve(process.argv[2]),...process.argv.slice(3))
