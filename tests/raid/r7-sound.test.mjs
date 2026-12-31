import test from 'node:test'
import assert from 'node:assert/strict'
import {passBy,turbinePass,approachCadence} from '../../src/raid/passAudio.ts'
import {channel} from '../../src/raid/channel.ts'

const listener={x:0,y:0,z:0,vx:0,vy:0,vz:-170,yaw:0,life:100,shots:0,rockets:0,pitch:0}
const level={x:0,y:0,z:0,w:1},inverted={x:0,y:0,z:1,w:0}

test('R7 · 贯星擦过的方向随镜头翻转，弹道未到或已被地形挡住时不响',()=>{
  const q={x:18,y:0,z:65}
  const pass=passBy(listener,q,0,0,142,level)
  assert.ok(pass.pan>.9&&pass.gain>.7)
  assert.equal(passBy(listener,q,0,0,142,inverted).pan,-pass.pan)
  assert.ok(passBy(listener,{...q,x:100},0,0,142,level).gain<pass.gain)
  assert.equal(passBy(listener,{...q,z:-13},0,0,18,level),undefined)
  assert.equal(passBy(listener,{...q,x:180},0,0,142,level),undefined)
})

test('R7 · 飞掠音调跟随实际接近速度，警告间隔随来弹距离缩短',()=>{
  const approach={...listener,x:49,z:-280,vz:215}
  const incoming=turbinePass(listener,approach,level)
  const departing=turbinePass(listener,{...approach,z:280},level)
  const cross=turbinePass(listener,{...approach,z:0},level)
  assert.ok(incoming.rate>cross.rate&&cross.rate>departing.rate)
  assert.ok(incoming.level<cross.level&&cross.pan>.9)
  assert.equal(turbinePass(listener,{...approach,z:-1200},level).level,0)
  assert.deepEqual([1400,900,500,150].map(approachCadence),[31,21,14,9])
})

function encounter(rules='R7'){
  return {config:{rules},phase:{since:600,index:2},tick:1300,
    events:[],target:[1,0],projectiles:[],contacts:[],p:[{...listener,z:-900},listener]}
}
test('R7 · 我让你先开火在满挂载时可达，任一方开火后不再触发，R6 沿用旧台词',()=>{
  function opening(rules,changes){
    const s=encounter(rules)
    s.tick=312;s.phase={index:0,since:0}
    s.p=s.p.map((p,i)=>({...p,pack:i?'MMMMSSLB':'DDMMFFBB',rockets:i?7:4,...changes[i]}))
    channel(s)
    return s.radio.cue
  }
  assert.equal(opening('R7',{}),'ashFirst')
  assert.equal(opening('R7',{1:{pack:'PPFFBB--',rockets:0}}),'ashFirst')
  for(const i of [0,1]){
    assert.equal(opening('R7',{[i]:{rockets:i?6:3}}),undefined)
    assert.equal(opening('R7',{[i]:{shots:1}}),undefined)
  }
  assert.equal(opening('R6',{1:{rockets:6}}),'ashFirst')
})
test('R7 · 贯星远失不表扬，近失只说一次，散热反击确实击中才称赞',()=>{
  function fly(x){
    const s=encounter()
    s.projectiles.push({special:'lance',target:1,x,y:0,z:120,dx:0,dy:0,dz:1})
    channel(s)
    s.projectiles=[]
    s.tick+=38
    return s
  }
  const far=fly(148)
  channel(far)
  assert.equal(far.radio.cue,undefined)
  const near=fly(25)
  channel(near)
  assert.equal(near.radio.cue,'ashMiss')
  near.tick+=610
  channel(near)
  assert.equal(near.radio.since,1338)
  const hit=fly(26)
  hit.p[0].vent=35
  hit.contacts.push({owner:1,target:0,power:2,part:'engine'})
  channel(hit)
  assert.equal(hit.radio.cue,'ashHit')
})

test('R7 · 加速语音跟随加力且避让预警，R6 保留原有转段播报',()=>{
  for(const rules of ['R6','R7']){
    const s=encounter(rules)
    s.phase={index:1,since:s.tick-1}
    channel(s)
    if(rules==='R6'){assert.equal(s.radio.cue,'ashCut');continue}
    assert.equal(s.radio.cue,undefined)
    Object.assign(s.p[0],{boosting:true,speed:201,frostWindup:3})
    s.tick++
    channel(s)
    assert.equal(s.radio.cue,undefined)
    s.p[0].frostWindup=0
    s.tick++
    channel(s)
    assert.equal(s.radio.cue,'ashCut')
  }
})
