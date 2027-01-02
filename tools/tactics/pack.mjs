import {summary} from './numbers.mjs'
import {read,both,results,cup,hold,stage,select,pair} from './analyse.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {strict as assert} from 'node:assert'
const out=resolve(process.argv[2])
mkdirSync(out,{recursive:true})
const trials=['layout1','layout2','layoutHold','moves1','moves2','tacticMix','air','held','fire','confirm','aim','relay','finishCup','finishHold']
const expected=[144,144,288,336,336,576,336,480,288,576,168,576,72,72]
const csv=[['批次','地图方案','修改方打法','对阵','地图','开局','修改方阵营','胜方','修改方得分','时长','开局通视对数','首次发射','双方前10秒发射次数','首次命中','首次迎头','双方总伤害','前20秒总伤害','全场迎头伤害','修改方掩体侧击伤害','修改方命中追兵伤害','修改方交叉命中伤害','修改方重新接敌伤害','最长连续近距平转','全局盘旋达到10秒后累计时长','坠毁数','触地数','结尾无伤害时长','到时','蓝1','蓝2','红1','红2','修改方先减员含同时','确认可接应','接应后拖带局','触发二次切入队']]
const modes={base:'原版',bend:'山侧',angle:'迎头缓锁',cedar:'山侧加迎头缓锁'}
const report={revision:'R15B 离线战术研究',layout:{original:stage(cup),held:stage(hold),combined:stage(both)},batches:{},limits:[]}
for(const [i,file] of trials.entries()){
 const rows=read(file)
 assert.equal(rows.length,expected[i])
 report.batches[file]={n:rows.length,hostRetries:rows.filter(r=>r.retry).length}
 if(i>2&&!file.startsWith('finish'))report.batches[file].groups=results(rows)
 for(const r of rows){
   const a=r.a[+!r.flip]
   csv.push([file,modes[r.mode],r.bot,r.pair,r.map,r.seed,r.flip?'红':'蓝',r.winner==='team'?'蓝':r.winner==='boss'?'红':'平',r.score,r.time,r.seen,r.shoot,r.shot10,r.first,+r.front,r.damage,r.early,r.head,a.flank,a.assist,a.cross,a.again,r.circle,r.stall,r.crashes,r.ground,r.quiet,+r.limit,...[1,2,0,3].map(i=>r.left[i]),+(r.firstOut!=null&&r.firstOut===a.killed),a.offer??0,a.accept??0,r.a[0].reentry?'红':r.a[1].reentry?'蓝':''])
 }
}
for(const mode of ['base','cedar'])for(const limit of [90,105,120,135]){
 const g=select(both,mode),open=g.filter(r=>r.time>limit)
 const x=open.map(r=>[r,r.checkpoints.find(c=>c[0]===limit)])
 const win=y=>y>0?'team':y<0?'boss':'draw'
 report.limits.push({mode,limit,open:open.length,secondsSaved:open.reduce((n,r)=>n+r.time-limit,0)/g.length,
  changed:x.filter(([r,c])=>win(c[1])!==r.winner).length,reversed:x.filter(([r,c])=>c[1]&&r.winner!=='draw'&&win(c[1])!==r.winner).length,noDamage:x.filter(([r,c])=>c[2]===r.damage).length})
}
const combined=read('held').filter(r=>['stock','lead','pocket+cut'].includes(r.bot)).concat(read('confirm'))
report.validation=results(combined).map(r=>{
 const rows=select(combined,...r.key.split('/'))
 const earlyLoss=rows.filter(g=>(g.a[+!g.flip].killed??Infinity)<=25).length
 const firstLoss=rows.filter(g=>g.firstOut!=null&&g.a[+!g.flip].killed===g.firstOut).length
 const winAfterAssist=rows.filter(g=>g.a[+!g.flip].assist>0&&g.score===1).length
 return {...r,earlyLoss,firstLoss,winAfterAssist}
})
report.byMap={}
for(const [label,set] of Object.entries({layout:both,confirmation:read('confirm'),validation:combined})){
 report.byMap[label]=Object.fromEntries([...new Set(set.map(g=>g.map))].map(map=>[map,Object.fromEntries(['base','cedar'].map(mode=>[mode,summary(select(set,mode).filter(g=>g.map===map))]))]))
}
report.aimByPair=Object.fromEntries([...new Set(read('aim').map(g=>g.pair))].map(pair=>[pair,results(read('aim').filter(g=>g.pair===pair))]))
for(const file of ['air','fire']){
 const a=select(read(file)),b=select(read(file),'base','silent')
 report.batches[file].unchangedRadio=a.filter((g,i)=>['winner','time','damage','left'].every(k=>JSON.stringify(g[k])===JSON.stringify(b[i][k]))).length
}
report.runs=csv.length-1
assert.equal(report.runs,4392)
const finished=read('finishCup').concat(read('finishHold'))
function reentry(test){
 const active=test.filter(([,y])=>y.a.some(s=>s.reentry))
 const metrics=idx=>{
   const x=active.map(p=>p[idx])
   return {...summary(x),seconds:x.reduce((n,r)=>n+r.stall,0),
    aheadWins:active.filter(p=>p[idx].winner===(p[1].a[1].reentry?'team':'boss')).length}
 }
 for(const [x,y] of test){
   assert.equal(x.firstOut,y.firstOut)
   if(!y.a.some(a=>a.reentry))assert.deepEqual([x.winner,x.damage,x.time],[y.winner,y.damage,y.time])
 }
 return {all:summary(test.map(g=>g[1])),before:metrics(0),after:metrics(1),changed:active.filter(([x,y])=>x.winner!==y.winner).length}
}
const repeat=pair(select(both),finished)
report.finish={cup:reentry(repeat.slice(0,72)),other:reentry(repeat.slice(72)),total:reentry(repeat)}
const late=read('late')
assert.equal(late.length,72)
report.cupTurns={main:summary(late),seconds:late.reduce((n,r)=>n+r.stall,0),distribution:Object.fromEntries(
 Object.keys(late[0].delay).map(k=>[k,late.reduce((n,r)=>n+r.delay[k],0)]))}
report.relay=report.batches.relay.groups.map(g=>{
 const rows=select(read('relay'),...g.key.split('/'))
 return {key:g.key,offer:rows.filter(r=>r.a[+!r.flip].offer).length,accept:rows.filter(r=>r.a[+!r.flip].accept).length,
  firstLoss:rows.filter(r=>r.firstOut!=null&&r.a[+!r.flip].killed===r.firstOut).length,
  winWithSupport:rows.filter(r=>r.a[+!r.flip].assist&&r.score===1).length}
})
const cols=['批次','实验','局数','修改方得分','修改方遮蔽侧击局','修改方命中追兵局','修改方拉开反击局','长盘旋局','末段35秒无伤局','到时局','坠毁局','前20秒伤害占比百分数','分对阵得分']
const summaryCsv=[cols]
for(const file of trials.slice(3))for(const r of report.batches[file].groups??[])summaryCsv.push([file,r.key,r.n,r.points,r.own.flank,r.own.assist,r.own.again,r.circle,r.quiet,r.limit,r.crash,r.early,Object.entries(r.versus).map(([k,v])=>k+' '+v).join(' / ')])
for(const [name,data] of [['逐局对照',csv],['分组结果',summaryCsv]])writeFileSync(join(out,name+'.csv'),'\ufeff'+data.map(row=>row.join(',')).join('\r\n')+'\r\n')
writeFileSync(join(out,'研究数据.json'),JSON.stringify(report,null,2))
console.log(report.runs,report.limits.filter(x=>x.limit===120))
