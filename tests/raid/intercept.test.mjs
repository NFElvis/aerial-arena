import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'

const {createRaid,stepRaid,Recorder,Projection,senseRaid}=await loadEngine(await buildEngine())
const setup=async(count,seed=7102)=>(await settings(['--team',String(count),'--seed',String(seed),'--rules','R5'])).config
function arrange(config,front=true){
  const s=createRaid(config)
  for(const [i,p] of s.p.entries()){
    const inbound=front&&i>0
    Object.assign(p,{x:i===2?468:0,y:1810,z:i?-1590:0,speed:178,vx:0,vy:0,vz:inbound?178:-178,
      yaw:inbound?Math.PI:0,pitch:.034,bank:0})
  }
  s.phase.index=2
  s.p[0].stage=3
  return s
}

test('R5 · 贯星优先正面交会，咬尾时不隔着驾驶员盲区直接开炮',async()=>{
  const cfg=await setup(1)
  for(const inbound of [true,false]){
    const s=arrange(cfg,inbound),a=s.p[0]
    const events=[]
    for(let i=0;i<98;i++){
      stepRaid(s,[{},{}])
      events.push(...s.events)
    }
    const shots=events.filter(e=>e.type==='launch'&&e.weapon==='lance')
    assert.equal(shots.length,inbound?1:0)
    if(inbound){
      assert.ok(a.vent>0)
      assert.ok(events.some(e=>e.type==='hit'&&e.weapon==='lance'))
    }
  }
})

test('R5 · 断层仍只用五发，预警分别送达，固定的五枚同时起爆',async()=>{
  const s=arrange(await setup(2)),a=s.p[0]
  a.powerUnit.lance=0
  a.powerUnit.salvo=0
  for(let n=0;n<8;n++)stepRaid(s,[{},{},{}])
  for(const i of [1,2])assert.equal(senseRaid(s,i).warning?.kind,'fence')
  for(let n=0;n<68;n++)stepRaid(s,[{},{},{}])
  const rounds=s.projectiles.filter(q=>q.special==='fence')
  assert.equal(rounds.length,5)
  assert.equal(new Set(rounds.map(q=>q.pop)).size,1)
  assert.equal(senseRaid(s,1).bursts.length,3)
  assert.equal(senseRaid(s,2).bursts.length,2)
  assert.ok(rounds.filter(q=>q.target===2).every(q=>q.burst[0]>300))
})

test('R5 · 脱离与回转依靠飞行动作完成，翼面、炮线和对白在录像重演时一致',async()=>{
  const config=await setup(1),s=createRaid(config),a=s.p[0]
  const tape=new Recorder(config),legs=[],events=[]
  let fastest=0,fold=1,fire=0
  while(!s.winner){
    const {x,y,z}=a
    stepRaid(s)
    tape.append(s)
    assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z)<8)
    events.push(...s.events)
    const r=a.run
    if(r&&legs.at(-1)!==r.leg)legs.push(r.leg)
    if(r?.leg==='extend'){
      fastest=Math.max(a.speed,fastest)
      fold=Math.min(a.sweep,fold)
    }
    if(s.events.some(e=>e.type==='launch'&&e.weapon==='lance'))fire=s.tick
  }
  assert.ok(fastest>210&&fold<.35)
  assert.ok(legs.includes('reverse')&&legs.includes('attack'))
  assert.ok(fire>0)
  const record=tape.finish(s)
  assert.equal(record.format,'AA-R5')
  const replay=new Projection(JSON.parse(JSON.stringify(record)))
  assert.equal(replay.index(),true)
  assert.deepEqual(replay.events,events)
  assert.equal(replay.seek(fire).p[0].arsenal?.kind,'lance')
  assert.equal(replay.seek(s.tick).radio.cue,s.radio.cue)
})
