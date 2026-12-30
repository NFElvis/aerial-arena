import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'

const cli=fileURLToPath(new URL('../../tools/raid/visibility.mjs',import.meta.url))
const run=(...args)=>promisify(execFile)(process.execPath,[cli,...args],{windowsHide:true})

test('可视性报告分别统计机动全过程与预警、发射后的短时间窗口',async()=>{
  const {stdout}=await run('--team','1','--games','1','--seed','7100','--seconds','60','--workers','1')
  const data=JSON.parse(stdout)
  assert.equal(data.games,1)
  assert.ok(data.seconds>12&&data.seconds<=60)
  const first=data.stages[0]
  assert.equal(first.launch.count,0)
  assert.ok(first.maneuvers.during>0&&first.seenSec>=.25)
  assert.ok(data.stages.some(s=>s.launch.count>0))
  for(const stage of data.stages){
    assert.ok(!Object.hasOwn(stage.launch,'during'))
    for(const row of [stage.launch,stage.maneuvers,...Object.values(stage.highlights)]){
      assert.ok(row.seen>=0&&row.seen<=row.count)
      if('during' in row)assert.ok(row.during>=0&&row.during<=row.count)
    }
  }
})
