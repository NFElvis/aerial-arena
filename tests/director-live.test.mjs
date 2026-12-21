import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {summarize,page} from '../tools/director/dashboard.mjs'
import {breakdown} from '../tools/director/practice-view.mjs'
import {interruptionHistory,waitForGateway,wakeSeat} from '../tools/director/service.mjs'
import {applyGrant,adjustedLimits} from '../tools/duet/service-window.mjs'
import {limits} from '../tools/duet/cup-policy.mjs'
import {pair,signText} from '../tools/duet/seal.mjs'

const opponents=['rookie','intercept','circle','pressure']
test('重连 · 只唤醒正在等待的一席，重复通知不另起会话，不改变计时或影响下一次等待',async()=>{
  const meet={home:mkdtempSync(join(tmpdir(),'aa-wake-')),seats:['C','D']}
  const c={status:'开发中',phase:'first',thread:'c'}
  const d={status:'开发中',phase:'first',thread:'d',firstCalls:5,first:{began:123,deadline:456}}
  const state={seats:{C:c,D:d},status:'运行中'},events=[]
  const seat={meet,phase:'first',s:d,host:{guard(){},persist(){}},set(p){Object.assign(d,p)},record:{add:kind=>events.push(kind)}}
  assert.throws(()=>wakeSeat(meet,state,'D'))
  const first=waitForGateway(seat,5000)
  assert.throws(()=>wakeSeat(meet,state,'C'))
  assert.throws(()=>wakeSeat(meet,state,'../D'))
  assert.throws(()=>wakeSeat(meet,{...state,status:'已停止'},'D'))
  wakeSeat(meet,state,'D')
  wakeSeat(meet,state,'D')
  await first
  assert.equal(events.length,1)
  assert.throws(()=>wakeSeat(meet,state,'D'))
  await waitForGateway(seat,8)
  assert.equal(events.length,1)
  assert.equal(d.firstCalls,5)
  assert.deepEqual(d.first,{began:123,deadline:456})
  assert.equal(c.status,'开发中')
  assert.equal(d.thread,'d')
})
const batch='first-1797856326117-e54c30',hash='aa'.repeat(32)
const scores=[[12,0,0,0],[12,0,0,0],[4,1,7,1],[6,0,6,1]]
function example(n=4){
  const rows=scores.slice(0,n).map(([win,draw,loss,ground],i)=>[opponents[i],{games:12,win,draw,loss,ground,penalties:0}])
  const sum=k=>rows.reduce((t,[,r])=>t+r[k],0)
  const totals={games:sum('games'),wins:sum('win'),draws:sum('draw'),losses:sum('loss'),crashes:sum('ground'),penalties:0}
  const source={opponents,map:'all',pairs:1,snapshot:'history/'+hash+'.pilot.js',totals,feedback:{byOpponent:Object.fromEntries(rows)}}
  const event={at:n,type:'practice',phase:'first',opponents,batch,hash,map:'all',...totals,complete:n===4}
  return {source,event}
}
test('看板 · 旧记录回填，对练中途三项，完赛一批四项不重复累计',()=>{
  const work=mkdtempSync(join(tmpdir(),'aa-scores-'))
  const place=join(work,'practice',batch)
  mkdirSync(place,{recursive:true})
  const rows=[]
  for(const n of [1,3,4]){
    const {source,event}=example(n)
    writeFileSync(join(place,'summary.json'),JSON.stringify(source))
    rows.push(event)
    const s=summarize(rows,work)
    assert.equal(s.practice,n*12)
    assert.equal(s.timeline.length,1)
    const item=s.timeline[0].practice
    assert.equal(item.complete,n===4)
    assert.equal(item.target,48)
    assert.deepEqual(item.lines.map(x=>x.id),opponents.slice(0,n))
    if(n===4)assert.deepEqual(item.total,{games:48,wins:34,draws:1,losses:13,crashes:2,penalties:0})
  }
  const s=summarize([...rows,rows.at(-1),{...rows.at(-1),batch:'first-1797856326118-e54c31'}],work)
  assert.equal(s.practice,96)
  assert.equal(s.timeline.length,2)
  assert.equal(s.variants[0].games,96)
})
test('看板 · 首版互练、单一陪练、缺失及不一致的数据',()=>{
  const {source,event}=example(1)
  const self={...event,opponents:['self'],complete:true}
  assert.equal(summarize([self]).timeline[0].practice.single,true)
  const second=structuredClone(source)
  second.opponents=['v1-C']
  second.feedback.byOpponent={'v1-C':second.feedback.byOpponent.rookie}
  assert.equal(breakdown(second,{...event,opponents:second.opponents}).lines[0].id,'v1-C')
  second.feedback.byOpponent['v1-C'].win=13
  assert.equal(breakdown(second,{...event,opponents:second.opponents}),undefined)
  const copy={...event,details:breakdown(source,event)}
  assert.equal(summarize([copy]).timeline[0].practice.lines.length,1)
  const missing=summarize([{...event,batch:'../../other'}]).timeline[0]
  assert.equal(missing.practice.lines.length,0)
  assert(!page({items:[missing]}).includes('../../other'))
})
test('补时 · 只覆盖开钟后网关中断的连续区间，不因连续拒绝重复累计',()=>{
  const r=(at,type,fields={})=>({at,type,phase:'first',...fields})
  const refused=at=>r(at,'exit',{result:'网关拒绝请求'})
  const call=(n,at)=>r(at,'call',{attempt:n})
  const rows=[call(1,1),refused(2),call(2,5),r(14,'tool'),refused(20),call(3,28),refused(31),call(4,40),r(41,'message'),refused(46)]
  assert.deepEqual(interruptionHistory(rows,'first',10,55),{intervals:[[20,40],[46,55]],open:46,reconnects:[4]})
  assert.deepEqual(interruptionHistory(rows,'final',null,55).intervals,[])
  const end=[...rows,call(5,60),r(61,'request'),r(65,'exit',{result:'已返回'}),call(6,68)]
  assert.deepEqual(interruptionHistory(end,'first',10,70),{intervals:[[20,40],[46,60]],open:0,reconnects:[4,5]})
})
test('补时 · 独立校验席位、阶段、原开钟、签名和区间，两个窗口同时顺延',()=>{
  const keys=pair(),start=Date.now()-30000
  const who={session:'s',kitHash:'v',id:'C',phase:'first',start}
  const note={...who,kind:'workbuddy-gateway-v1',issued:Date.now(),intervals:[[start+10,start+15011]]}
  const grant=signText(note,keys.priv)
  const next=adjustedLimits(limits,grant,who,keys.pub)
  assert.equal(start+next.first.minutes*60000,start+3600000+15001)
  assert.equal(start+next.first.finishAfterMinutes*60000,start+3000000+15001)
  assert.deepEqual(next.final,limits.final)
  for(const change of [{id:'D'},{start:start+1},{phase:'final'},{session:'t'}])
    assert.throws(()=>adjustedLimits(limits,grant,{...who,...change},keys.pub))
  const overlap=signText({...note,intervals:[...note.intervals,[start+11000,start+20000]]},keys.priv)
  assert.throws(()=>adjustedLimits(limits,overlap,who,keys.pub))
  assert.throws(()=>adjustedLimits(limits,grant,who,pair().pub))
  const current={start,deadline:start+3600000}
  const station={current,phase:'first',config:{...who,organizer:keys.pub,limits}}
  applyGrant(station,grant)
  applyGrant(station,grant)
  assert.equal(station.current.deadline,start+3615001)
  assert.equal(station.current.start,start)
})
test('临时工具故障只认主办人签发的已知原因，补时保留原开钟且不影响下半场',()=>{
  const keys=pair(),start=Date.now()-1500000
  const who={session:'compat',kitHash:'frozen',id:'F',phase:'first',start}
  const note={...who,kind:'organizer-interruption-v1',reason:'windows-tool-update',
    issued:Date.now(),intervals:[[start+10000,start+1235537]]}
  const proof=signText(note,keys.priv)
  const station={phase:'first',current:{start,deadline:start+3600000},config:{...who,organizer:keys.pub,limits}}
  applyGrant(station,proof)
  station.current.closed=start+4500000
  applyGrant(station,proof)
  assert.equal(station.current.start,start)
  assert.equal(station.current.deadline,start+3600000+1225537)
  assert.equal(Math.round(station.limits.first.finishAfterMinutes*60000),3000000+1225537)
  assert.deepEqual(station.limits.final,limits.final)
  for(const change of [{reason:'other'},{phase:'final'},{id:'G'},{start:start+1}]){
    assert.throws(()=>adjustedLimits(limits,signText({...note,...change},keys.priv),who,keys.pub))
  }
  assert.throws(()=>adjustedLimits(limits,proof,who,pair().pub))
})
