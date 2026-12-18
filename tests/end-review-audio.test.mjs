import test from 'node:test'
import assert from 'node:assert/strict'
import {Sound} from '../src/sound.ts'

const visit=(sound,{checked=true,hidden=false,modal='',paused=false,plan={timed:false}}={})=>
  sound.presentEnding(checked&&!hidden,paused,modal,plan)

function fixture(t,state='running'){
  const callbacks=new Map(),log=[]
  let next=0
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{assert.equal(ms,1700);callbacks.set(++next,fn);return next})
  t.mock.method(globalThis,'clearTimeout',id=>callbacks.delete(id))
  globalThis.window={setTimeout,clearTimeout,AudioContext:class{
    constructor(){assert.fail('no review action may create an AudioContext')}
  }}
  t.after(()=>{delete globalThis.window})
  const gain={value:1,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}}
  const sound=new Sound()
  const ctx={state,currentTime:0,
    resume(){log.push('resume');this.state='running';return Promise.resolve()},
    suspend(){log.push('suspend');this.state='suspended';return Promise.resolve()}}
  // Test deterministic WebAudio boundaries without any clock, decoder, or audio device.
  const attach=()=>{sound.ctx=ctx;sound.output={groups:{events:{gain}}}}
  const elapse=()=>{for(const [id,fn] of [...callbacks]){callbacks.delete(id);fn()}}
  return {sound,ctx,log,attach,elapse,callbacks}
}

test('visible unpaused end review wakes and holds an existing context with no BGM, never creates one',t=>{
  const {sound,ctx,log,attach,elapse,callbacks}=fixture(t,'suspended')
  visit(sound);elapse()
  assert.equal(sound.ctx,undefined)
  assert.deepEqual(log,[])
  attach();visit(sound);elapse()
  assert.equal(ctx.state,'running')
  assert.deepEqual(log,['resume'])
  assert.equal(callbacks.size,0)
})

test('pause/seek, hidden tab, global mute and result return restore the previous idle behavior',t=>{
  const {sound,ctx,log,attach,elapse,callbacks}=fixture(t)
  attach()
  for(const change of [{paused:true},{hidden:true},{checked:false},{modal:'finish',plan:null}]){
    visit(sound)
    assert.equal(callbacks.size,0)
    visit(sound,change)
    assert.equal(callbacks.size,1)
    elapse()
    assert.equal(ctx.state,'suspended')
  }
  assert.deepEqual(log,['suspend','resume','suspend','resume','suspend','resume','suspend'])
})

test('absent or timed endings and unrelated panels do not keep the effect graph awake',t=>{
  const {sound,ctx,log,attach,elapse}=fixture(t)
  attach()
  for(const change of [{plan:null},{plan:{timed:true}},{modal:'referee'}]){
    ctx.state='running'
    visit(sound,change);elapse()
    assert.equal(ctx.state,'suspended')
  }
  assert.deepEqual(log,['suspend','suspend','suspend'])
})

test('events slider at zero permits sleeping; a subsequent increase restores the live review only',t=>{
  const {sound,ctx,log,attach,elapse}=fixture(t)
  attach();visit(sound)
  sound.setMix('events',0);elapse()
  assert.equal(ctx.state,'suspended')
  assert.deepEqual(log,['suspend'])
  sound.setMix('events',60);elapse()
  assert.equal(ctx.state,'running')
  assert.deepEqual(log,['suspend','resume'])
  sound.mute();elapse()
  sound.setMix('events',80)
  assert.equal(ctx.state,'suspended')
  assert.deepEqual(log,['suspend','resume','suspend'])
})

test('review starting during an in-flight idle suspend recovers; a hidden review does not',async t=>{
  const {sound,ctx,log,attach,elapse}=fixture(t)
  let done
  ctx.suspend=()=>new Promise(resolve=>{done=()=>{ctx.state='suspended';resolve()}})
  attach()
  for(const hidden of [false,true]){
    visit(sound,{paused:true});elapse()
    visit(sound)
    if(hidden)visit(sound,{hidden:true})
    done();await Promise.resolve()
    assert.equal(ctx.state,hidden?'suspended':'running')
  }
  assert.deepEqual(log,['resume'])
})


function delayResume(ctx){
  const complete=[]
  ctx.resume=()=>new Promise(resolve=>{complete.push(()=>{ctx.state='running';resolve()})})
  return complete
}

test('a delayed review resume after pause or tab hide restores idle sleep even after its first timer elapsed',async t=>{
  const {sound,ctx,attach,elapse,callbacks}=fixture(t,'suspended')
  const complete=delayResume(ctx)
  attach()
  for(const change of [{paused:true},{hidden:true}]){
    visit(sound);assert.equal(complete.length,1)
    visit(sound,change);elapse()
    assert.equal(ctx.state,'suspended')
    assert.equal(callbacks.size,0)
    complete.shift()();await Promise.resolve()
    assert.equal(callbacks.size,1)
    elapse()
    assert.equal(ctx.state,'suspended')
  }
})

test('an older review resume does not start an idle timer during regular flight or on a replaced context',async t=>{
  const {sound,ctx,attach,elapse,callbacks}=fixture(t,'suspended')
  const complete=delayResume(ctx)
  attach()
  visit(sound)
  // Model the state set by an ordinary flight frame, without stepping the simulator.
  sound.replayEffects=false;sound.lastTick=42
  complete.shift()();await Promise.resolve()
  assert.equal(callbacks.size,0)
  ctx.state='suspended';sound.lastTick=-1;visit(sound)
  visit(sound,{paused:true});elapse()
  sound.ctx={...ctx}
  complete.shift()();await Promise.resolve()
  assert.equal(callbacks.size,0)
})

test('a delayed review resume after returning to results still honors the running music hold',async t=>{
  const {sound,ctx,attach,elapse,callbacks,log}=fixture(t,'suspended')
  const complete=delayResume(ctx)
  attach();visit(sound)
  Object.defineProperty(sound.library,'playing',{value:true})
  visit(sound,{modal:'finish',plan:null});elapse()
  assert.equal(callbacks.size,0)
  complete.shift()();await Promise.resolve()
  assert.equal(callbacks.size,1)
  elapse()
  assert.equal(ctx.state,'running')
  assert.equal(callbacks.size,1)
  assert.deepEqual(log,[])
})
