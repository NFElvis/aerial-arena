import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {register} from '../src/contest.ts'
import {encodeSortie,decodeSortie,reviewSortie} from '../src/sortie.ts'
import {artifacts} from '../tools/duet/pack.mjs'
import {loadRunner} from '../tools/duet/open/host.mjs'
import {builtinPilot} from '../tools/builtin-pilot.mjs'
import {policy,commitment,plan} from '../tools/duet/cup-policy.mjs'
import {runCupStage,eventsOf} from '../tools/duet/cup-round.mjs'
import {watchCup} from '../tools/duet/cup-view.mjs'
import {checkHostJobs,hostCapacity,hostPlan,recoverHostAbort} from '../tools/duet/concurrency.mjs'
import {analyse,recordGame,publicTape,gameReport} from '../tools/invite/review.mjs'
import {privateFile,publicFile} from '../tools/invite/io.mjs'
import {timeline} from '../tools/invite/timeline.mjs'
import {sha} from '../tools/invite/draw.mjs'

const key='42'.repeat(32),phase='first'
test('文件赛只重试一次主机超时，记录故障，不能重抽开局或重试选手判罚',async()=>{
  const failure=type=>Object.assign(Error(type),{event:{type,unit:'ms'}})
  let calls=0,notes=0
  const note=event=>{assert.equal(event.type,'host_abort');notes++}
  assert.equal(await recoverHostAbort(async()=>{
    if(++calls===1)throw failure('host_abort')
    return 'ok'
  },note),'ok')
  assert.deepEqual([calls,notes],[2,1])
  await assert.rejects(recoverHostAbort(async()=>{calls++;throw failure('host_abort')},note),/host_abort/)
  assert.deepEqual([calls,notes],[4,2])
  for(const e of [failure('pilot_limit'),failure('load_limit'),Error('host_abort')]){
    await assert.rejects(recoverHostAbort(async()=>{calls++;throw e},note),v=>v===e)
  }
  assert.deepEqual([calls,notes],[7,2])
})
const bundle=await artifacts(3),{judge}=bundle
const pilotWorker=bundle.portable['Judge/pilot-worker.cjs']
const specimen=readFileSync(new URL('../tools/invite/kit/template.pilot.js',import.meta.url),'utf8')
const file=body=>specimen.replace('return {thrust:0.35,level:true}',body)
const good=builtinPilot('gull'),bad=file('throw Error("private diagnostic")')
const delayed=file('if((globalThis.i=(globalThis.i||0)+1)>10)throw Error("private diagnostic");return {}')

test('主办台按赛程、可用内存和核心数分配线程，手动并行数可到 32',()=>{
  const GiB=2**30
  assert.equal(hostCapacity(4,32,16*GiB),20)
  assert.equal(hostCapacity(8,32,16*GiB),31)
  assert.equal(hostCapacity(16,64,32*GiB),32)
  assert.equal(hostCapacity(16,32,3*GiB),8)
  assert.equal(hostCapacity(16,8,16*GiB),7)
  assert.equal(hostCapacity(16,1,0),1)
  const automatic=hostPlan(16)
  assert.equal(automatic.verifyJobs,Math.min(20,automatic.jobs))
  assert.deepEqual(hostPlan(16,31),{jobs:31,verifyJobs:31})
  for(const n of [1,16,24,31,32])assert.equal(checkHostJobs(n),n)
  for(const n of [0,33,1.5,NaN,'4'])assert.throws(()=>checkHostJobs(n),/并行数/)
})

test('实战、整秒异常、同时判负和超额时，动作、额度、战报及录像与原裁判逐字节相同',async t=>{
  const {dir}=fixture(t)
  const {runContest:run,recordContest}=loadRunner(dir,judge)
  const game=plan(policy(2),phase,key)[0]
  for(const [a,b,expected]of [[good,builtinPilot('bell'),null],[delayed,good,60],[bad,bad,0],
    [file('for(;;){}'),good,0],[specimen+'\nthrow Error("private diagnostic")',good,0]]){
    const pair=await Promise.all([register(a),register(b)])
    const baseline=await recordContest(pair,game.map,game.draw,judge)
    const {record,report}=await recordGame(pair,game,judge,undefined,{run})
    assert.equal(sha(await encodeSortie(record)),sha(await encodeSortie(baseline)))
    if(expected===null)assert.equal(record.decision.failures.length,0)
    else assert.equal(record.decision.score.tick,expected)
    assert.deepEqual(report,analyse(baseline,game))
    const live=gameReport(game)
    const text=await publicTape(record,game,'trial',judge,live.frame)
    assert.equal(text.includes('private diagnostic'),false)
    const copy=await decodeSortie(text,judge)
    assert.equal(reviewSortie(copy,judge,false).corrections,0)
    assert.deepEqual(live.finish(copy.decision),report)
  }
})

