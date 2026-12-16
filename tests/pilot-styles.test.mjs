import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {bot,EDGE,BRAIN,clone,create,HZ,sense,skyDist,step} from '../src/core.ts'
import {recordSight} from '../src/sight.ts'
import {difficulties} from '../src/exhibition.ts'
import {jetIds} from '../src/fleet.ts'
import {flyingStyles} from '../src/pilotProfile.ts'
import {sampleStyle} from '../tools/pilot-style-review.mjs'

// Pre-fix 0.30.2 decision frames. A seed alone would change the whole
// approach, allowing a regression to pass without flying through the issue.
const clips=JSON.parse(await readFile(new URL('./fixtures/flight-v302.json',import.meta.url)))
function play({state,skill},end){
  const s=clone(state)
  let c,distance=Infinity,speed=Infinity,flip=-100,lastSide=0,chatter=0
  while(s.winner===null&&s.tick<end){
    if(s.tick%BRAIN===0){
      c=[0,1].map(i=>bot(sense(s,i),skill))
      const right=c[0].right
      if(Math.abs(right)>.66){
        if(lastSide*right<0){
          if(s.tick-flip<=HZ*.5)chatter++
          flip=s.tick
        }
        lastSide=Math.sign(right)
      }
    }
    step(s,c)
    distance=Math.min(distance,skyDist(...s.p))
    speed=Math.min(speed,s.p[1].speed)
    assert.ok(!s.p.some(a=>a.crashed))
    assert.notEqual(s.collision?.tick,s.tick)
  }
  return {s,distance,speed,chatter}
}

test('相同输入条件下五机均有平缓跟转、贴弯和错层三种飞法',()=>{
  for(const jet of jetIds){
    const [easy,mid,hard]=difficulties.map(d=>sampleStyle(jet,d,'turn'))
    assert.ok(mid.turn>easy.turn+4,jet)
    assert.ok(hard.turn>easy.turn+4,jet)
    assert.equal(easy.flapSeconds,0)
    assert.ok(mid.flapSeconds>0&&hard.flapSeconds>0)
    const rise=difficulties.map(d=>sampleStyle(jet,d,'cross').climb)
    assert.ok(rise[2]>Math.max(rise[0],rise[1])+33,jet)
    assert.equal(new Set(difficulties.map(d=>flyingStyles[d].notes[jet])).size,3)
  }
})
test('从赤砂峡谷旧版相撞前的低速近距交叉继续，两个席位能分开',()=>{
  const {s,distance}=play(clips.crossing,3650)
  assert.equal(s.tick,3650)
  assert.ok(distance>18)
  assert.ok(skyDist(...s.p)>200)
})
test('火山图动力严重受损的飞萤有余速绕过旧版坠地点',()=>{
  const {s,speed}=play(clips.ridge,6520)
  assert.ok(speed>50)
  assert.ok(s.tick>6240)
  assert.equal(s.p[1].engine,1)
})
test('苍鲸跨过反打门槛时不连续左右满舵',()=>{
  const {s,chatter}=play(clips.oscillation,4590)
  assert.equal(s.tick,4590)
  assert.equal(chatter,0)
})
test('连续近距观察独立计时，丢失视野和回放接管不会携带旧指令',()=>{
  const s=create(false,3,{physics:'realistic',map:'coast'})
  const [a,b]=s.p
  Object.assign(a,{x:100,y:1400,z:0})
  Object.assign(b,{x:150,y:1400,z:450})
  s.sight=null
  for(let t=1;t<=600;t++){s.tick=t;recordSight(s)}
  assert.equal(sense(s,0).closeTime,10)
  const old=clone(s)
  b.z=9000;s.tick++;recordSight(s)
  assert.equal(sense(s,0).closeTime,0)
  b.z=450;s.tick++;recordSight(s)
  assert.ok(sense(s,0).closeTime<.1)
  assert.equal(sense(old,0).closeTime,10)
  Object.assign(a,{leg:'reverse',legEnd:13,legSide:1,lastTurn:-1,swapUntil:12})
  const view=sense(s,1)
  for(const key of ['leg','legSide','legEnd','lastTurn','swapUntil'])assert.equal(key in view.other,false)
  step(s,[{manual:true},{}])
  assert.equal(a.leg,undefined)
  assert.equal(a.swapUntil,undefined)
})
test('中途重算保留驾驶记忆，两个并行对局不会共享状态',()=>{
  const {state,skill}=clips.parallel
  const uninterrupted=play(clips.parallel,2814)
  const half=play(clips.parallel,2580)
  const copy=structuredClone(half.s)
  play(clips.crossing,3318)
  const fork=play({state:half.s,skill},2814)
  assert.deepEqual(half.s,copy)
  assert.deepEqual(fork.s,uninterrupted.s)
  assert.equal(state.tick,2400)
})

test('丢失视野后飞出原来的弯，见到对手或接近边界时立即退出搜索',()=>{
  const s=create(false,0,{physics:'realistic',map:'coast'})
  const [a,b]=s.p
  s.sight=null
  Object.assign(a,{x:-2200,y:1450,z:900,yaw:0,recentTurn:2.1})
  Object.assign(b,{x:7000,y:1450,z:0})
  const start=bot(sense(s,0),'hunter')
  assert.equal(start.leg,'search')
  assert.equal(start.right,0)
  Object.assign(a,{leg:start.leg,legEnd:start.legEnd,recentTurn:1.1})
  s.tick=30
  assert.equal(bot(sense(s,0),'hunter').right,0)
  const copy=clone(s)
  copy.p[0].x=900-EDGE
  assert.equal(bot(sense(copy,0),'hunter').leg,undefined)
  assert.ok(bot(sense(copy,0),'hunter').right>.5)
  b.x=-900
  assert.ok(sense(s,0).visible)
  assert.notEqual(bot(sense(s,0),'hunter').leg,'search')
})
