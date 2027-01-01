import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {AlertCadence,cockpitIndicators} from '../../src/cockpitAlerts.ts'
import {Sound} from '../../src/sound.ts'
import {raidIndicators} from '../../src/raid/cockpit.ts'
import {missiles} from '../../src/e8/weapons.ts'

const engine=await loadEngine(await buildEngine())
const team=()=>['falcon','volt','raven'].map(jet=>({jet,gun:'classic',pack:'MMMMSSLB',missile:'standard'}))
const battle=(boss=false)=>engine.createRaid({
  seed:139342,team:team(),limit:14400,...boss?{rules:'R12',boss:'elite'}:{rules:'R13',boss:'spar',rivals:team()}
})
const lock=(s,actor,target)=>{
  const a=s.p[actor]
  s.target[actor]=target
  a.lock=missiles[a.missile].lock
}
const missile=(s,actor,target,range)=>({
  owner:actor,target,kind:'chaser',card:'standard',born:0,pace:12,
  x:s.p[target].x+range,y:s.p[target].y,z:s.p[target].z,dx:-1,dy:0,dz:0
})

test('R13.1 · 两队各机位只接收瞄准自己的锁定和仍在追击自己的来弹',()=>{
  for(const id of [0,1,2,3,4,5]){
    const s=battle(),hostiles=s.sides.map((_,i)=>i).filter(i=>s.sides[i]!==s.sides[id])
    const mate=s.sides.findIndex((side,i)=>i!==id&&side===s.sides[id])
    const [lead,wing,extra]=hostiles
    s.target[id]=lead
    lock(s,lead,mate);lock(s,mate,id)
    s.projectiles=[missile(s,lead,mate,50),{...missile(s,extra,id,80),passed:true}]
    assert.equal(raidIndicators(s,id).incoming,false);assert.equal(raidIndicators(s,id).locked,false)
    lock(s,wing,id)
    const before=structuredClone(s)
    assert.equal(raidIndicators(s,id).locked,true)
    assert.deepEqual(s,before)
    s.projectiles.push(missile(s,extra,id,1700),missile(s,wing,id,80))
    const lamps=raidIndicators(s,id)
    assert.ok(lamps.incoming&&lamps.near&&!lamps.locked)
    assert.equal(lamps.alert.threat.count,2)
    s.projectiles.at(-1).passed=true
    s.p[wing].nearest=10
    assert.equal(raidIndicators(s,id).near,false)
  }
})

test('R13.1 · 余烬分散发射按实际目标报来袭，拉起优先，告警不依赖当前镜头',()=>{
  const s=battle(true),id=2,own=s.p[id]
  lock(s,0,1)
  const cadence=new AlertCadence()
  s.projectiles=[{...missile(s,0,id,480),special:'salvo',ignite:60}]
  assert.equal(raidIndicators(s,1).incoming,false)
  assert.equal(raidIndicators(s,1).locked,true)
  const v=raidIndicators(s,id)
  assert.equal(v.alert.threat.piece.born,60)
  assert.equal(cadence.next(v,0).cue,'incoming')
  own.vy=-105;own.y=70
  const low=raidIndicators(s,id)
  assert.ok(low['pull-up']&&low.incoming)
  assert.equal(cadence.next(low,.15,'incoming').cue,'pull-up')
  assert.equal(cadence.next(v,.3,'pull-up'),undefined)
})

test('R13.1 · 机况告警沿用旧单机判定，危险接近也覆盖非目标和友机',()=>{
  const s=battle(),a=s.p[1]
  Object.assign(a,{engine:1,normalG:8.3,alpha:.4,y:72,vy:-8})
  const old=cockpitIndicators({p:[a,s.p[0]],free:false,projectiles:[],winner:null,tick:0},0)
  const v=raidIndicators(s,1)
  for(const key of ['engine','angle','over-g','altitude','pull-up','traffic'])assert.equal(v[key],old[key])
  assert.ok(v.engine&&v.angle&&v['over-g']&&v.altitude)
  Object.assign(a,{x:0,y:1900,z:0,vx:0,vy:0,vz:-186})
  Object.assign(s.p[2],{x:0,y:1900,z:-150,vx:0,vy:0,vz:170})
  assert.equal(raidIndicators(s,1).traffic,true)
  s.p[2].vz=-190
  assert.equal(raidIndicators(s,1).traffic,false)
})

test('R13.1 · 复用本机原声，换语种停止上一段，保留仅提示音，解除静音可重发',async()=>{
  const ctx={currentTime:0},lines=[],notes=[],param={
    setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}
  }
  const node={connect(dest){return dest},disconnect(){}}
  const source=list=>({...node,start(){list.push(this)},stop(time){this.stopped=time}})
  ctx.createGain=()=>({...node,gain:param})
  ctx.createOscillator=()=>({...source(notes),frequency:param})
  ctx.createBufferSource=()=>source(lines)
  ctx.decodeAudioData=async bytes=>new TextDecoder().decode(bytes)
  const bytes=s=>new TextEncoder().encode(s).buffer
  const sound=new Sound(),s=battle()
  s.p[1].engine=1
  sound.setLocalVoice({zh:{engine:bytes('原声甲')},en:{engine:bytes('原声乙')}})
  const player=sound.attachCockpit(ctx,{})
  const trigger=async()=>{
    player.flight(raidIndicators(s,1))
    await new Promise(done=>setImmediate(done))
    ctx.currentTime+=.2
  }
  await trigger();await trigger()
  assert.deepEqual(lines.map(x=>x.buffer),['原声甲'])
  sound.setVoice('en');await trigger()
  assert.ok(lines[0].stopped<ctx.currentTime)
  assert.deepEqual(lines.map(x=>x.buffer),['原声甲','原声乙'])
  sound.setVoice('off')
  const count=notes.length
  await trigger()
  assert.equal(lines.length,2);assert.ok(notes.length>count)
  player.stop()
  sound.setVoice('en');sound.setLocalVoice({en:{engine:bytes('替换后')}})
  await trigger()
  assert.equal(lines[2].buffer,'替换后')
  player.stop()
  assert.ok(Number.isFinite(lines[2].stopped))
})
