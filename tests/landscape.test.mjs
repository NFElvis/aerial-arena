import test from 'node:test'
import assert from 'node:assert/strict'
import {LandscapeMode} from '../src/landscape.ts'

function device({coarse=true,agent='',mobile=false,fullscreen=false,denyFull=false,denyLock=false,native=true}={}){
  const calls=[],changes=[],orientation=new EventTarget(),root={}
  if(native)orientation.lock=async direction=>{
    calls.push(direction)
    if(denyLock)throw Error('lock unavailable')
  }
  const document={
    fullscreenEnabled:true,fullscreenElement:fullscreen?root:null,documentElement:root,
    async exitFullscreen(){calls.push('exit');this.fullscreenElement=null},
  }
  root.requestFullscreen=async()=>{
    calls.push('full')
    if(denyFull)throw Error('denied')
    document.fullscreenElement=root
  }
  const win=Object.assign(new EventTarget(),{
    innerWidth:390,innerHeight:844,matchMedia:()=>({matches:coarse}),
    navigator:{userAgent:agent,userAgentData:{mobile}},screen:{orientation},document
  })
  const mode=new LandscapeMode(win)
  const resizes=[]
  mode.watch(blocked=>changes.push(blocked),()=>resizes.push([win.innerWidth,win.innerHeight]))
  const resize=(w,h,event='resize')=>{
    win.innerWidth=w;win.innerHeight=h
    ;(event==='change'?orientation:win).dispatchEvent(new Event(event))
  }
  return {mode,resize,calls,changes,document,resizes}
}

test('portrait blocks touch screens with or without native locking, including page restore',async()=>{
  const {mode,changes,resize,calls,resizes}=device({native:false})
  assert.ok(mode.blocked)
  assert.equal(await mode.request(),false)
  resize(400,800)
  resize(610,610)
  resize(844,390,'change')
  resize(844,390)
  resize(390,844,'pageshow')
  resize(840,380)
  assert.deepEqual(changes,[false,true,false])
  assert.deepEqual(resizes,[[844,390],[840,380]])
  assert.deepEqual(calls,[])
})
test('desktop windows remain usable at any aspect ratio, phones with a mouse still require landscape',async()=>{
  const {mode,changes,calls,resize,resizes}=device({coarse:false})
  assert.equal(mode.blocked,false)
  resize(1200,700)
  resize(320,912)
  mode.enter()
  assert.equal(await mode.request(),false)
  assert.deepEqual(changes,[])
  assert.deepEqual(resizes,[[1200,700],[320,912]])
  assert.deepEqual(calls,[])
  assert.ok(device({coarse:false,mobile:true}).mode.blocked)
  assert.ok(device({coarse:false,agent:'Mozilla/5.0 (iPhone)'}).mode.blocked)
})
test('native success waits for real geometry, coalesces requests and allows both landscape directions',async()=>{
  const {mode,changes,calls,resize}=device()
  mode.enter()
  assert.deepEqual(calls,[])
  const pending=mode.request()
  assert.equal(mode.request(),pending)
  assert.equal(await pending,true)
  assert.equal(mode.blocked,true)
  resize(844,390)
  resize(844,390,'change')
  mode.enter()
  assert.deepEqual(changes,[false])
  assert.deepEqual(calls,['full','landscape'])
})
test('a rejected automatic lock rolls back only its own fullscreen and never retries on every tap',async()=>{
  const {mode,resize,calls,document}=device({denyLock:true})
  resize(844,390)
  mode.enter()
  assert.equal(await mode.request(),false)
  mode.enter()
  assert.deepEqual(calls,['full','landscape','exit'])
  assert.equal(document.fullscreenElement,null)
  resize(390,844)
  assert.equal(mode.blocked,true)
  const existing=device({fullscreen:true,denyLock:true})
  assert.equal(await existing.mode.request(),false)
  assert.deepEqual(existing.calls,['landscape'])
  const explicit=device({denyLock:true})
  assert.equal(await explicit.mode.request(true),false)
  assert.deepEqual(explicit.calls,['full','landscape'])
})
test('a refused fullscreen can still allow a native lock or manual rotation',async()=>{
  for(const denyLock of [false,true]){
    const {mode,calls,resize}=device({denyFull:true,denyLock})
    assert.equal(await mode.request(),!denyLock)
    assert.deepEqual(calls,['full','landscape'])
    assert.equal(mode.blocked,true)
    resize(740,360)
    assert.equal(mode.blocked,false)
  }
})
