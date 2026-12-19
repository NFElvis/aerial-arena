import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {selftest} from '../tools/duet/driving.mjs'
import {start,advance,observe} from '../tools/invite/physics.mjs'
import {jetIds} from '../src/fleet.ts'
import {sha} from '../tools/invite/draw.mjs'

const template=await readFile(new URL('../tools/invite/kit/template.pilot.js',import.meta.url),'utf8')
const fileFor=(body,jet='falcon')=>template.replace('jet: falcon','jet: '+jet)
  .replace('return {thrust:0.35,level:true}',body)

test('驾驶自测 · 固定姿态只改变滚转，双向角度与正式观测一致，记录时间和动作先后对应',async()=>{
  const file=fileFor('return {pointer:{right:view.target.right,up:view.target.up},thrust:1,flaps:view.time<.1}')
  const r=await selftest({file,trace:true})
  assert(r.valid)
  assert.equal(r.sha256,sha(file))
  assert.equal(r.decisionHz,10)
  assert.equal(r.poses.length,2)
  assert.equal(r.flights.length,6)
  for(const [i,{target,probes}] of r.poses.entries()){
    assert.equal(target.right,i?-.3:.3)
    assert.equal(target.up,i?-.1:.1)
    assert.deepEqual(probes.map(p=>p.bankDeg),[0,-90,90,180])
    for(const p of probes){
      assert.equal(p.mode,'pointer')
      assert.equal(p.right,target.right)
      assert.equal(p.up,target.up)
    }
  }
  for(const {id,decisions,seconds} of r.flights){
    const tr=r.series[id]
    assert.equal(tr.length,decisions+1)
    assert.equal(tr[0].t,0)
    assert.equal(tr[0].flaps,false)
    assert.equal(tr[0].action.flaps,true)
    assert.equal(tr[1].t,.1)
    assert.equal(tr[1].flaps,true)
    assert.equal(tr[1].action.flaps,false)
    assert.equal(tr[2].flaps,false)
    assert.equal(tr.at(-1).t,seconds)
    assert.equal(tr.at(-1).action,null)
    assert.equal(tr.some(x=>'other' in x||'draw' in x||'source' in x||'stock' in x),false)
    assert(tr.every(x=>x.visible||x.target===null&&x.angleDeg===null))
  }
  assert(!r.observations.some(n=>n.code==='pointerSpread'))
  const {series,...plain}=r
  assert.deepEqual(await selftest({file}),plain)
})

test('驾驶自测 · 五机同一套试飞，校准与程序分开，不要求使用指向或襟翼',async()=>{
  for(const jet of jetIds){
    const file=fileFor('return {manual:true,right:0,up:0}',jet)
    const r=await selftest({file})
    assert(r.valid)
    assert.equal(r.kit.jet,jet)
    assert(!r.series)
    assert(r.observations.some(n=>n.code==='noFlaps'))
    assert(!r.observations.some(n=>n.code==='pointerSpread'))
    assert(r.flights.every(f=>f.modes.manual===f.decisions&&f.flaps.peak===0))
    assert(r.poses.every(p=>p.probes.every(b=>b.mode==='manual')))
    const {hold145,pulse145,hold245}=r.reference
    assert.equal(hold145[0].flapPosition,.2174)
    assert.equal(hold145.at(-1).flapPosition,1)
    assert.equal(pulse145.at(-1).flapPosition,0)
    assert(hold245.every(x=>x.flaps&&x.flapPosition===0))
    assert(hold145.at(-1).throttle>pulse145.at(-1).throttle)
    assert.equal(pulse145[1].flaps,false)
  }
})

test('驾驶自测 · 能发现指向随滚转变化与反复单步襟翼，刻意这样操纵也不判负',async()=>{
  const file=fileFor('return {pointer:{right:.3*Math.cos(view.self.bank),up:.1},flaps:!view.self.flaps}')
  const r=await selftest({file})
  assert.equal(r.valid,true)
  assert(r.observations.some(n=>n.code==='pointerSpread'))
  assert(r.observations.some(n=>n.code==='shortFlaps'))
  assert.equal(r.flights.find(x=>x.id==='rearL').flaps.longest,1)
  assert(r.flights.every(f=>f.flaps.peak<=.2174))
  assert(!('winner' in r||'points' in r||'solution' in r))
})

test('驾驶自测 · 使用正式受限环境，重新加载，武器输入先校验再屏蔽，错误定位到决策时刻',async()=>{
  const invalid=await selftest({file:'bad'})
  assert.equal(invalid.valid,false)
  assert.equal(invalid.step,'file')
  for(const [code,body] of [
    ['action','return {pointer:{right:1,up:0},manual:true}'],
    ['action','return {pointer:{right:1,up:0},bodyAxes:true}'],
    ['action','return {fire:1}'],
    ['action','return {pointer:{up:1}}'],
    ['action','return {flaps:0}'],
    ['action','return {unexpected:1}'],
    ['program','throw Error("test")']
  ]){
    const r=await selftest({file:fileFor(body)})
    assert.equal(r.valid,false);assert.equal(r.step,'flight')
    assert.equal(r.code,code);assert.equal(r.tick,0)
  }
  const late=await selftest({file:fileFor('if(view.time>=.2)throw Error("late");return {}')})
  assert.equal(late.valid,false);assert.equal(late.scene,'crossL');assert.equal(late.tick,12)
  const check='if(typeof process!=="undefined"||typeof require!=="undefined"||typeof Date!=="undefined"||typeof view.terrainAhead!=="number"||"terrainAhead" in view.self||"draw" in view)throw Error("host");'
  const a=await selftest({file:fileFor(check+'return {thrust:.2,fire:true,flare:true,missile:true,select:"swift",pod:true,reload:true}'),trace:true})
  const b=await selftest({file:fileFor('return {thrust:.2}'),trace:true})
  assert(a.valid&&b.valid)
  assert.deepEqual(a.series,b.series)
  assert.deepEqual(a.flights,b.flights)
})

test('操控手册 · 地平角在倾斜时不旋转，手动轴方向与辅助输入区分，吊舱和持续请求的省略效果不同',()=>{
  for(const bank of [0,-Math.PI/2,Math.PI/2,Math.PI]){
    const s=start({map:'coast',seed:5,blue:{pack:'PPMMMMMM'}})
    const a=s.p[0],b=s.p[1]
    Object.assign(a,{x:0,y:2000,z:0,bank,pitch:0,yaw:0})
    Object.assign(b,{x:200,y:2100,z:-1000})
    const v=observe(s,0)
    assert(v.visible);assert(v.target.right>0&&v.target.up>0)
    assert.equal(v.target.right,Math.atan2(200,1000))
    assert.equal(v.target.up,Math.atan2(100,Math.hypot(200,1000)))
  }
  const s=start({map:'coast',seed:5,blue:{pack:'PPMMMMMM'}})
  advance(s,[{manual:true,right:1,thrust:1,flaps:true,pod:false},{}])
  const v=observe(s,0)
  assert(v.self.bank<0);assert(v.self.rollVelocity>0)
  assert(v.self.flaps);assert.equal(v.loadout.podLinked,false)
  advance(s,[{},{}])
  const w=observe(s,0)
  assert(!w.self.flaps);assert.equal(w.loadout.podLinked,false)
  assert(w.self.throttle<v.self.throttle&&w.self.throttle>0)
  advance(s,[{pod:true},{}])
  advance(s,[{},{}])
  assert.equal(observe(s,0).loadout.podLinked,true)
})
