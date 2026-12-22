import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {step,sense,BRAIN} from '../src/core.ts'
import {decodeAction} from '../src/programAction.ts'
import {arenaIds} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {artifacts} from '../tools/duet/pack.mjs'
import * as original from '../tools/invite/physics.mjs'

const dir=mkdtempSync(join(tmpdir(),'aa-engine-'))
const bundle=await artifacts()
const file=join(dir,'physics.cjs')
writeFileSync(file,bundle.info['physics.cjs'])
const lab=createRequire(import.meta.url)(file)
test.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))

function summary(initial,r){
  return {elapsed:(r.state.tick-initial.tick)/60,clearance:r.clearance,
    peakG:[0,1].map(i=>Math.max(...r.track.map(row=>Math.abs(row.planes[i].g)))),
    end:r.track.at(-1).planes,winner:r.state.winner,reason:r.state.reason,atTapeEnd:r.atTapeEnd}
}
test('选手包并行推演与逐条模拟一致，保持顺序、输入和提前结束，坏批次不会串入下一批',async t=>{
  const pool=lab.createPool(3)
  t.after(()=>pool.close())
  assert.throws(()=>lab.createPool(0))
  const tasks=arenaIds.flatMap((map,i)=>[1,2,3,4].map(lane=>{
    const options={map,seed:i*17+lane,lane,blue:{jet:jetIds[i%jetIds.length]}}
    const plan=[{steps:12,blue:{pointer:{right:0,up:.22},thrust:.7},red:{level:true}},
      {steps:8,blue:{right:-.5,up:.1,flaps:true},red:{manual:true,up:-.55}}]
    return lane%2?{options,plan}:{initial:original.start(options),plan}
  }))
  tasks.push({initial:lab.place(lab.start(),0,{x:0,z:0,y:1}),plan:[{steps:10}]})
  const before=structuredClone(tasks)
  const pending=pool.run(tasks)
  await assert.rejects(pool.run(tasks),/等待/)
  const actual=await pending
  assert.deepEqual(tasks,before)
  for(const [i,{options,initial=original.start(options),plan}]of tasks.entries()){
    assert.deepEqual(actual[i],original.branch(initial,plan))
    const s=original.fork(initial)
    for(const p of plan)for(let k=0;k<p.steps&&s.winner===null;k++){
      const input=[p.blue,p.red].map((a,id)=>decodeAction(JSON.stringify(a??{}),sense(s,id),true))
      for(let j=0;j<BRAIN;j++)step(s,input)
    }
    assert.deepEqual(actual[i].state,s)
    assert.deepEqual(lab.observe(s),original.observe(s))
  }
  assert.equal(actual.at(-1).state.tick,1)
  const bad={options:{},plan:[{steps:1,blue:{unknown:true}}]}
  await assert.rejects(pool.run([tasks[0],bad,tasks[1]]),/未知的操作字段/)
  const [one]=await pool.run([{...tasks[0],summary:true}])
  assert.deepEqual(one,summary(original.start(tasks[0].options),actual[0]))
  assert.deepEqual(await pool.run([]),[])
})

test('录像重试只复用未改变的原文，批量结果与逐条改飞相同，保留操作和空操作有区别',async()=>{
  const raw=bundle.info['examples/demo.sortie.json'],packet=JSON.parse(raw)
  const initial=lab.restore(raw,3),saved=structuredClone(initial)
  initial.p[0].life=0
  assert.deepEqual(lab.restore(raw,3),saved)
  const routes=[{name:'保留',plan:[{steps:12}]},{name:'替换',plan:[{steps:12,blue:{}}]}]
  for(const keepRecorded of [true,false]){
    const rows=await lab.compare({decision:3,routes,keepRecorded},raw)
    for(const [i,{name,plan}]of routes.entries()){
      const r=keepRecorded?original.retest(packet,3,plan):original.branch(saved,plan)
      assert.deepEqual(rows[i],{name,...summary(saved,r)})
    }
    assert.equal(rows[0].end[0].speed===rows[1].end[0].speed,!keepRecorded)
  }
  await assert.rejects(lab.compare({routes},''))
  lab.restore(packet,0)
  packet.record.checkpoints[0].p[0].life=0
  assert.throws(()=>lab.restore(packet),/校验/)
  assert.throws(()=>lab.restore(Buffer.from(JSON.stringify(packet))),/校验/)
  assert.deepEqual(lab.restore(raw,3),saved)
})

test('长路线摘要与完整轨迹一致，坏批次、不可复制的输入和关闭后重新运行互不干扰',async t=>{
  const plan=[{steps:560,blue:{right:.2,up:.3},red:{pointer:{right:.2,up:.4}}}]
  const options={map:'coast',seed:41}
  const routes=Array.from({length:6},(_,i)=>({name:'试飞 '+i,plan}))
  const rows=await lab.compare({...options,routes})
  const s=original.start(options),r=original.branch(s,plan)
  for(const [i,row]of rows.entries())assert.deepEqual(row,{name:routes[i].name,...summary(s,r)})
  const pool=lab.createPool(2)
  t.after(()=>pool.close())
  const job={options,plan:[{steps:1}]}
  await assert.rejects(pool.run([job,{...job,extra:()=>{}}]),/clone|复制/)
  await assert.rejects(pool.run([job,{options,plan:[]}]),/第 2 条路线/)
  await pool.close()
  assert.deepEqual(await pool.run([job]),[original.branch(s,job.plan)])
})

test('手册里的多线程脚本可以直接调用生成的单文件模块',async()=>{
  const code=bundle.info['FLIGHT.md'].split('## 批量推演\n')[1].split('```js\n')[1].split('```')[0]
  const {execFileSync}=await import('node:child_process')
  const path=join(dir,'trials.cjs')
  writeFileSync(path,code.replace('lab.createPool()','lab.createPool(2)'))
  const out=execFileSync(process.execPath,[path],{cwd:dir,encoding:'utf8',timeout:30000,windowsHide:true})
  assert.match(out,/^\d+[.\d]* \[/)
})
