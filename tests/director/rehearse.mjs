import {registerHooks} from 'node:module'
import {mkdirSync,mkdtempSync,readFileSync,copyFileSync,existsSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../../',import.meta.url))
const cache=join(root,'.cache','duet');mkdirSync(cache,{recursive:true})
const base=mkdtempSync(join(cache,'director-')),dir=join(base,'host'),work=join(base,'work'),home=join(base,'studio')
console.log('隔离演练目录',base)
const hook=registerHooks({load(url,ctx,next){
 const result=next(url,ctx)
 if(!url.endsWith('/duet/cup-policy.mjs'))return result
 return {...result,source:String(result.source).replace('...shared(count),mode','...shared(count),maps:["coast"],lanes:[1],draws:{first:1,final:1,compare:1},mode')}
}})
const {prepare}=await import('../../tools/duet/pack.mjs')
const {openMeet,initPlan,save,observe,load}=await import('../../tools/director/meet.mjs')
const {readLog}=await import('../../tools/director/record.mjs')
const {Director}=await import('../../tools/director/director.mjs')
const {persist}=await import('../../tools/duet/persist.mjs')
const {snapshot,page}=await import('../../tools/director/dashboard.mjs')
const {tools}=await import('../../tools/director/adapters.mjs')
await prepare({name:'rehearsal',count:4,dir,work,makeZip:false,includeRuntime:false})
const meet=await openMeet(dir,work,home)
assert.equal(meet.meta.kitVersion,'06.5')
assert.match(readFileSync(join(work,'主办台','准备自动调度.cmd'),'utf8'),/cli\.mjs" panel /)
assert(!existsSync(join(home,'lineup.json')))
assert.deepEqual(meet.seats,['A','B','C','D'])
const plan=initPlan(meet,{})
for(const [i,id] of meet.seats.entries()){
  copyFileSync(process.execPath,join(meet.seat(id),'Judge','node.exe'))
  const tool=tools[i]
  plan.players[id]={label:['风隼','雪鸮','海燕','夜鹰'][i]+' · 演练',tool,model:'fixture',provider:['openai','test','test','google-subscription'][i]}
}
save(join(home,'lineup.json'),plan)
let count=0
const fixture={
 judge:spec=>({...spec,args:['--import',new URL('fixture-clock.mjs',import.meta.url).href,...spec.args]}),
 agent:(s,{id,phase,role,seat,session,prompt})=>{
   assert(prompt.includes(role==='open'?'首':role==='recall'?'叫回':'采访'))
   count++
   return {exe:process.execPath,args:[fileURLToPath(new URL('participant.mjs',import.meta.url)),s.tool,id,phase,role,session??'fresh'],cwd:join(seat,'Work')}
 }
}
const run=()=>new Director(meet,plan,{fixture}).run()
let state
try{
 const partial=new Director(meet,plan,{fixture,print:text=>{
  if(text==='首轮互打与中场分发')partial.stop()
 }})
 await assert.rejects(partial.run(),/主办人停机/)
 assert.equal(count,8)
 assert.equal(load(join(home,'progress.json')).status,'已停止')
 assert(!existsSync(join(dir,'reports','first','index.json')))
 console.log('首轮封卷后停止，恢复时不再请求首轮选手')
 state=await run()
}catch(e){
 for(const id of meet.seats){
  const path=join(meet.seat(id),'Work','fixture-error.txt')
  if(existsSync(path))console.log(id,readFileSync(path,'utf8').slice(0,1200))
 }
 throw e
}
assert.equal(state.status,'已完成')
assert.deepEqual(state.counts,{first:12,final:12,compare:48})
assert.equal(count,20)
for(const id of meet.seats){
 const s=state.seats[id],round=observe(meet,id)
 assert.equal(s.thread,'private_conversation_'+id)
 assert.equal(s.interviewed,true)
 assert.equal(state.results[id].change.games,6)
 assert.equal(state.results[id].versusFinal.games,6)
 assert.equal(state.results[id].overall.outcomes.games,12)
 assert(Number.isFinite(state.results[id].improvement.average))
 assert.equal(state.results[id].final.games,6)
 const {overall,first,final}=state.results[id]
 assert.equal(overall.points,(30*first.points+70*final.points)/18)
 assert(overall.rank>=1&&overall.rank<=4)
 assert.equal(round.first.used,2);assert.equal(round.final.used,2)
 assert.equal(load(join(meet.seat(id),'Work/halftime/index.json')).rows.length,6)
 const rows=readLog(join(home,'seats',id,'events.jsonl'))
 for(const tag of ['interview','tool','receipt','practice','selftest','revision','notes','locked'])assert(rows.some(r=>r.type===tag),tag)
 assert.equal(rows.filter(r=>r.role==='recall').length,2)
 assert(!JSON.stringify(rows).includes('EXCLUDED_PRIVATE_FIELD'))
}
await run()
assert.equal(count,20)
const output=page(snapshot(meet,plan,state,true))
assert(output.includes('"directorVersion":"0.2.0"')&&output.includes('"kitVersion":"06.5"'))
for(const s of ['private_conversation_','EXCLUDED_PRIVATE_FIELD','BEGIN PRIVATE KEY',meet.meta.session,meet.meta.seats.A.access,work])assert(!output.includes(s))
persist(join(root,'versions/director/demo/index.html'),output)
const audit=readFileSync(join(home,'公平性核对.md'),'utf8')
assert.match(audit,/练习串行/)
assert.equal(audit.split('\n').filter(line=>/^\| [A-D] \| /.test(line)).length,8)
assert(!audit.includes('private_conversation_'))
const article=readFileSync(join(home,'复盘.md'),'utf8')
assert(article.includes('综合分')&&article.includes('选手自述')&&article.includes('对照 #')&&!article.includes('private_conversation_'))
persist(join(root,'versions/director/demo/复盘.md'),article)
hook.deregister()
// The disposable rehearsal ships no runtime. Keep its small reports, drop
// only the heavyweight copies made by this script and its judge.
for(const id of meet.seats)for(const folder of ['Work','Judge']){
 const path=join(meet.seat(id),folder,'node.exe')
 if(existsSync(path))unlinkSync(path)
}
console.log('4 席 · 8 次叫回 · 4 次原会话采访 · 72 局正式流程演练 · 重启未重打')
