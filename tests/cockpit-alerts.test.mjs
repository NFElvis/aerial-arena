import test from 'node:test'
import assert from 'node:assert/strict'
import {create,recoveryMargin} from '../src/core.ts'
import {arenaIds,missiles} from '../src/catalog.ts'
import {ground,obstructionAhead,crossing} from '../src/terrain.ts'
import {cockpitIndicators,AlertCadence} from '../src/cockpitAlerts.ts'
import {CockpitAudio} from '../src/cockpitAudio.ts'

const dark={'pull-up':false,'over-g':false,locked:false,incoming:false,near:false,
  altitude:false,angle:false,engine:false,traffic:false}
const floor={...dark,'pull-up':true},strain={...dark,'over-g':true}
const locked={...dark,locked:true},incoming={...dark,incoming:true}

test('抽出的高度、障碍、过载及来袭显示与原 HUD 一致，读取不写入对局或回放',()=>{
  for(const map of arenaIds)for(const physics of ['realistic','classic']){
    const s=create(false,1237,{map,physics})
    for(let i=0;i<20;i++){
      const id=i%2,a=s.p[id],b=s.p[1-id]
      Object.assign(a,{x:i*20,y:10+i*21,z:-1500,vy:-5*i,normalG:i/2,sustained:i/25})
      b.flight=i%3;b.diverted=i%5===1
      const before=structuredClone(s)
      const result=cockpitIndicators(s,id)
      const clearance=a.y-ground(a.x,a.z,a.map)
      assert.equal(result.clearance,clearance)
      assert.deepEqual(result.hazard,obstructionAhead(a))
      assert.equal(result.steep,a.realistic&&a.vy< -45&&clearance<recoveryMargin(a)-a.vy*.78)
      assert.equal(result.low,clearance<22+Math.max(0,-a.vy)*.96)
      assert.equal(result.stressed,a.sustained>.45||Math.abs(a.normalG)>7)
      assert.equal(result.incoming,b.flight>0&&!b.diverted&&!s.free)
      assert.deepEqual(s,before)
    }
  }
})

test('贴水平飞、正常桥下穿越和卸载恢复不误报；下降、正面障碍和高负荷会告警',()=>{
  const s=create(true,1237,{physics:'realistic',map:'coast'}),a=s.p[0]
  const signals=()=>cockpitIndicators(s,0)
  Object.assign(a,{x:0,y:16,z:0,vx:0,vy:0,vz:-170,lowAssist:true})
  assert.equal(signals().low,true)
  assert.equal(signals()['pull-up'],false)
  a.vy=-10;assert.equal(signals()['pull-up'],true)
  Object.assign(a,{y:170,z:0,vy:-100,lowAssist:false})
  assert.equal(signals().steep,true)
  assert.equal(signals()['pull-up'],true)
  Object.assign(a,{y:65,z:crossing.z+130,vy:0})
  assert.equal(signals()['pull-up'],false)
  a.y=crossing.deck;assert.equal(signals()['pull-up'],true)
  Object.assign(a,{normalG:8,sustained:0})
  assert.equal(signals()['over-g'],true)
  Object.assign(a,{normalG:1,load:.03,sustained:.7})
  assert.equal(signals().stressed,true)
  assert.equal(signals()['over-g'],false)
})

test('锁定和来袭取自对方的仪表状态；我方锁定、自由飞行和已解除的来袭不误报',()=>{
  const s=create(false,688,{physics:'realistic'}),[a,b]=s.p
  const signals=()=>cockpitIndicators(s,0)
  a.lock=missiles[a.missile].lock
  assert.equal(signals().locked,false)
  b.lock=missiles[b.missile].lock-1
  assert.equal(signals().locked,false)
  b.lock++
  assert.equal(signals().locked,true)
  Object.assign(b,{flight:1,diverted:false,nearest:320})
  assert.equal(signals().incoming,true)
  assert.equal(signals().near,true)
  b.diverted=true;assert.equal(signals().incoming,false)
  b.diverted=false;s.free=true
  assert.equal(signals().incoming,false)
  assert.equal(signals().locked,false)
})

test('先拉起、再来袭；更急告警可抢占，持续危险按音频时间重复且不补播',()=>{
  const c=new AlertCadence()
  const all={...floor,incoming:true,locked:true,'over-g':true}
  assert.equal(c.next(all,0,'incoming').cue,'pull-up')
  assert.equal(c.next(incoming,.2,'pull-up'),undefined)
  assert.equal(c.next(all,1.25),undefined)
  assert.equal(c.next(all,1.5).cue,'pull-up')
  assert.equal(c.next(all,1.51),undefined)
  assert.equal(c.next(all,6.7).cue,'pull-up')
  assert.equal(c.next(all,6.71),undefined)
  assert.deepEqual(c.next(incoming,7.75,'locked'),{cue:'incoming',pulse:false})
  assert.equal(c.next(incoming,8.6,'incoming'),undefined)
  assert.deepEqual(c.next({...incoming,near:true},8.94),{cue:'incoming',pulse:true})
  assert.equal(c.next({...incoming,near:true},9.12),undefined)
  assert.equal(c.next({...incoming,near:true},9.4).pulse,true)
  assert.equal(c.next(incoming,10.4).pulse,false)
  assert.equal(c.next(dark,200),undefined)
})

