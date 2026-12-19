import test from 'node:test'
import assert from 'node:assert/strict'
import {HZ,CEILING,bot,create,sense} from '../src/core.ts'
import {trimStart} from '../src/aero.ts'
import {recordSight} from '../src/sight.ts'
import {matchSetup} from '../src/catalog.ts'
import {play,sources} from '../tools/probes/matches.mjs'
import {schedule,summary} from '../tools/altitude-review.mjs'

function encounter(){
  const s=create(false,42,matchSetup())
  s.tick=90*HZ
  const [a,b]=s.p
  Object.assign(a,{x:0,z:0,y:4100,yaw:0,speed:160})
  Object.assign(b,{x:0,z:-950,y:4340,yaw:0,speed:160})
  trimStart(a)
  trimStart(b)
  s.sight=null
  recordSight(s)
  return s
}

test('高空水平追击保留精瞄，快要冲出上界时按爬升速度预先改平',()=>{
  const s=encounter()
  const [a]=s.p
  const q=sense(s,0)
  assert.ok(q.visible)
  const before=structuredClone(q)
  const action=bot(q,'hunter')
  assert.deepEqual(q,before)
  assert.ok(action.cursorY>.1&&action.up>0)
  assert.ok(q.self.y<CEILING)
  Object.assign(a,{pitch:.65,vy:100,vz:-Math.sqrt(a.speed**2-100**2)})
  const brake=bot(sense(s,0),'hunter')
  assert.ok(brake.up<0)
  assert.equal(brake.cursorY,undefined)
  assert.equal(a.returnDive,false)
})

test('高空跟转先保留刚赢得的角度，持续僵持后向下拉开再进场',()=>{
  const s=encounter()
  const [a,b]=s.p
  Object.assign(a,{recentTurn:2,turnArc:3.4,hitAge:80})
  Object.assign(b,{y:a.y,z:950,life:80,hitAge:21})
  recordSight(s)
  const turn=bot(sense(s,0),'hunter')
  assert.equal(turn.leg,undefined)
  assert.ok(turn.boost&&turn.thrust>.8)
  a.boost=4
  assert.equal(bot(sense(s,0),'hunter').boost,false)
  b.hitAge=42
  const space=bot(sense(s,0),'hunter')
  assert.equal(space.leg,'space')
  assert.equal(space.legSide,-1)
  assert.ok(space.up<0&&space.legEnd>s.tick/HZ)
})

test('高空评测按地图开局换边，镜像不重复计数，留出组与原开局分离',()=>{
  const normal=schedule('hunter','ceiling')
  const held=schedule('hunter','ceiling',true)
  const starts=new Set(normal.map(j=>j.seed))
  assert.equal(normal.length,120)
  assert.equal(held.length,120)
  assert.ok(held.every(j=>!starts.has(j.seed)))
  const repeat=new Set(held.map(j=>j.seed))
  const check=schedule('hunter','ceiling',false,true)
  assert.equal(check.length,120)
  assert.ok(check.every(j=>!starts.has(j.seed)&&!repeat.has(j.seed)))
  assert.throws(()=>schedule('hunter','ceiling',true,true))
  assert.equal(schedule('hunter','hunter').length,60)
  for(const [i,j] of normal.entries()){
    const swap=normal[i^1]
    assert.deepEqual([j.map,j.seed,j.red,j.blue],[swap.map,swap.seed,swap.blue,swap.red])
    assert.equal(j.seat,1-swap.seat)
  }
  const blank=summary([{seat:0,winner:2,first:null,life:[100,100],tick:150*HZ,last:0,peak:4300}])
  assert.deepEqual([blank.full,blank.timeout,blank.quiet,blank.firstSeconds],[1,1,1,null])
})

test('顶层两条弯线即将相交时，低位机提前卸坡度并往下错层',()=>{
  const s=encounter(),[a,b]=s.p
  Object.assign(a,{bank:1.3,y:4310})
  Object.assign(b,{x:-220,y:4320,z:-130,vx:105,vz:-94,speed:Math.hypot(105,94),yaw:-Math.atan2(105,94)})
  recordSight(s)
  const escape=bot(sense(s,0),'hunter')
  assert.equal(escape.leg,'pass')
  assert.equal(escape.right,0)
  assert.ok(escape.up<-.5)
  assert.ok(bot(sense(s,1),'hunter').up>-.5)
})

test('两机顶层迎头转入，较低的一方另走高度，保留真实接触判定',async()=>{
  const scripts=sources('none')
  const jobs=[...schedule('hunter','ceiling',true),...schedule('hunter','ceiling',false,true)]
  for(const [map,seed,seat] of [['city',2649,1],['canyon',67,0]]){
    const job=jobs.find(j=>j.map===map&&j.seed===seed&&j.seat===seat)
    const r=await play(job,scripts,{jet:'falcon',gun:'classic',pack:'MMMMSSLB'})
    assert.ok(!r.contact&&r.planes.every(p=>!p.crash))
  }
})

test('隼影在真实主循环中换边对平流层居民，不再整局无伤绕圈',async()=>{
  const scripts=sources('none')
  for(const job of schedule('hunter','ceiling').slice(0,2)){
    const r=await play(job,scripts,{jet:'falcon',gun:'classic',pack:'MMMMSSLB'})
    assert.ok(r.planes.some(p=>p.taken>0))
    assert.ok(r.tick<150*HZ,'追击应在常规时限内完成')
    assert.ok(!r.contact&&r.planes.every(p=>!p.crash))
  }
})
