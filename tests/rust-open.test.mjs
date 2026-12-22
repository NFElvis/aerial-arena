import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {artifacts,buildTool} from '../tools/duet/pack.mjs'
import {loadRunner} from '../tools/duet/open/host.mjs'
import {policy,plan} from '../tools/duet/cup-policy.mjs'
import {register} from '../src/contest.ts'
import {reviewSortie,encodeSortie,decodeSortie} from '../src/sortie.ts'
import {arenaIds} from '../src/catalog.ts'
import {builtinPilot} from '../tools/builtin-pilot.mjs'
import {sha} from '../tools/invite/draw.mjs'

const root=mkdtempSync(join(tmpdir(),'aa-open-kernels-'))
test.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
async function load(name,kernel){
  const b=await artifacts(2,kernel)
  const dir=join(root,name)
  mkdirSync(join(dir,'private'),{recursive:true})
  const worker=b.portable['Judge/pilot-worker.cjs']
  assert.equal(sha(worker),b.judge.toolHash)
  writeFileSync(join(dir,'private','pilot-worker.cjs'),worker)
  const path=join(dir,'physics.cjs')
  writeFileSync(path,b.info['physics.cjs'])
  const lab=createRequire(import.meta.url)(path)
  return {lab,runner:loadRunner(dir,b.judge),dir,judge:b.judge,file:b.info['examples/template.pilot.js']}
}

test('06.5 的 AA 预测、决策计数、处罚和完整录像逐字节匹配相同环境的原版 JS',async()=>{
  const js=await load('js',null),fast=await load('wasm')
  assert.equal(fast.lab.backend,'wasm')
  assert.notEqual(js.judge.toolHash,fast.judge.toolHash)
  assert.throws(()=>loadRunner(fast.dir,js.judge),/封存/)
  assert.throws(()=>loadRunner(js.dir,fast.judge),/封存/)
  const specimen=js.file.replace('return {thrust:0.35,level:true}',`
    if(view.time<2){
      const p=AA.predictFlight({manual:true,up:.1},6)
      if(!p||AA.budget().turn!==29||AA.predictFlight({},30)!==null)throw Error('forecast')
      return {manual:true,up:p.y>view.self.y?.15:-.35,thrust:1}
    }
    return {manual:true,up:-.75,thrust:1}`)
  const forecast=await register(specimen)
  const regular=await register(builtinPilot('bell'))
  const fault=await register(js.file.replace('return {thrust:0.35,level:true}',"if(view.time>=1)throw Error('probe');return {}"))
  const games=plan(policy(2),'first','42'.repeat(32))
  for(const map of arenaIds){
    const {draw}=games.find(g=>g.map===map)
    const view=js.lab.observe(js.lab.start({map,seed:72}))
    const read=lab=>lab.tools(view).predictFlight({up:.23,right:.37,thrust:.5},14)
    assert.deepEqual(read(fast.lab),read(js.lab))
    for(const pair of [[forecast,regular],[fault,forecast]]){
      // Hold the envelope fixed for byte comparison only. Real events
      // always seal each runner with its own toolHash (checked above).
      const run=({runner})=>runner.recordContest(pair,map,draw,fast.judge)
      const baseline=await run(js),accelerated=await run(fast)
      assert.equal(baseline.decision.failures.length,Number(pair[0]===fault))
      const bytes=await encodeSortie(accelerated)
      assert.equal(sha(bytes),sha(await encodeSortie(baseline)),map)
      const copy=await decodeSortie(bytes,fast.judge)
      assert.equal(reviewSortie(copy,fast.judge,false).corrections,0)
    }
  }
})

test('封存工作线程不可静默切换内核，原生训练模块不进入文件赛',async()=>{
  await assert.rejects(artifacts(2,{native:Buffer.from('native')}),/可移植/)
  const invalid=await buildTool('practice-worker.mjs',null,{wasm:Buffer.from('invalid')})
  const file=join(root,'invalid.cjs')
  writeFileSync(file,invalid)
  assert.throws(()=>createRequire(import.meta.url)(file),/封存的 Wasm/)
})