test('一次持续锁定只报一次，短暂闪断不重报；过载滤掉单帧尖峰和恢复期',()=>{
  const c=new AlertCadence()
  assert.equal(c.next(locked,0).cue,'locked')
  for(const t of [.5,1,3,20])assert.equal(c.next(locked,t),undefined)
  c.next(dark,20.1)
  assert.equal(c.next(locked,20.4),undefined)
  c.next(dark,20.8)
  assert.equal(c.next(locked,22.2).cue,'locked')
  assert.equal(c.next(strain,23.3),undefined)
  c.next(dark,23.39)
  assert.equal(c.next(strain,24),undefined)
  assert.equal(c.next(strain,24.22).cue,'over-g')
  assert.equal(c.next(strain,25.33),undefined)
  assert.equal(c.next(strain,28.65).cue,'over-g')
  assert.equal(c.next(dark,38),undefined)
})

// Keep the clock and decode completion independent. This exercises delayed
// browser callbacks with no speaker, network or audio codec dependency.
function transport(t){
  const old=Object.getOwnPropertyDescriptor(globalThis,'COCKPIT_VOICE')
  const data=lang=>Object.fromEntries(Object.keys(dark).map(cue=>[cue,'data:audio/mpeg;base64,'+btoa(lang+cue)]))
  const voices=['zh','en','ru','yuuka-zh','yuuka-en','yuuka-ja']
  Object.defineProperty(globalThis,'COCKPIT_VOICE',{configurable:true,value:Object.fromEntries(voices.map(id=>[id,data(id)]))})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'COCKPIT_VOICE',old);else delete globalThis.COCKPIT_VOICE})
  const notes=[],lines=[],jobs=[],states=[]
  const param={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}
  const node={connect(dest){return dest},disconnect(){this.done=true}}
  const source=list=>({...node,start(at){this.at=at;list.push(this)},stop(at){this.stopAt=at}})
  const ctx={
    currentTime:0,
    createGain:()=>({...node,gain:param}),
    createBufferSource:()=>source(lines),
    createOscillator:()=>({...source(notes),frequency:param}),
    decodeAudioData:bytes=>new Promise((resolve,reject)=>{
      const name=new TextDecoder().decode(bytes)
      jobs.push({name,deliver:()=>resolve({name}),fail:reject})
    })
  }
  return {player:new CockpitAudio(ctx,{},state=>states.push(state)),ctx,notes,lines,jobs,states}
}
const flush=()=>new Promise(resolve=>setImmediate(resolve))

test('同语言切换语音包后播放各自录音，迟到的旧包和取消的日语不能串音',async t=>{
  const {player,lines,jobs,ctx}=transport(t)
  player.preview('engine','zh')
  player.stop()
  player.preview('engine','yuuka-zh')
  jobs[1].deliver();await flush()
  jobs[0].deliver();await flush()
  assert.deepEqual(lines.map(x=>x.buffer.name),['yuuka-zhengine'])
  ctx.currentTime=.32
  player.preview('engine','yuuka-ja')
  player.stop()
  jobs[2].deliver();await flush()
  assert.ok(lines[0].stopAt<.36)
  assert.equal(lines.length,1)
  player.flight(floor,'yuuka-en')
  jobs[3].deliver();await flush()
  assert.equal(lines[1].buffer.name,'yuuka-enpull-up')
  player.stop()
  player.preview('engine','zh');await flush()
  assert.equal(lines[2].buffer.name,'zhengine')
  assert.equal(jobs.length,4)
})

test('提示音期间条件解除，应取消已排定但还没开口的语音',async t=>{
  const {player,ctx,lines,jobs}=transport(t)
  player.flight(locked,'zh')
  jobs[0].deliver();await flush()
  assert.equal(lines.length,1)
  ctx.currentTime=.08
  player.flight(dark,'zh')
  assert.ok(lines[0].stopAt<lines[0].at)
  assert.equal(player.playing,false)
})

