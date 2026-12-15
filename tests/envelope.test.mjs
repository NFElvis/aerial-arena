import {test} from 'node:test'
import assert from 'node:assert/strict'
import {jetIds} from '../src/fleet.ts'
import {step,HZ} from '../src/core.ts'
import {start,envelope,probe,topSpeed,circle,clean,manualRoll,reverse,pull,mouse90,scan} from '../tools/envelope/measure.mjs'

test('包线采样只读，平飞极速两侧的能量余量反号，极限外不伪造持续数据',()=>{
  for(const jet of jetIds){
    const a=start(jet,2250,666).p[0],copy=structuredClone(a)
    assert.equal(envelope(start(jet,2250,120).p[0]),null)
    const {brief,hold}=envelope(a)
    assert.ok(brief.rate>=hold.rate&&hold.rate>0)
    assert.ok(Math.abs(hold.ps)<.002&&Math.abs(hold.drift)<.00002)
    assert.ok(Math.abs(probe(a,brief.n,0,.00005).rate-brief.rate)<.005)
    assert.deepEqual(a,copy)
    const v=topSpeed(jet,2250)
    assert.ok(envelope(start(jet,2250,v-1).p[0]).straight.ps>0)
    const over=envelope(start(jet,2250,v+1).p[0])
    assert.ok(over.straight.ps<0)
    assert.equal(over.hold,null)
  }
})

test('手动左右滚转都在首次过 90° 时计时，不能等到 ±180° 跳变',()=>{
  for(const jet of jetIds){
    for(const sign of [-1,1]){
      const t=manualRoll(jet,2250,666,sign)
      const s=start(jet,2250,666),a=s.p[0]
      for(let i=0;i<Math.round(t.seconds*HZ);i++){
        assert.ok(Math.abs(a.bank)<Math.PI/2)
        step(s,[{manual:true,right:sign,lever:1},{}])
      }
      assert.ok(-sign*a.bank>=Math.PI/2&&Math.abs(a.bank)<1.7)
    }
    assert.equal(reverse(jet,2250,666),reverse(jet,2250,666,-1))
    assert.ok(pull(jet,2250,450)>0)
    assert.equal(pull(jet,2250,1000),0)
    assert.equal(mouse90(jet,2250,550).seconds,mouse90(jet,2250,550,-1).seconds)
  }
})

test('五机无加力稳盘与 12 秒手动实飞在中速区相符，异常数据不纳入复核',()=>{
  for(const jet of jetIds){
    const trial=circle(jet,2250,666)
    assert.ok(clean(trial),JSON.stringify({jet,trial}))
    assert.ok(!clean({...trial,stallTicks:1}))
    assert.ok(!clean({...trial,speedDrift:3}))
  }
  const r=scan('wisp',2250)
  assert.equal(r.tries[0].v,r.best)
  assert.ok(r.verified&&clean(r.verified))
  assert.ok(r.tries.slice(0,-1).every(c=>!clean(c)))
})