function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'arena-round-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
  mkdirSync(join(dir,'private'))
  writeFileSync(join(dir,'private','pilot-worker.cjs'),pilotWorker)
  const config={...policy(3),draws:{first:1,final:1,compare:1},maps:['coast','fjord','city'],lanes:[1]}
  const sources={A:good,B:bad,C:delayed}
  const keys={first:key,final:'43'.repeat(32),compare:'44'.repeat(32)}
  const commitments=Object.fromEntries(Object.entries(keys).map(([p,k])=>[p,commitment(config,p,k)]))
  const state={name:'test',config,session:'42'.repeat(8),judge,kitHash:bundle.kitHash,keys,commitments,reports:{}}
  return {state,dir,ready:()=>config.seats,copy:id=>sources[id],log:()=>{}}
}

test('乱序完赛仍按原赛程出榜，末块、断点续算、合并表和两份录像均可核验',async t=>{
  const meet=fixture(t),{dir,state}=meet
  const run=options=>runCupStage(meet,phase,options)
  state.jobs=3
  state.verifyJobs=0
  const ranked=await run()
  const verify=()=>run({verify:true})
  await assert.rejects(verify(),/并行数/)
  state.verifyJobs=2
  const rows=ranked.rows
  assert.equal(rows.length,18)
  assert.deepEqual(rows.map(r=>r.no),Array.from({length:18},(_,i)=>i+1))
  assert.equal(state.reports.first.games,18)
  const dest=publicFile(dir,phase,'events.csv')
  const csv=readFileSync(dest,'utf8')
  assert.equal(eventsOf(dir,phase,rows),csv)
  assert.deepEqual([...new Set(eventsOf(dir,phase,[rows[11],rows[12]]).split('\r\n').slice(1,-1).map(r=>r.split('"')[1]))],['12','13'])
  rmSync(privateFile(dir,phase,'results','8.json'))
  assert.deepEqual(await run({jobs:2}),ranked)
  assert.deepEqual(await verify(),ranked)
  for(const [path,message] of [[dest,/合并事件表不符/],[publicFile(dir,phase,rows[0].path),/匿名录像校验失败/],
    [privateFile(dir,phase,'results','1.json.gz'),/主办录像校验失败/]]){
    const saved=readFileSync(path)
    writeFileSync(path,'changed')
    try{await assert.rejects(verify(),message)}
    finally{writeFileSync(path,saved)}
  }
  const previous=fixture(t)
  previous.state.jobs=1
  const legacy=await runCupStage(previous,phase)
  assert.deepEqual(await runCupStage(previous,phase,{verify:true}),legacy)
  assert.deepEqual(legacy.scores,ranked.scores)
  assert.deepEqual(legacy.rows,rows)
})

