import {test} from 'node:test'
import assert from 'node:assert/strict'
import {SpeedTime,measureSpeeds} from '../tools/speeds.mjs'
import {turnAt} from '../tools/handling-speeds.mjs'

test('速度统计按飞行时间计算，区间含起点，最密区间可跨整数档',()=>{
  const group=new SpeedTime()
  assert.equal(group.summarize(),null)
  for(const k of [499.8,500,525,598.7,645,800])group.add(k)
  const r=group.summarize()
  assert.equal(r.bands[450],1)
  assert.equal(r.bands[500],2)
  assert.equal(r.bands[800],1)
  assert.equal(r.densest100.n,4)
  assert.equal(r.median,525)
})
test('对局起飞段和后段无重复，双方席位等时记录，近距样本只取后段',()=>{
  const {report:{summary:s,ticks,matches}}=measureSpeeds([0],['coast'])
  assert.equal(matches,2)
  assert.equal(s.all.n,2*ticks)
  assert.equal(s.opening.n,2*2*15*60)
  assert.equal(s.opening.n+s.later.n,s.all.n)
  assert.equal(s.hunter.n,s.ace.n)
  assert.ok(s.close.n>0&&s.close.n<=s.later.n)
})
test('各档转弯实测左右一致，使用速度方向而非机头判定直角转弯',()=>{
  for(const v of [300,600,666,1000]){
    const t=turnAt(v)
    assert.deepEqual(t,turnAt(v,-1))
    assert.ok(t.nose1>t.path1&&t.seconds90>1&&t.exitKmh>0)
  }
})
