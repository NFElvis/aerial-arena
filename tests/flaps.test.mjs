import {test} from 'node:test'
import assert from 'node:assert/strict'
import {turnTrial} from '../tools/flap-review.mjs'
import {start} from '../tools/envelope/measure.mjs'
import {flapTravel,flapLabel} from '../src/flaps.ts'
import {loadVision} from '../src/loadVision.ts'
import {defaults,bindingFor,fromSaved,rebind,saveBindings} from '../src/bindings.ts'
import {clone,create,sense,step,HZ,bot,BRAIN} from '../src/core.ts'
import {interpolate} from '../src/interpolate.ts'
import {jetIds} from '../src/fleet.ts'
import {stallSpeed} from '../src/aero.ts'
import {compile} from '../src/brain.ts'
import {flyTour} from '../src/tour.ts'

test('F 收放，N 全屏，旧版本占用任一键时不重置整套键位',()=>{
  const k=defaults(),old={...k,layoutVersion:3,full:'KeyF',level:'KeyU'}
  delete old.flaps
  assert.equal(bindingFor(k,'KeyF',false),'flaps')
  assert.equal(bindingFor(k,'KeyF',true),undefined)
  assert.equal(bindingFor(k,'KeyN',true),'full')
  assert.deepEqual(fromSaved(JSON.stringify(old)),{...k,level:'KeyU'})
  for(const custom of [{...old,full:'KeyN',dive:'KeyF'},{...old,look:'KeyN'},{...old,full:'KeyO'}]){
    const next=fromSaved(JSON.stringify(custom))
    for(const id of Object.keys(custom))if(id!=='layoutVersion')assert.equal(next[id],custom[id])
    assert.equal(bindingFor(next,next.flaps,false),'flaps')
    assert.deepEqual(fromSaved(saveBindings(next)),next)
  }
  assert.equal(rebind(k,'flaps','KeyN').map.full,'KeyF')
})

test('模拟步进控制襟翼行程，回放插值、接管和受损状态不跳变',()=>{
  for(const jet of jetIds){
    const s=start(jet,1000,510),a=s.p[0],initial=stallSpeed(a)
    const fly=(s,flaps=true)=>step(s,[{lever:1,flaps},{}])
    assert.equal(flapLabel(a),'')
    for(let i=0;i<12;i++)fly(s)
    assert.ok(a.flaps&&a.flapPosition>.4&&a.flapPosition<.5)
    const prev=clone(s),fork=clone(s)
    fly(s);fly(fork)
    const mid=interpolate(prev,s,.5).p[0].flapPosition
    assert.ok(mid>prev.p[0].flapPosition&&mid<a.flapPosition)
    for(let i=0;i<17;i++){fly(s);fly(fork)}
    assert.deepEqual(s,fork)
    assert.equal(a.flapPosition,1)
    assert.equal(flapLabel(a),'襟翼 100%')
    assert.ok(stallSpeed(a)<initial)
    assert.ok(stallSpeed({...a,wing:.6})>stallSpeed(a))
    fly(s,false)
    assert.equal(flapLabel(a),'襟翼收回中')
    for(let i=0;i<20;i++)fly(s,false)
    assert.equal(a.flapPosition,0)
  }
})
test('高速只待放，收油减速后渐放，经典回放忽略新输入',()=>{
  const s=start('falcon',1200,860),a=s.p[0]
  step(s,[{flaps:true},{}])
  assert.equal(flapLabel(a),'襟翼待放')
  assert.equal(a.flapPosition,0)
  for(let i=0;i<10*HZ&&a.speed*3.6>670;i++)step(s,[{flaps:true,lever:-1},{}])
  assert.ok(a.flapPosition>0&&a.flapPosition<1)
  for(let v=100;v<300;v++)assert.ok(flapTravel(v)>=flapTravel(v+1))
  const old=create(true,0),other=clone(old)
  step(old,[{flaps:true},{}]);step(other,[{},{}])
  assert.deepEqual(old,other)
})
test('五机两侧按真实航迹换角度，短放消耗速度，长放损失更多，高速保护有效',()=>{
  for(const jet of jetIds)for(const dir of [-1,1]){
    const [off,pulse,hold]=[0,2,6].map(t=>turnTrial(jet,540,t,1000,dir))
    assert.ok(pulse.s2[0]>off.s2[0]+1,jet)
    assert.ok(pulse.s2[1]<off.s2[1]-18,jet)
    assert.ok(hold.s6[1]<pulse.s6[1]-25,jet)
  }
  assert.equal(turnTrial('falcon',990,2).deflection,0)
})
test('程序只能传绝对布尔指令，跨机型内置驾驶克制使用襟翼，回放中间可重算',async()=>{
  const program=await compile('function pilot(v){return {flaps:!v.self.flaps}}')
  const bad=await compile('function pilot(){return {flaps:1}}')
  const s=create(false,2,{map:'coast',physics:'realistic',blue:{jet:'falcon'},red:{jet:'volt'}})
  try{
    assert.deepEqual(program.tick(sense(s,0)),{flaps:true})
    assert.throws(()=>bad.tick(sense(s,0)),/flaps/)
  }finally{program.dispose();bad.dispose()}
  const play=x=>{
    const c=[0,1].map(i=>bot(sense(x,i),'hunter'))
    for(let j=0;j<BRAIN&&x.winner===null;j++)step(x,c)
  }
  while(s.winner===null&&s.tick<90*HZ&&!s.p.some(a=>a.flaps))play(s)
  assert.ok(s.p.some(a=>a.flapPosition>0))
  const fork=clone(s)
  for(let i=0;i<35&&s.winner===null;i++){play(s);play(fork)}
  assert.deepEqual(s,fork)
})

test('对照试飞展示实际两条航迹的角度与速度差，并保留可接管的帧',()=>{
  const {frames,comparison,chapters}=flyTour('flaps',{})
  assert.equal(comparison.length,14*HZ+1)
  assert.equal(frames.length,comparison.length)
  assert.deepEqual(chapters,[0,120,360,660])
  assert.match(comparison[120],/多转/)
  assert.match(comparison.at(-1),/少转/)
  const off=turnTrial('falcon',540,0),on=turnTrial('falcon',540,6)
  for(const n of [2,4,6]){
    const key='s'+n
    const delta=Math.round(on[key][1]-off[key][1])
    assert.ok(comparison[n*HZ].includes(delta+' km/h'))
    assert.ok(Math.abs(frames[n*HZ].p[0].speed*3.6-on[key][1])<.01)
  }
  const fork=clone(frames[120])
  step(fork,[{flaps:false},{}])
  assert.ok(fork.p[0].flapPosition<1&&frames[121].p[0].flapPosition===1)
})
test('只读最近一秒的有符号过载，短促尖峰、复位、卸载后没有残留',()=>{
  const frames=Array.from({length:2*HZ},(_,tick)=>({p:[{normalG:tick<HZ?9:1},{normalG:tick<HZ?-4:1}]}))
  const neutral={dark:0,red:0}
  assert.deepEqual(loadVision(frames,2,0),neutral)
  assert.deepEqual(loadVision(frames,HZ-1,0),{dark:1,red:0})
  assert.deepEqual(loadVision(frames,HZ-1,1),{dark:0,red:1})
  assert.ok(loadVision(frames,HZ+10,0).dark>0)
  assert.deepEqual(loadVision(frames,HZ*2-1,0),neutral)
  frames[HZ-1].p[0].respawned=true
  assert.deepEqual(loadVision(frames,HZ-1,0),neutral)
})