test('观众席轻量榜单与完整索引一致，战报只读对应的 12 局，兼容只有合并表的旧档',async t=>{
  const meet=fixture(t),{dir,state}=meet
  const index=await runCupStage(meet,phase,{jobs:2})
  const changed={...state.reports.first,indexHash:'0'.repeat(64)}
  await assert.rejects(watchCup(dir,{...state,reports:{first:changed}}),/本轮索引与记录不符/)
  const viewer=await watchCup(dir,state)
  t.after(viewer.close)
  const get=path=>fetch(viewer.origin+'/'+phase+'/'+path)
  const read=async path=>{
    const response=await get(path)
    assert.equal(response.status,200)
    return response.json()
  }
  const full=await read('index'),board=await read('index?view=board')
  assert.deepEqual(full,JSON.parse(JSON.stringify(index)))
  assert.deepEqual(board.seats,full.seats)
  for(const k of ['board','maps','highlights'])assert.deepEqual(board.scores[k],full.scores[k])
  assert.equal(board.rows.length,18)
  assert.equal((await get('index/1?view=board')).status,404)
  assert.equal((await get('timeline/19')).status,404)
  for(const [i,{stats,...row}]of board.rows.entries()){
    const g=full.rows[i]
    assert.equal(row.no,i+1)
    for(const [key,value]of Object.entries(row))assert.deepEqual(value,g[key])
    assert.deepEqual(stats,g.stats.map(({ground,collision,blind,peakG})=>({ground,collision,blind,peakG})))
    assert.ok(!('usage' in row||'sha256' in row||'draw' in row))
  }
  const merged=publicFile(dir,phase,'events.csv'),saved=readFileSync(merged)
  const detail=no=>timeline(dir,phase,index.rows[no-1],index.kits)
  const expected=await Promise.all(index.rows.map(g=>detail(g.no)))
  rmSync(merged)
  for(const no of [1,12,13,18])assert.deepEqual(await read('timeline/'+no),expected[no-1])
  const last=publicFile(dir,phase,'events','13.csv')
  writeFileSync(last,'"14","0","0","end"\r\n')
  assert.equal((await get('timeline/13')).status,500)
  writeFileSync(merged,saved)
  rmSync(last)
  assert.deepEqual(await read('timeline/18'),expected[17])
})

test('上下半场、改版对照和双机观众席遵循原权重，分组不受完成先后影响',async t=>{
  const meet=fixture(t),{dir,state}=meet
  const first=await runCupStage(meet,'first',{jobs:3})
  const original=meet.copy
  meet.copy=(id,p)=>p==='first'?original(id):original(({A:'B',B:'C',C:'A'})[id])
  const final=await runCupStage(meet,'final',{jobs:3})
  const compare=await runCupStage(meet,'compare',{jobs:3})
  assert.equal(compare.rows.length,72)
  assert.deepEqual(final.overall.weights,{first:30,final:70})
  for(const row of final.overall.board){
    const score=round=>round.scores.board.find(p=>p.id===row.id).points
    assert.equal(row.weighted,30*score(first)+70*score(final))
    assert.equal(row.outcomes.games,24)
  }
  for(const index of [final,compare]){
    assert.deepEqual(await runCupStage(meet,index.phase,{verify:true,jobs:2}),index)
  }
  const viewer=await watchCup(dir,state)
  t.after(viewer.close)
  // Hit the paired route first. A forfeited game must give a handled
  // response even when the board has not been opened in this process.
  const no=compare.rows.find(g=>!g.tick).no
  const url=viewer.origin+'/compare/pair/'+no+'/'
  assert.equal((await fetch(url+'A')).status,422)
  assert.equal((await fetch(url+'P')).status,404)
  for(const index of [final,compare]){
    const board=await (await fetch(viewer.origin+'/'+index.phase+'/index?view=board')).json()
    const full=JSON.parse(JSON.stringify(index))
    assert.deepEqual(board.config.weights,state.config.weights)
    assert.deepEqual(board.overall,full.overall)
    assert.deepEqual(board.scores.changes,full.scores.changes)
    for(const g of board.rows){
      const original=full.rows[g.no-1]
      assert.equal(g.version,original.version)
      if(index===compare)assert.equal(g.draw,original.draw)
    }
  }
})

test('同一封存的 AA 练习有无录像都给出相同报告，保留首中时刻和 30 秒统计',async t=>{
  const {dir}=fixture(t),{train}=loadRunner(dir,judge)
  const args={file:good,map:'coast',vs:'v1-B',pairs:1,seed:91,trace:true}
  for(const rival of [builtinPilot('bell'),delayed]){
    const direct=await train({args,judge,rival})
    const replay=await train({args:{...args,tapes:true},judge,rival})
    assert.ok(direct.valid)
    assert.deepEqual(direct,{...replay,recordings:[]})
    for(const [i,text] of replay.recordings.entries()){
      assert.equal(text.includes('private diagnostic'),false)
      const r=await decodeSortie(text,judge)
      const row=direct.rows[i]
      assert.equal(reviewSortie(r,judge,false).corrections,0)
      assert.deepEqual(row.stats,analyse(r,row,{training:true}).summary.stats)
      assert.ok(row.stats.every(v=>'damage30' in v&&'firstHitSeconds' in v))
    }
  }
})
