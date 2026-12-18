import test from 'node:test'
import assert from 'node:assert/strict'
import {compile,PilotTimeout} from '../src/brain.ts'
import {compileAce} from '../src/aceRuntime.ts'
import {create,sense,step,BRAIN} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'

const setup=matchSetup(new URLSearchParams({map:'pillars'}))
const view=sense(create(false,10,setup),0)
const budget={loadLimit:8,tickLimit:10,watchdogMs:1000}
const loop='function pilot(){while(true){}}'
const count='function pilot(){let x=0;for(let i=0;i<23500;i++)x+=i;return {up:x%2}}'
const event=expected=>e=>{
  assert.ok(e instanceof PilotTimeout)
  assert.deepEqual(e.event,expected)
  return true
}

test('普通模式仍在超过 80 / 14 ms 时中断，公开接口和报错保持原样',async t=>{
  const p=await compile(loop)
  try{
    assert.deepEqual(Object.keys(p),['tick','dispose'])
    const plain=e=>e.constructor===Error&&e.message==='interrupted'
    // 依次给出起点、刚好到期、超过期限。
    let times=[0,80]
    const clock=t.mock.method(performance,'now',()=>times.shift()??Infinity)
    await assert.rejects(compile('while(true){}'),plain)
    assert.equal(clock.mock.callCount(),3)
    clock.mock.resetCalls()
    times=[0,14]
    assert.throws(()=>p.tick(view),plain)
    assert.equal(clock.mock.callCount(),3)
  }finally{p.dispose()}
})

test('内置王牌 · 主机短暂繁忙仍保留普通观测，失控循环会按实际计算量中断',async t=>{
  const active=await compileAce('function pilot(v){let x=0;for(let i=0;i<23500;i++)x+=i;return {up:v.self.style}}')
  const stuck=await compileAce(loop)
  try{
    // Simulate a 36 ms scheduling pause at the first interpreter poll.
    let now=0
    t.mock.method(performance,'now',()=>{const n=now;now=36;return n})
    assert.equal(active.tick(view).up,view.self.style)
    assert.ok(active.usage().tick>0)
    assert.throws(()=>stuck.tick(view),e=>e instanceof PilotTimeout&&
      e.event.type==='pilot_limit'&&e.event.scope==='tick')
  }finally{active.dispose();stuck.dispose()}
})

test('同一开局逐次计数相同，决策单独计量，启动不占整局额度',async()=>{
  async function trace(){
    const p=await compile(count,{competition:budget})
    const s=create(false,10,setup),rows=[p.usage()]
    try{
      let action,total=0
      assert.deepEqual(rows[0],{load:1,tick:0,total:0})
      while(s.tick<30*BRAIN){
        if(s.tick%BRAIN===0){
          action=p.tick(sense(s,0))
          const row=p.usage()
          assert.ok(row.tick>0&&row.tick<budget.tickLimit)
          total+=row.tick
          assert.deepEqual(row,{load:1,tick:row.tick,total})
          rows.push(row)
        }
        step(s,[action,{}])
      }
      assert.ok(total>budget.tickLimit)
      return rows
    }finally{p.dispose()}
  }
  assert.deepEqual(await trace(),await trace())
})

test('启动、单次到第 N 次回调即停，脚本抛错不能冒充超限',async()=>{
  await assert.rejects(compile('while(true){}',{competition:budget}),
    event({type:'load_limit',phase:'load',unit:'interrupts',limit:8,interrupts:8,totalInterrupts:0}))
  for(const src of [loop,'function pilot(){throw {toJSON(){while(true){}}}}']){
    const p=await compile(src,{competition:budget})
    try{
      assert.throws(()=>p.tick(view),event({type:'pilot_limit',phase:'tick',scope:'tick',
        unit:'interrupts',limit:10,interrupts:10,totalInterrupts:10}))
    }finally{p.dispose()}
  }
  await assert.rejects(compile('throw Error("host_abort")',{competition:budget}),
    e=>e.message==='host_abort'&&!(e instanceof PilotTimeout))
})

test('整局用量按席累计，达到上限后重试不能清零，同时达到两项时记整局',async()=>{
  for(const tickLimit of [10,3]){
    const p=await compile('let n=0;function pilot(){if(n++)while(true){};for(let i=0;i<12000;i++);return {}}',
      {competition:{...budget,tickLimit,matchLimit:5}})
    try{
      p.tick(view)
      assert.equal(p.usage().total,2)
      for(let i=0;i<2;i++){
        assert.throws(()=>p.tick(view),event({type:'pilot_limit',phase:'tick',scope:'match',
          unit:'interrupts',limit:5,interrupts:3,totalInterrupts:5}))
        assert.deepEqual(p.usage(),{load:1,tick:3,total:5})
      }
    }finally{p.dispose()}
  }
})

test('墙钟与回调同时到限优先记宿主，零回调返回时也检查墙钟',async t=>{
  const competition={...budget,loadLimit:2,tickLimit:1}
  const p=await compile(loop,{competition})
  const fast=await compile('function pilot(){return {}}',{competition})
  try{
    let now=0
    t.mock.method(performance,'now',()=>now+=competition.watchdogMs)
    const host=(phase,interrupts)=>event({type:'host_abort',unit:'ms',phase,limit:1000,
      interrupts,totalInterrupts:phase==='tick'?interrupts:0})
    await assert.rejects(compile('while(true){}',{competition}),host('load',1))
    assert.throws(()=>p.tick(view),host('tick',1))
    assert.throws(()=>fast.tick(view),host('tick',0))
  }finally{p.dispose();fast.dispose()}
})

test('比赛模式拒绝缺失、非正数和不安全的预算',async()=>{
  for(const key of [...Object.keys(budget),'matchLimit']){
    for(const n of [0,-1,.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,null])
      await assert.rejects(compile(loop,{competition:{...budget,[key]:n}}),/比赛预算/)
  }
  await assert.rejects(compile(loop,{competition:{}}),/比赛预算/)
})
