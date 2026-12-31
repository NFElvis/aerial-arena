import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {settings,buildEngine,loadEngine,play,practiceRound} from '../../tools/raid/train.mjs'
import {recipes} from '../../src/payload.ts'

test('R8 · 首选导弹匹配整备预设，三段旧配装仍可用，拒绝缺弹和非法弹种',async()=>{
  for(const {pack,first} of recipes){
    const {config}=await settings(['--rules','R8','--kit2','raven:laser:'+pack+':'+first])
    assert.equal(config.team[1].missile,first)
  }
  const {config}=await settings(['--rules','R8','--kit1','falcon:classic:MMSSLLBB','--kit2','wisp:heavy:FFBB----'])
  assert.equal(config.team[0].missile,'standard')
  assert.equal(config.team[1].pack,'FFBB----')
  for(const spec of ['MMSSLLBB:comet','--------:standard','MMSSLLBB:horizon:swift','MMSSLLBB:','MMSSLLBB:bogus'])
    await assert.rejects(settings(['--rules','R8','--kit1','falcon:classic:'+spec]),/配装|首选导弹/)
})

test('R8 · 四分钟时限、首选长空可在录像起点还原，R7 时限不变',async()=>{
  const args=['--rules','R8','--kit1','falcon:classic:MMSSLLBB:horizon']
  const {config}=await settings(args)
  assert.equal(config.limit,14400)
  assert.equal((await settings(['--rules','R7'])).config.limit,9000)
  await assert.rejects(settings(['--rules','R7','--seconds','181']),/seconds/)
  await assert.rejects(settings([...args,'--seconds','241']),/seconds/)
  const engine=await loadEngine(await buildEngine())
  const {tape}=await play(engine,{...config,limit:60},[],true)
  const p=new engine.Projection(tape)
  assert.equal(p.state.p[1].missile,'horizon')
  assert.equal(p.state.p[1].initialType,'horizon')
  assert.ok(p.index())
})

if(process.env.AA_R1_CHECK_DIST==='1')test('R8 · 独立练习包含追击示例，文档和工具时限一致',async()=>{
  const base=new URL('../../dist/raid-practice-r8/',import.meta.url)
  const {settings}=await import(new URL('tools/raid/train.mjs',base))
  assert.equal((await settings([])).config.limit,14400)
  const read=path=>readFile(new URL(path,base),'utf8')
  const guide=await read('docs/raid/选手练习.md')
  assert.match(guide,/默认 240 秒，可设 1 至 240/)
  assert.doesNotMatch(guide,/默认 150 秒|折锋/)
  assert.equal(await read('examples/raid/pursuit.js'),await read('../../examples/raid/pursuit.js'))
})

test('R8 · 主机超时只重试本局一次，保留记录，程序预算和旧版从不重试',async()=>{
  const config={rules:'R8'},msg='第 2 席 1464 帧，主机超时'
  let attempts=0
  const result=await practiceRound(config,async()=>{
    if(!attempts++)throw Error(msg)
    return {row:{seed:2418}}
  })
  assert.equal(attempts,2)
  assert.deepEqual(result.row,{seed:2418,hostRetry:msg})
  for(const [rules,cause,n] of [['R8',msg,2],['R7',msg,1],['R8','第 2 席 1464 帧，驾驶决策超过预算',1]]){
    let count=0
    await assert.rejects(practiceRound({rules},async()=>{count++;throw Error(cause)}),e=>e.message===cause)
    assert.equal(count,n)
  }
})