test('试听只有一遍：换语言、切样例、停止后迟到的解码均不能串音；复用缓存',async t=>{
  const {player,ctx,lines,notes,jobs,states}=transport(t)
  player.preview('pull-up','zh')
  player.preview('locked','en')
  assert.deepEqual(jobs.map(job=>job.name),['zhpull-up','enlocked'])
  jobs[0].deliver();await flush();assert.equal(lines.length,0)
  jobs[1].deliver();await flush();assert.equal(lines.length,1)
  assert.equal(lines[0].buffer.name,'enlocked')
  assert.ok(lines[0].at>=.18)
  ctx.currentTime=.31;player.stop()
  assert.ok(lines[0].stopAt<.34)
  assert.equal(states.at(-1),'idle')
  player.preview('pull-up','zh');await flush()
  assert.equal(jobs.length,2);assert.equal(lines.length,2)
  for(const n of notes)n.onended()
  lines[0].onended();assert.equal(player.playing,true)
  lines[1].onended();assert.equal(player.playing,false)
  player.preview('over-g','en')
  player.stop();jobs[2].deliver();await flush()
  assert.equal(lines.length,2);assert.equal(player.playing,false)
})

test('语音关闭或解码失败时仍有电子音；切入旁观时中止解码待播和正在播出的提示',async t=>{
  const {player,ctx,lines,notes,jobs,states}=transport(t)
  player.preview('incoming','off')
  assert.equal(notes.length,3);assert.equal(jobs.length,0)
  for(const n of notes)n.onended()
  assert.equal(states.at(-1),'idle')
  player.preview('locked','zh')
  jobs[0].fail(new Error('unsupported'));await flush()
  for(const n of notes.slice(3))n.onended()
  assert.equal(states.at(-1),'fallback')
  assert.equal(lines.length,0)
  player.flight(incoming,'zh')
  player.flight(undefined,'zh')
  jobs[1].deliver();await flush();assert.equal(lines.length,0)
  player.flight(incoming,'zh');await flush()
  assert.equal(lines.length,1)
  ctx.currentTime=.33
  player.flight(floor,'zh')
  assert.ok(lines[0].stopAt<.36)
  jobs[2].deliver();await flush()
  assert.ok(lines[1].at>lines[0].stopAt)
  ctx.currentTime=.66
  player.flight(undefined,'zh')
  assert.ok(lines[1].stopAt<.7)
  assert.equal(player.playing,false)
})

test('仅预热选中语言，不自动播放；首次解码赶不上告警时不会补播已经解除的提示',async t=>{
  const {player,lines,notes,jobs}=transport(t)
  player.prepare('off')
  assert.equal(jobs.length,0)
  player.prepare('en');player.prepare('en')
  assert.equal(jobs.length,8)
  assert.ok(jobs.every(job=>job.name.startsWith('en')))
  assert.equal(player.playing,false);assert.equal(notes.length,0)
  player.flight(floor,'en')
  player.flight(dark,'en')
  for(const job of jobs)job.deliver()
  await flush()
  assert.equal(lines.length,0)
  assert.equal(player.playing,false)
  player.flight(locked,'en');await flush()
  assert.equal(lines[0].buffer.name,'enlocked')
  assert.equal(jobs.length,8)
})

test('新增语音区分贴地平飞、危险接近、持续大迎角和动力失效，每次失效只报一次',()=>{
  const s=create(false,0,{physics:'realistic',map:'coast'}),[a,b]=s.p
  const c=new AlertCadence(),read=()=>cockpitIndicators(s,0)
  Object.assign(a,{x:0,y:70,z:0,vx:0,vy:0,vz:-190,engine:.92})
  Object.assign(b,{x:0,y:70,z:-210,vx:0,vy:0,vz:-210})
  assert.equal(c.next(read(),0),undefined)
  a.vy=-8
  assert.equal(c.next(read(),.05),undefined)
  assert.equal(c.next(read(),.25).cue,'altitude')
  b.vz=180
  assert.equal(c.next(read(),.26,'altitude').cue,'traffic')
  s.free=true;a.vy=0;a.alpha=.27
  assert.equal(c.next(read(),.3),undefined)
  assert.equal(c.next(read(),.48).cue,'angle')
  a.engine=1
  assert.equal(c.next(read(),.5,'angle').cue,'engine')
  a.alpha=0
  assert.equal(c.next(read(),50),undefined)
  a.engine=0;c.next(read(),51);a.engine=1
  assert.equal(c.next(read(),52).cue,'engine')
})

test('俄语可单独解码，紧急拉起抢占长句，切换语言不串音',async t=>{
  const {ctx,player,jobs,lines}=transport(t)
  player.preview('angle','ru')
  jobs[0].deliver();await flush()
  assert.equal(lines[0].buffer.name,'ruangle')
  ctx.currentTime=.4
  player.flight(floor,'ru')
  jobs[1].deliver();await flush()
  assert.equal(lines[1].buffer.name,'rupull-up')
  assert.ok(lines[0].stopAt<lines[1].at)
})
