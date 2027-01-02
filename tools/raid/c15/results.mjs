// Organizer summary. First two lane families are practice, last two are
// held back for the simple strategy-selection experiment. Never decide openings by seat.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {summary,groups} from '../../tactics/numbers.mjs'
import {playDraw} from '../../../src/approaches.ts'
const dir=process.argv[2]??'.cache/study/report15c'
mkdirSync(dir,{recursive:true})
const read=name=>JSON.parse(readFileSync('.cache/study/'+name+'.json','utf8'))
const roster=read('final'),lanes=read('finalEntry')
const before=roster.filter(a=>a.mode==='base'),after=roster.filter(a=>a.mode==='C')
assert.equal(before.length,288);assert.equal(after.length,288);assert.equal(lanes.length,2304)
const same=(a,b)=>{for(const k of ['map','seed','blue','red','pair','flip'])assert.equal(a[k],b[k])}
before.forEach((a,i)=>same(a,after[i]))
const lane=r=>playDraw(r.seed)[0]>>>25&3
const sum=s=>s.reduce((n,a)=>n+a.score,0)
function field(s){
 const b=s.filter(r=>r.winner==='team').length,t=s.filter(r=>r.winner==='draw').length
 return {...summary(s),blue:b,red:s.length-b-t,hostRetry:s.filter(r=>r.retry).length}
}
function own(s){
 const hit=k=>s.filter(a=>a.a[+!a.flip][k]).length
 return {...field(s),points:sum(s),own:{flank:hit('flank'),assist:hit('assist'),cross:hit('cross'),again:hit('again')}}
}
const by=(s,k,stat)=>Object.fromEntries(Object.entries(groups(s,k)).map(([name,items])=>[name,stat(items)]))
const core=s=>({all:field(s),map:by(s,r=>r.map,field),lanes:by(s,lane,field)})
const outcome={prior:core(before),current:core(after),options:by(lanes,r=>r.bot,own),pairs:by(lanes,r=>r.pair,s=>by(s,r=>r.bot,own)),probe:{}}
for(const map of Object.values(groups(after,r=>r.map)))assert.deepEqual(Object.values(groups(map,lane)).map(x=>x.length),[12,12,12,12])
const tactics=Object.keys(outcome.options),base=tactics[0]
assert.equal(base,'stock')
const baseLane=lanes.filter(r=>r.bot===base)
for(const k of tactics){
 const group=lanes.filter(r=>r.bot===k)
 assert.equal(group.length,576);group.forEach((r,i)=>same(baseLane[i],r))
}
const mapLines=[]
const scoring=(set,opt)=>sum(set.filter(r=>r.bot===opt))
for(const [pair,set] of Object.entries(groups(lanes,r=>r.pair))){
 const totals={early:[0,0],late:[0,0],used:{}}
 for(const [map,group] of Object.entries(groups(set,r=>r.map))){
   const train=group.filter(r=>lane(r)<2),test=group.filter(r=>lane(r)>=2)
   assert.equal(train.length,16);assert.equal(test.length,16)
   // Stable tie break: prefer the original program on a tie.
   const pick=tactics.reduce((a,b)=>scoring(train,b)>scoring(train,a)?b:a)
   totals.used[map]=pick
   for(const [part,t] of [[train,totals.early],[test,totals.late]]){
     t[0]+=scoring(part,base);t[1]+=scoring(part,pick)
   }
   mapLines.push([pair,map,pick,...tactics.map(x=>scoring(train,x)),...tactics.map(x=>scoring(test,x))])
 }
 outcome.probe[pair]=totals
}
outcome.pooled={train:[0,0],test:[0,0]}
for(const q of Object.values(outcome.probe))for(const i of [0,1]){
 outcome.pooled.train[i]+=q.early[i];outcome.pooled.test[i]+=q.late[i]
}
for(const name of ['geometry','choices','spread','passA','passB','passC','blind','blindPass','energy','energyPass']){
 if(existsSync('.cache/study/'+name+'.json'))outcome[name]=by(read(name),r=>r.mode+'/'+r.bot,own)
}
writeFileSync(join(dir,'R15C.json'),JSON.stringify(outcome,null,2)+'\n')
const save=(name,columns,items)=>writeFileSync(join(dir,name+'.csv'),'\ufeff'+[columns,...items].map(a=>a.join(',')).join('\r\n')+'\r\n')
save('分图选路', ['对阵','地图','试选',...tactics.map(t=>'训练 '+t),...tactics.map(t=>'留出 '+t)],mapLines)
save('换边对照',['批次','规则','试验','对阵','地图','开局','路线组','蓝方','红方','得分','时长','迎头首伤','侧击','追兵','再次切入','交叉命中','最长近距平转','累计平转超出时间','触地数','坠毁数','到时'],[...roster,...lanes].map((r,i)=>{
 const p=r.a[+!r.flip]
 return [i<roster.length?'原四席':'进场',r.mode==='base'?'R15B':'R15C',r.bot,r.pair,r.map,r.seed,lane(r),r.blue,r.red,r.score,r.time,+r.front,+!!p.flank,+!!p.assist,+!!p.again,+!!p.cross,r.circle,r.stall,r.ground,r.crashes,+r.limit]
}))
for(const [k,x] of Object.entries(outcome.options))console.log(k,x.n,x.points,x.own,x.circle,x.limit,x.crash,x.hostRetry)
for(const [k,x] of Object.entries(outcome.pairs))console.log(k,...tactics.map(t=>x[t].points),outcome.probe[k].early,outcome.probe[k].late)
console.log(outcome.pooled,outcome.current.all)
