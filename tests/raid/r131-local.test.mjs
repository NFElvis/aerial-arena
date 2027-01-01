import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'

const {createRaid,stepRaid,Recorder,Projection}=await loadEngine(await buildEngine())
const wire=value=>JSON.parse(JSON.stringify(value))

// A recording stores commands after the boss has applied its maneuver.
// These three pilot-only values remember the original steering request.
// Compare every other field in the same representation used by a file.
function snapshot(s){
  const frame=wire(s)
  const tactics=frame.p[0].tactics
  if(tactics){
    delete tactics.rudderOrder
    delete tactics.turnSide
    delete tactics.turnSince
  }
  return frame
}

async function record(args,seat){
  const {config}=await settings(args.split(' '))
  const s=createRaid(config)
  const rec=new Recorder(s.config,s)
  return finish(rec,s,seat)
}

function finish(rec,s,seat){
  while(!s.winner){
    const overrides=[]
    if(seat!==undefined){
      overrides[seat]={manual:true,right:s.tick%120<60?.25:-.25,up:.08,thrust:.8,
        flare:s.tick%300===12,fire:s.tick%60<10,targetId:s.config.rivals.length>1&&s.tick%240<120?4:0}
    }
    stepRaid(s,overrides)
    rec.append(s)
    if(s.tick===90)assert.equal(rec.playback(rec.finish(s)),undefined)
  }
  return {rec,tape:rec.finish(s)}
}

// Capture the emit callback immediately. Normal replay reuses a single
// mutable state while the fast path may supply a different one per frame.
function restore(film,dest){
  const frames=[]
  film.seek(dest,s=>frames.push(wire([s.tick,s.events,s.contacts,s.projectiles,
    s.p.map(a=>[a.x,a.y,a.z,a.vx,a.vy,a.vz,a.yaw,a.pitch,a.bank,a.life,a.speed,a.load,a.flash])])))
  assert.equal(frames.length,Math.min(dest,200))
  return frames
}

function compare({rec,tape}){
  const text=JSON.stringify(tape)
  const fast=rec.playback(tape)
  const full=new Projection(JSON.parse(text))
  assert.ok(fast)
  assert.equal(fast.index(0),true)
  assert.equal(full.index(1),false)
  assert.equal(full.index(),true)
  assert.deepEqual(fast.events,full.events)
  assert.deepEqual(snapshot(fast.state),snapshot(full.state))
  const end=tape.ticks
  // Exercise sparse keys, both sides of the rolling buffer boundary,
  // the earliest auto-cut and the final state. Seek backwards as well.
  for(const tick of [end-242,0,179,180,end-480,end-479,end-1,end]){
    assert.deepEqual(snapshot(fast.seek(tick)),snapshot(full.seek(tick)),`seek ${tick}`)
    assert.equal(fast.next(),full.next())
    assert.deepEqual(snapshot(fast.state),snapshot(full.state),`next ${tick}`)
  }
  for(const dest of [end,end-242,end-280,91]){
    assert.deepEqual(restore(fast,dest),restore(full,dest),`effects ${dest}`)
    assert.deepEqual(snapshot(fast.state),snapshot(full.state))
  }
  // Changing the current camera's working state must never rewrite a key.
  for(const tick of [180,end-242]){
    const expected=snapshot(full.seek(tick))
    const frame=fast.seek(tick)
    frame.p[0].life=-99
    frame.actions[0].right=99
    frame.events.length=0
    assert.deepEqual(snapshot(fast.seek(tick)),expected)
    assert.deepEqual(snapshot(rec.playback(tape).seek(tick)),expected)
  }
  const other=rec.playback(tape)
  assert.ok(other.events.length)
  other.events[0].tick=-1
  other.events.length=0
  assert.deepEqual(fast.events,full.events)
  assert.deepEqual(rec.playback(tape).events,full.events)
  assert.equal(JSON.stringify(tape),text)
  return fast
}

