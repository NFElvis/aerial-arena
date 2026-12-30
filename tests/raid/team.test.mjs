import assert from 'node:assert/strict'
import test from 'node:test'
import {tasks,within} from '../../tools/raid/team.mjs'

test('第二期 · 每个协作任务独占自己的源码、测试和交付目录',()=>{
  for(const k of ['id','branch'])assert.equal(new Set(tasks.map(t=>t[k])).size,tasks.length)
  for(const t of tasks){
    assert.match(t.id,/^[A-Z]$/)
    for(const path of t.paths){
      assert.match(path,/^(?:examples|tools\/raid|tests\/raid\/partner|docs\/raid\/deliveries)\//)
      assert.doesNotMatch(path,/\.\.|\\/)
      for(const v of tasks)assert.equal(within(v,path),t===v,path)
    }
    for(const file of ['src/raid/sim.ts','cups/01/verify.mjs','package.json','examples/boss-lab2/file','examples/director-lab/check.mjs','AGENTS.md'])
      assert.equal(within(t,file),false,file)
  }
  assert.equal(within(tasks.find(t=>t.id==='A'),'examples/boss-lab/行岳.js'),true)
  assert.equal(within(tasks.find(t=>t.id==='B'),'examples/director-lab/director.mjs'),true)
})
