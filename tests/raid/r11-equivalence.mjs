// Compare the same 3v3 flown in an actual browser, a clean portable
// trainer and the source trainer. JS engines need not agree in the
// final bits of control axes. Discrete actions and outcomes must agree.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
const paths=process.argv.slice(2),format=paths[0]==='--r12'?(paths.shift(),'AA-R12'):'AA-R11'
assert.ok(paths.length>=2)
const engine=await loadEngine(await buildEngine())
const [first,...others]=paths.map(p=>JSON.parse(readFileSync(p,'utf8')))
const axes=new Set(['up','right','thrust','cursorX','cursorY'])
let differences=0,largest=0
function compare(a,b,key){
  if(a===b)return
  if(typeof a==='number'&&typeof b==='number'&&axes.has(key)){
    const gap=Math.abs(a-b)
    assert.ok(gap<1e-10)
    largest=Math.max(largest,gap);differences++;return
  }
  assert.ok(a&&b&&typeof a==='object'&&typeof b==='object','不同的字段 '+key)
  assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort())
  for(const k of Object.keys(a))compare(a[k],b[k],k)
}
assert.equal(first.format,format)
const replay=t=>{
  const p=new engine.Projection(t)
  assert.ok(p.index())
  const s=p.state
  return [s.winner,s.reason,s.p.map(q=>q.life),s.damage,s.friendly,p.events.map(x=>[x.tick,x.type,x.actor,x.target,x.weapon,x.detail])]
}
const result=replay(first)
for(const q of others){
  assert.equal(q.format,format)
  assert.equal(q.ticks,first.ticks)
  assert.equal(q.signature,first.signature)
  assert.deepEqual(q.rounding,first.rounding)
  compare(first.inputs,q.inputs,'')
  assert.deepEqual(replay(q),result)
}
console.log(JSON.stringify({tapes:paths.length,ticks:first.ticks,signature:first.signature,inputRows:first.inputs.length,events:result.at(-1).length,differences,largest}))
