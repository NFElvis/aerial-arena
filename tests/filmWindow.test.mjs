import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FilmWindow} from '../src/filmWindow.ts'
function model(service,refresh){
 const line=new FilmWindow()
 const live=new Map(),polls=[],deleted=[],timeline=[]
 let next=0,tail=0,now=0,miss=false,lost=false,failure=false
 const period=1000/refresh
 const gl={
  SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,WAIT_FAILED:3,CONDITION_SATISFIED:4,ALREADY_SIGNALED:5,
  isContextLost:()=>lost,
  flush(){},
  fenceSync(key,flags){
   assert(!lost);assert.equal(key,1);assert.equal(flags,0)
   const id=++next
   if(miss)return null
   live.set(id,tail=Math.max(now,tail)+service)
   assert(live.size<=2);return id
  },
  clientWaitSync(id,flags,n){
   assert(!lost);assert.equal(flags,0);assert.equal(n,0);assert(live.has(id))
   polls.push(id);return failure?3:live.get(id)>now?2:id%2?4:5
  },
  deleteSync(id){assert(!lost);assert(live.delete(id));deleted.push(id)}
 }
 let generation=0
 return {
  gl,line,timeline,live,deleted,polls,
  lose(){live.clear();lost=true},
  restore(){generation++;lost=false;tail=now},
  fault(which){miss=which==='null';failure=which==='failed'},
  update(advance=true,delay=period){
   now+=delay
   const t=advance?line.advance(gl,generation,now,delay/1000):line.canPaint(gl,generation,now)?0:undefined
   if(t===undefined)return
   line.submitted(now);timeline.push([now,t]);return t
  }
 }
}
test('normal 60/144 Hz films keep every update and original per-frame delta',()=>{
 for(const hz of [60,144]){
  const m=model(5,hz)
  for(let i=0;i<hz*8;i++)assert.equal(m.update(),(1000/hz)/1000)
  assert.equal(m.timeline.length,hz*8)
  assert.equal(m.live.size,2)
 }
})
test('oversubscription preserves elapsed time and caps outstanding batches',()=>{
 const m=model(50,60)
 for(let i=0;i<360;i++)m.update()
 assert(m.timeline.length<129&&m.timeline.length>115)
 assert(Math.abs(m.timeline.reduce((s,[_,t])=>s+t,0)-6)<.061)
 assert.equal(m.live.size,2)
 assert(m.polls.length<=360)
})
test('only newest manual pose is admitted after a drag; paused time never enters playback',()=>{
 const m=model(100,60)
 m.update();m.update()
 assert.equal(m.update(),undefined)
 m.line.resetClock()
 for(let j=0;j<3;j++)assert.equal(m.update(false,15),undefined)
 assert.equal(m.update(false,40),0)
 m.line.resetClock()
 assert.equal(m.update(true,125),.125)
 assert.equal(m.live.size,2)
})
test('a skip and immediate reopen retain valid queue work without old elapsed time',()=>{
 const m=model(250,60)
 m.update();m.update()
 for(let i=0;i<3;i++)assert.equal(m.update(),undefined)
 m.line.resetClock()
 assert.equal(m.update(),undefined)
 assert.equal(m.live.size,2)
 m.line.resetClock()
 assert.equal(m.update(true,250),.25)
 assert.equal(m.live.size,2)
})
test('restoring the same native context never reuses a pre-loss sync or carries a hidden-tab jump',()=>{
 const m=model(150,60)
 m.update();m.update();m.update()
 const n=m.polls.length
 m.lose();assert.equal(m.update(true,2000),undefined);assert.equal(m.polls.length,n)
 m.restore();m.line.resetClock()
 assert.equal(m.update(true,20),.02);assert.equal(m.polls.length,n)
 assert.equal(m.live.size,1);assert.equal(m.deleted.length,0)
})
test('null and failed fences degrade to a bounded cadence instead of hanging or flooding',()=>{
 for(const cause of ['null','failed']){
  const m=model(50,60);m.fault(cause)
  for(let i=0;i<60;i++)m.update()
  assert(m.timeline.length>=8&&m.timeline.length<=12)
  assert.equal(m.live.size,0)
 }
})
test('a stuck driver cannot freeze the interaction forever or exceed inherited .75 second clamp',()=>{
 const m=model(50000,60)
 m.update();m.update()
 for(let j=0;j<50;j++)assert.equal(m.update(),undefined)
 assert.equal(m.update(true,13000),.75)
 assert.equal(m.live.size,0)
})
test('a lost surface can never strand an automatic ending before results',()=>{
 const m=model(250,60)
 m.update();m.update();assert.equal(m.update(),undefined)
 m.lose()
 const polled=m.polls.length
 for(let i=0;i<10;i++){
  assert.equal(m.line.advance(m.gl,0,170+i*200,.2,true),.2)
  assert(!m.line.canPaint(m.gl,0,170+i*200))
 }
 assert.equal(m.polls.length,polled)
 assert.equal(m.line.advance(m.gl,0,2200,.17,false),undefined)
 m.restore()
 assert.equal(m.line.advance(m.gl,1,2400,.014,true),.014)
 assert.equal(m.polls.length,polled)
})
