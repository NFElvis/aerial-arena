import test from 'node:test'
import assert from 'node:assert/strict'
import {ParkedCache} from '../src/parkedCache.ts'

// Use actual transferable payload decoding. Only WebGL, the browser task
// queue and the expensive modelling work are replaced in these tests.
function harness({touch=false,worker=true,delay=0}={}){
  const jobs=[],released=[],timers=new Map(),draws=[]
  let serial=0
  globalThis.PARKED_WORKER='/* local test worker */'
  globalThis.matchMedia=()=>({matches:touch})
  globalThis.OffscreenCanvas=class {}
  globalThis.window={
    setTimeout(fn){timers.set(++serial,fn);return serial},
    clearTimeout(id){timers.delete(id)}
  }
  globalThis.Worker=worker?class {
    postMessage(request){jobs.push({request,worker:this})}
    terminate(){this.stopped=true}
  }:undefined
  const model=(jet,team,parts)=>{
    let remaining=parts?delay:0
    const name=jet+'-'+team
    return {name,background:!!parts,prepare:()=>remaining--<=0,release:()=>released.push(name)}
  }
  const cache=new ParkedCache(model,()=>draws.push(true))
  function respond(fail=false){
    const active=jobs.shift()
    assert.ok(active)
    const pixels={width:1,height:1,bytes:new Uint8Array(4)}
    const data={...active.request,images:{map:pixels,surface:pixels},bounds:{},panels:[],flaps:[],decals:{attrs:[],index:null}}
    active.worker.onmessage?.({data:fail?null:data})
    return active
  }
  return {cache,jobs,released,timers,draws,respond}
}

test('换机只展示最后一次选择，首个模型和不同阵营的涂装独立缓存',()=>{
  const {cache,jobs,draws,respond}=harness()
  const first=cache.get('falcon',0)
  assert.equal(first.background,false)
  assert.equal(jobs.length,1)
  assert.equal(cache.get('volt',0),undefined)
  assert.equal(cache.get('falcon',1),undefined)
  respond()
  assert.equal(draws.length,0)
  assert.deepEqual(jobs[0].request,{jet:'falcon',team:1})
  respond()
  const red=cache.get('falcon',1)
  assert.equal(red.background,true)
  assert.equal(red.name,'falcon-1')
  assert.equal(draws.length,1)
  assert.equal(cache.get('falcon',0),first)
  assert.equal(cache.get('falcon',1),red)
  while(jobs.length)respond()
  assert.equal(cache.get('falcon',0),first)
})

test('低内存模式只保留两架，新机贴图分帧上传时旧机必须仍然可用',()=>{
  const {cache,jobs,released,respond}=harness({touch:true,delay:2})
  const original=cache.get('falcon',0)
  const first=respond()
  assert.equal(first.worker.stopped,true)
  assert.equal(jobs.length,0)
  assert.equal(cache.get('raven',0),undefined)
  respond()
  assert.deepEqual(released,[first.request.jet+'-0'])
  assert.equal(cache.get('raven',0),undefined)
  assert.equal(cache.get('falcon',0),original)
  assert.equal(cache.get('raven',0),undefined)
  assert.equal(cache.get('raven',0).name,'raven-0')
  assert.equal(cache.get('orca',0),undefined)
  respond()
  assert.deepEqual(released,[first.request.jet+'-0','falcon-0'])
})

test('进入飞行释放闲置模型，忽略延迟返回的旧任务，回到整备保留当前飞机',()=>{
  const {cache,jobs,released,respond,timers,draws}=harness()
  const first=cache.get('falcon',0)
  const warm=respond()
  const old=jobs[0].worker
  assert.equal(timers.size,1)
  cache.suspend()
  assert.equal(old.stopped,true)
  assert.equal(timers.size,0)
  assert.deepEqual(released,[warm.request.jet+'-0'])
  assert.equal(cache.get('orca',1),undefined)
  assert.equal(jobs.length,1)
  cache.resume()
  assert.notEqual(jobs.at(-1).worker,old)
  assert.equal(draws.length,1)
  respond(true)
  assert.equal(draws.length,1)
  assert.equal(cache.get('falcon',0),first)
  respond()
  assert.ok(cache.get(warm.request.jet,0).background)
})

test('无法使用后台建模、返回错误或超时时，仍能同步完成选择',()=>{
  for(const reason of ['unsupported','error','timeout']){
    const {cache,jobs,timers,respond}=harness({worker:reason!=='unsupported'})
    cache.get('falcon',0)
    if(reason!=='unsupported'){
      assert.equal(cache.get('raven',1),undefined)
      const active=jobs[0].worker
      if(reason==='error')respond(true)
      else timers.values().next().value()
      assert.equal(active.stopped,true)
      assert.equal(timers.size,0)
    }
    const plane=cache.get('raven',1)
    assert.equal(plane.name,'raven-1')
    assert.equal(plane.background,false)
    assert.equal(cache.get('raven',1),plane)
  }
})
