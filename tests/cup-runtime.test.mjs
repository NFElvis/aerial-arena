import test from 'node:test'
import assert from 'node:assert/strict'
import {cupUmpires,umpire} from '../src/runtime.ts'

test('网页连续赛程只复用已完成的裁判线程，取消、重试和单场裁判都独立退出',async t=>{
  const started=[]
  const previous=new Map(['window','WORKER_CODE','Worker'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]))
  t.after(()=>{for(const [k,descriptor]of previous){
    if(descriptor)Object.defineProperty(globalThis,k,descriptor)
    else delete globalThis[k]
  }})
  globalThis.window=globalThis
  globalThis.WORKER_CODE='/* mock */'
  globalThis.Worker=class{
    constructor(){started.push(this)}
    postMessage(msg){this.msg=msg}
    terminate(){this.stopped=true}
    reply(data){this.onmessage({data})}
  }
  const judge={runtime:'web'},pool=cupUmpires(judge)
  const {signal}=new AbortController()
  const calls=[],go=(draw,s=signal)=>pool.play([], {draw},s,tick=>calls.push([draw,tick]))
  const a=go(1),b=go(2)
  assert.equal(started.length,2)
  const [first,second]=started
  assert.equal(first.msg.contest.film,true)
  first.reply({tick:0});first.reply({record:'a'})
  assert.equal(await a,'a')
  const c=go(3)
  assert.equal(started.length,2)
  assert.equal(first.msg.contest.leg.draw,3)
  first.reply({tick:300});first.reply({error:'failed'})
  await assert.rejects(c,/failed/)
  assert.ok(first.stopped)
  assert.deepEqual(calls,[[1,0],[3,300]])
  const controller=new AbortController()
  const d=go(3,controller.signal)
  controller.abort()
  await assert.rejects(d,{name:'AbortError'})
  assert.ok(started[2].stopped)
  second.reply({record:'b'})
  assert.equal(await b,'b')
  assert.ok(!second.stopped)
  pool.close()
  assert.ok(second.stopped)
  const e=umpire([],{draw:4},judge,signal,()=>{})
  assert.equal(started[3].msg.contest.film,false)
  started[3].reply({record:'e'})
  assert.equal(await e,'e')
  assert.ok(started.every(w=>w.stopped))
})
