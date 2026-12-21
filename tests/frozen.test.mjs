import test from 'node:test'
import assert from 'node:assert/strict'
import {frozen,guard,frozenBuild} from '../tools/frozen.mjs'

test('06 文件赛冻结模拟、裁判和回放，拒绝上一版内核，提交号与展示层可以更新',async()=>{
  assert.equal((await frozenBuild()).fingerprint,frozen.fingerprint)
  assert.throws(()=>guard({...frozen,fingerprint:'f'.repeat(64)}),/冻结版/)
  assert.equal(frozen.engine,'0.35.5')
  assert.equal(frozen.rules,'arena-1v1-r7')
  assert.throws(()=>guard(frozen,'0.35.4'),/冻结版/)
  assert.throws(()=>guard(frozen,frozen.engine,'arena-1v1-r6'),/冻结版/)
  assert.throws(()=>guard(frozen,'0.35.3'),/冻结版/)
  assert.throws(()=>guard(frozen,frozen.engine,'arena-1v1-r5'),/冻结版/)
  assert.throws(()=>guard(frozen,'0.35.2'),/冻结版/)
  assert.throws(()=>guard(frozen,frozen.engine,'arena-1v1-r4'),/冻结版/)
  assert.equal(guard({...frozen,commit:'new-ui'}).commit,'new-ui')
})