test('R13.1 市区自动对战与红方零号位接管，回放保留接管前事件和尾段特效',async()=>{
  const original=await record('--rules R13 --map city --team 1 --red 1 --seed 1301 --seconds 16')
  const film=compare(original)
  const prefix=781
  assert.ok(film.events.some(e=>e.type==='launch'&&e.tick<=prefix))
  assert.ok(film.events.some(e=>e.type==='flare'&&e.tick>prefix))
  const branch=new Projection(wire(original.tape))
  const rec=new Recorder(branch.state.config,branch.state,prefix)
  while(branch.state.tick<prefix){
    assert.ok(branch.next())
    rec.append(branch.state)
  }
  const taken=finish(rec,branch.state,0)
  const replay=compare(taken)
  assert.notEqual(taken.tape.signature,original.tape.signature)
  assert.equal(original.rec.playback(taken.tape),undefined)
  assert.equal(taken.rec.playback(original.tape),undefined)
  assert.deepEqual(replay.events.filter(e=>e.tick<=prefix),film.events.filter(e=>e.tick<=prefix))
  assert.equal(replay.seek(prefix+1).actions[0].manual,true)
})

test('R13.1 云岬手动编队，半局、外部 JSON 与已释放的录像一律不能借用缓存',async()=>{
  const match=await record('--rules R13 --map coast --team 2 --red 2 --seed 1302 --seconds 10',1)
  const {rec,tape}=match
  const film=compare(match)
  assert.equal(film.seek(1).target[1],3)
  assert.equal(film.seek(121).target[1],0)
  const imported=wire(tape)
  assert.equal(rec.playback(imported),undefined)
  assert.equal(rec.playback(structuredClone(tape)),undefined)
  imported.signature='invalid'
  assert.throws(()=>new Projection(imported).index(),/模拟结果与原局不符/)
  imported.inputs[0][2].unknownControl=true
  assert.throws(()=>new Projection(imported),/录像规范/)
  rec.release()
  assert.equal(rec.playback(tape),undefined)
  assert.equal(film.seek(tape.ticks).tick,tape.ticks)
  const uncached=new Recorder(tape.config)
  assert.equal(uncached.playback(tape),undefined)
})

test('R13.1 极限余烬沿用 R12 录像格式，机动和武器事件与完整复算一致',async()=>{
  const match=await record('--rules R12 --team 2 --boss elite --seed 1303 --seconds 12')
  assert.equal(match.tape.format,'AA-R12')
  const film=compare(match)
  assert.ok(film.events.some(e=>e.type==='maneuver'))
  assert.ok(film.events.some(e=>e.type==='launch'))
})

test('R13.1 短局不补虚构画面，尾段预热只还原已有帧',async()=>{
  const {rec,tape}=await record('--rules R13 --map canyon --team 1 --red 1 --seed 1304 --seconds 1')
  const local=rec.playback(tape)
  const full=new Projection(wire(tape))
  assert.ok(full.index())
  assert.equal(local.seek(-242).tick,0)
  assert.deepEqual(restore(local,tape.ticks),restore(full,tape.ticks))
  assert.equal(local.next(),false)
})

test('R13.1 回放当前帧修改无线电数据不会污染原片、索引或另一份回放',async()=>{
  const {config}=await settings('--rules R13 --map coast --team 2 --red 1 --seed 1305 --seconds 4'.split(' '))
  const s=createRaid(config)
  const rec=new Recorder(s.config,s)
  while(!s.winner){
    stepRaid(s,[undefined,{radio:{intent:'evade',data:[.23]}}])
    rec.append(s)
  }
  const tape=rec.finish(s)
  const original=wire(tape)
  for(const film of [rec.playback(tape),new Projection(tape)]){
    assert.ok(film.index())
    for(const start of [0,180]){
      film.seek(start)
      assert.ok(film.next())
      film.state.actions[1].radio.data[0]=-.777
      assert.deepEqual(tape,original)
      film.seek(start)
      assert.ok(film.next())
      assert.equal(film.state.actions[1].radio.data[0],.23)
    }
  }
  assert.ok(new Projection(wire(tape)).index())
})
