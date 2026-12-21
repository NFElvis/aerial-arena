import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {arenaIds,matchSetup} from '../src/catalog.ts'
import {clone,create,orientation,position,sense,step} from '../src/core.ts'
import {spawnPiece} from '../src/projectiles.ts'
import {LIMIT,HZ,WINDOW,EXTRA,CLOSE,newCourt,judgeStep,clockView,courtCaption,verdictPoints,forfeit} from '../src/contestRules.ts'
import {closingTime} from '../src/duelHud.ts'
import {replayBetween} from '../src/interpolate.ts'
import {ground,obstacle} from '../src/terrain.ts'
import {opening} from '../src/contest.ts'

function round(blue=97,red=92,last=[0,0]){
  const s=create(false,0,matchSetup())
  s.tick=LIMIT-1
  s.p[0].life=blue;s.p[1].life=red
  s.court={...newCourt(),last}
  return s
}
const advance=s=>step(s,[{},{}])
function hit(s,seat,n=2){
  const target=s.p[1-seat]
  const {x,y,z}=new Vector3(0,0,5).applyQuaternion(orientation(target)).add(position(target))
  spawnPiece(s,seat,-1)
  Object.assign(s.projectiles.at(-1),{x,y,z,power:n})
}

test('到点时超过 10 点直接判胜，刚好 10 点才看 30 秒交战窗，普通比赛不受影响',()=>{
  const last=[LIMIT-1,LIMIT-1]
  const s=round(96,18,last),b=round(44,55,last),c=round(50,50-CLOSE,last),d=round(55,52,last)
  delete d.court
  for(const state of [s,b,c,d])advance(state)
  assert.equal(s.winner,0);assert.equal(b.winner,1)
  assert.equal(s.court.verdict,'lead');assert.deepEqual(verdictPoints(s),[2,0])
  assert.equal(c.winner,null);assert.equal(c.court.end,LIMIT+EXTRA)
  assert.equal(d.winner,0);assert.equal(d.reason,'时间结束')
  assert(!('round' in sense(d,0)))
})
test('近分停火各 1 分，双方全程无损各 0 分，第 120 秒不计，下一步任一方命中就加时',()=>{
  const start=LIMIT-WINDOW
  const a=round(92,85,[start,start-2]),b=round(100,100),c=round(87,90,[start+1,start])
  const d=round(92,92,[0,start+1]),e=round(72,70,[start+1,start+1])
  assert.match(courtCaption(b),/各 0 分/)
  assert.match(courtCaption(a),/各 1 分/)
  for(const state of [a,b,c,d,e])advance(state)
  assert.equal(a.winner,2);assert.equal(a.court.verdict,'stalemate');assert.deepEqual(verdictPoints(a),[1,1])
  assert.equal(b.court.verdict,'untouched');assert.deepEqual(verdictPoints(b),[0,0])
  assert.match(b.reason,/各得 0 分/)
  for(const s of [c,d,e]){
    assert.equal(s.winner,null);assert.equal(s.court.end,LIMIT+EXTRA)
  }
  const f=round(82,83)
  f.tick=LIMIT;f.collision={tick:f.tick,loss:[2,2]}
  f.strikes={0:{tick:LIMIT,loss:0},1:{tick:LIMIT-1,loss:1}}
  judgeStep(f)
  assert.equal(f.court.verdict,'stalemate');assert.deepEqual(f.court.last,[0,0])
})
test('末步单方命中看结算后差距，领先、落后、持平同样加时，红蓝对称',()=>{
  for(const i of [0,1])for(const gap of [13,12,10,2,1,-1,-8,-9]){
    const hp=[60,60+gap]
    const s=round(hp[i],hp[1-i])
    hit(s,i,2);advance(s)
    assert.equal(s.p[1-i].life,58+gap)
    assert.equal(s.court.last[i],LIMIT)
    if(Math.abs(gap-2)>CLOSE){
      assert.equal(s.court.verdict,'lead');assert.equal(verdictPoints(s)[i],gap<0?2:0)
      continue
    }
    assert.equal(s.winner,null);assert.equal(s.court.end,LIMIT+EXTRA)
    s.tick=LIMIT+EXTRA-1;advance(s)
    assert.equal(s.court.verdict,'extra')
    assert.equal(verdictPoints(s)[i],gap===2?1:gap<2?2:0)
  }
  for(let gap=-10;gap<=10;gap++)for(const last of [[0,0],[LIMIT-1,0],[0,LIMIT-1],[LIMIT-1,LIMIT-1]]){
    const s=round(60,60+gap,last)
    assert.match(courtCaption(s),last.some(Boolean)?/预计加时|将加时/:/平局/)
    advance(s)
    if(last.some(Boolean))assert.equal(s.court.end,LIMIT+EXTRA)
    else assert.deepEqual(verdictPoints(s),[1,1])
  }
})
test('第 9000 步的真实炮弹先结算，再决定加时。击毁、撞地、同归于尽优先',()=>{
  const s=round(90,89,[0,LIMIT-20])
  s.p[0].boost=51;s.p[0].flares=1
  const old=clone(s)
  hit(s,0)
  advance(s)
  assert.equal(s.p[1].life,87)
  assert.equal(s.winner,null)
  assert.deepEqual(s.court.last,[LIMIT,LIMIT-20])
  assert.deepEqual(old.court.last,[0,LIMIT-20])
  assert.equal(s.p[0].flares,1);assert.ok(s.p[0].boost<52)
  assert.equal(s.court.end,10800)
  assert.equal(replayBetween(old,s,.7).court.end,LIMIT)
  assert.equal(sense(s,1).round.phase,'extra')
  assert.equal(closingTime(s).ticks,EXTRA)
  assert.match(courtCaption(s),/加时/)
  const a=round(3,1,[LIMIT-2,LIMIT-2]);hit(a,0);advance(a)
  assert.equal(a.winner,0);assert.equal(a.court.verdict,'elimination');assert.deepEqual(verdictPoints(a),[3,0])
  const b=round(1,1,[LIMIT-2,LIMIT-2]);hit(b,0);hit(b,1);advance(b)
  assert.equal(b.winner,2);assert.deepEqual(verdictPoints(b),[1,1])
  const d=round(81,81,[LIMIT-2,LIMIT-2]);d.p[0].y=-10;advance(d)
  assert.equal(d.winner,1);assert.equal(d.court.verdict,'elimination');assert.deepEqual(verdictPoints(d),[0,3])
})
test('加时保留原机和时钟，仅到 180 秒，重复推进结束态无效',()=>{
  const s=round(90,95,[LIMIT-16,LIMIT-4])
  const a=s.p[0]
  advance(s)
  const old=s.court
  s.tick=LIMIT+EXTRA-1
  assert.equal(closingTime(s).ticks,1);assert.equal(clockView(s,0).remaining,1/HZ)
  hit(s,0,7);advance(s)
  assert.equal(a,s.p[0]);assert.equal(s.winner,0);assert.equal(s.court.verdict,'extra');assert.deepEqual(verdictPoints(s),[2,0])
  assert.equal(s.tick,LIMIT+EXTRA)
  assert.equal(old.verdict,'flying')
  const frozen=clone(s)
  advance(s);assert.deepEqual(s,frozen)
  const tied=round(96,96,[LIMIT-6,LIMIT-9])
  advance(tied);tied.tick=LIMIT+EXTRA-1;advance(tied)
  assert.equal(tied.winner,2);assert.deepEqual(verdictPoints(tied),[1,1])
  const lastShot=round(2,3,[LIMIT-10,LIMIT-6])
  advance(lastShot);lastShot.tick=LIMIT+EXTRA-1;hit(lastShot,1,7);advance(lastShot)
  assert.equal(lastShot.court.verdict,'elimination')
  assert.deepEqual(verdictPoints(lastShot),[0,3])
})
test('末段赛况从各席观察，领先者违规也判负',()=>{
  const s=round(80,75,[LIMIT-2,0])
  assert.deepEqual(clockView(s,0),{phase:'regular',remaining:1/60,mine:true,theirs:false,close:true})
  assert.ok(sense(s,1).round.theirs&&!sense(s,1).round.mine)
  forfeit(s,true,false)
  assert.equal(s.winner,1);assert.deepEqual(verdictPoints(s),[0,3])
  assert.throws(()=>forfeit(s,true,false))
  const b=round();forfeit(b,true,true)
  assert.deepEqual(verdictPoints(b),[0,0])
})
test('六图各 32 组等能量开局，不沿用旧开局视野，短时平飞不撞地',()=>{
  for(const map of arenaIds)for(let i=0;i<32;i++){
    const draw=[Math.imul(i,0x89abcdef),~Math.imul(i,0x95a3ca01),99,123].map(n=>(n>>>0).toString(16).padStart(8,'0')).join('')
    const players=[{kit:matchSetup().blue},{kit:matchSetup().red}]
    const s=opening({map,draw,players})
    assert.equal(s.p[0].y,s.p[1].y)
    assert.equal(s.p[0].speed,s.p[1].speed)
    for(const p of s.p){
      assert.ok(p.y-ground(p.x,p.z,map)>135)
      assert.equal(obstacle(p.x,p.y,p.z,map),'')
    }
    if(!sense(s,0).visible)assert.equal(sense(s,0).lastSeen,null)
    for(let j=0;j<3*HZ;j++)advance(s)
    assert.equal(s.winner,null,map+'  '+draw)
  }
})
