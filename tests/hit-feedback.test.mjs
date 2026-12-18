import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {create,clone,step,sense,position,orientation} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {spawnPiece} from '../src/projectiles.ts'
import {grazePoints} from '../src/payload.ts'
import {applyWear,damageEffect} from '../src/damage.ts'
import {describeHit,finishingHit,zoneName} from '../src/hitFeedback.ts'
import {hudLayout} from '../src/hudCanvas.ts'
import {hitCaption,stageText} from '../src/duelHud.ts'
import {replayBetween} from '../src/interpolate.ts'
import {endingPlan} from '../src/duelEnd.ts'
import {analyseFlight} from '../src/debrief.ts'

const zones={port:[-5,.16,2],starboard:[5,.16,2],tail:[2.6,2.4,5],hull:[0,0,-4],engine:[0,0,5]}
function duel(physics='realistic'){
  const s=create(false,0,{...matchSetup(new URLSearchParams('gun=classic&pack=DDMSNN&missile=twin')),physics})
  Object.assign(s.p[1],{x:0,y:1600,z:0,yaw:0,vz:-185})
  return s
}
function atPart(s,part,points=2,gun=true){
  const target=s.p[1]
  const {x,y,z}=new Vector3(...zones[part]).applyQuaternion(orientation(target)).add(position(target))
  spawnPiece(s,0,gun?-1:0)
  Object.assign(s.projectiles.at(-1),{x,y,z,power:points})
}
function hit(s,part,points=2,gun=true){
  atPart(s,part,points,gun)
  step(s,[{},{}])
  assert.equal(s.strikes[0].tick,s.tick)
  return describeHit(s.strikes[0])
}
function wait(s,n){
  for(let i=0;i<n;i++)step(s,[{},{}])
}
test('实际接触的五区分别报出，区分动力舱、机身与旧录像的合并区',()=>{
  for(const [part,area] of Object.entries({port:'左翼',starboard:'右翼',tail:'尾翼',engine:'动力舱',hull:'机身'})){
    const s=duel(),info=hit(s,part)
    assert.equal(info.result,'命中')
    assert.equal(info.area,area)
    assert.ok(!('detail' in info))
    assert.equal(s.strikes[0].loss,100-s.p[1].life)
    assert.equal(s.strikes[1],undefined)
    assert.ok(!('strikes' in sense(s,0).self))
  }
  assert.equal(hit(duel('classic'),'hull').area,'机身与动力')
})
test('部位受损和转红沿用机况图，耐久耗尽只报一次真实后果',()=>{
  const s=duel()
  assert.equal(hit(s,'port',10).area,'左翼受损')
  wait(s,12)
  assert.equal(hit(s,'port',18).area,'左翼重损')
  wait(s,12)
  assert.equal(hit(s,'port',16).change,3)
  assert.equal(damageEffect(s.p[1],'port'),'左副翼失效')
  wait(s,12)
  assert.equal(hit(s,'port').change,0)
  for(const [part,count,consequence] of [['engine',58,'应急推力 30%'],['starboard',44,'右副翼失效'],
    ['tail',50,'俯仰偏航受限'],['hull',74,'过载受限']]){
    const d=duel()
    applyWear(d.p[1],{[part]:count-2})
    assert.equal(hit(d,part).change,3)
    assert.equal(damageEffect(d.p[1],part),consequence)
    assert.equal(d.p[1].life,100-count)
  }
})
test('同帧多区以新增失效优先，连中合计，停顿和挂载独立记账',()=>{
  const s=duel()
  applyWear(s.p[1],{port:42})
  atPart(s,'hull',4)
  const first=hit(s,'port')
  assert.equal(first.area,'左翼、机身')
  assert.equal(first.change,3)
  assert.equal(s.strikes[0].total,6)
  const copy=clone(s)
  wait(s,11)
  assert.equal(hit(s,'hull').change,3)
  assert.equal(s.strikes[0].total,8)
  assert.equal(copy.strikes[0].total,6)
  assert.ok(Object.isFrozen(copy.strikes[0].zones))
  wait(s,12)
  assert.equal(hit(s,'hull').area,'机身')
  assert.equal(s.strikes[0].total,2)
  assert.equal(hit(s,'hull',30,false).result,'重创')
  assert.equal(s.strikes[0].total,30)
  assert.equal(hit(s,'tail').area,'尾翼')
  assert.equal(s.strikes[0].total,2)
})
test('重创按整机首次降到 35% 判定，短连射保留，旧武器文案不覆盖',()=>{
  const s=duel(),[a,b]=s.p
  Object.assign(a,{feedback:'both',waveHits:2,scoreKind:2})
  b.life=37
  assert.equal(hit(s,'tail').result,'重创')
  assert.equal(a.feedback,undefined)
  assert.equal(hit(s,'port').result,'重创')
  wait(s,12)
  assert.equal(hit(s,'hull').result,'命中')
  assert.equal(hit(duel(),'hull',29,false).result,'命中')
  assert.equal(hit(duel(),'hull',30,false).result,'重击')
})
test('擦伤只看真实近炸，落空无提示，接触前的慢放不预告伤情和双发结果',()=>{
  const s=duel(),[a,b]=s.p
  a.missile='nova'
  spawnPiece(s,0,0)
  Object.assign(s.projectiles[0],{x:b.x+12,y:b.y,z:b.z})
  const prior=clone(s)
  step(s,[{},{}])
  const info=describeHit(s.strikes[0])
  assert.equal(info.result,'擦伤')
  assert.equal(info.area,'机身')
  assert.equal(s.strikes[0].loss,grazePoints)
  assert.ok(!replayBetween(prior,s,.999).strikes)
  assert.equal(hit(s,'tail').result,'命中')
  const miss=duel()
  spawnPiece(miss,0,-1);miss.projectiles[0].remaining=1
  step(miss,[{},{}])
  assert.equal(miss.strikes,undefined)
  const d=duel(),p=d.p[0]
  Object.assign(p,{flight:9,missile:'twin',waveHits:1,salvoHits:1})
  atPart(d,'hull',22,false)
  d.projectiles[0].beat=2
  const before=clone(d)
  step(d,[{},{}])
  assert.equal(stageText(replayBetween(before,d,.95),0),'叠羽 · 已中一枚')
  assert.equal(stageText(d,0),'叠羽 · 双枚命中')
  assert.equal(describeHit(d.strikes[0]).result,'命中')
})
test('致命一击单独按实扣机况显示，终场、回放和战报一致，坠毁与碰撞不冒领',()=>{
  const s=duel()
  s.p[1].life=5
  const frames=[clone(s)]
  hit(s,'port')
  frames.push(clone(s))
  const finish=hit(s,'engine',8)
  frames.push(s)
  assert.equal(finish.result,'击毁')
  assert.equal(finish.area,'动力舱')
  assert.ok(!('detail' in finish))
  const final=finishingHit(s)
  assert.equal(zoneName(final),'动力舱')
  assert.equal(final.total,3)
  assert.match(endingPlan(s,0,0).detail,/红方被击毁.*动力舱中弹$/)
  assert.ok(analyseFlight(frames,0,0).moments.some(m=>m.note.includes('动力舱中弹')))
  for(const reason of ['空中相撞','触地坠毁','时间结束']){
    assert.equal(finishingHit({...s,reason}),undefined)
  }
  assert.equal(finishingHit({...s,tick:s.tick+1}),undefined)
  assert.equal(finishingHit({...s,winner:2}),undefined)
})
test('双方同一刻开火时按观察对象显示，接管分支改打另一侧不改原局',()=>{
  const s=duel(),[a]=s.p
  atPart(s,'port')
  spawnPiece(s,1,-1)
  const hull=new Vector3(...zones.hull).applyQuaternion(orientation(a)).add(position(a))
  Object.assign(s.projectiles.at(-1),hull)
  step(s,[{},{}])
  assert.equal(describeHit(s.strikes[0]).area,'左翼')
  assert.equal(describeHit(s.strikes[1]).area,'机身')
  const branch=clone(s)
  assert.equal(hit(branch,'starboard').area,'左翼、右翼')
  assert.equal(describeHit(s.strikes[0]).area,'左翼')
  assert.equal(s.strikes[0].total,2)
  assert.equal(branch.strikes[0].total,4)
  assert.deepEqual(branch.strikes[1],s.strikes[1])
})
test('横屏小座舱让开回放栏和仪表，竖屏命中不挤进状态栏，追尾避开进度条',()=>{
  const s=duel()
  hit(s,'hull',48,false)
  const boxes=[],labels=[]
  const ctx=new Proxy({
    createLinearGradient:()=>({addColorStop(){}}),
    fillText:(text,x,y)=>labels.push({text,y}),
    fillRect:(x,y,w,h)=>boxes.push({x,y,w,h})
  },{get:(obj,k)=>obj[k]??(()=>{})})
  function box(w,h,space){
    labels.length=boxes.length=0
    hitCaption(ctx,hudLayout(w,h,true),s,0,space)
    assert.deepEqual(labels.map(t=>t.text),['重击','机身'])
    assert.equal(labels[0].y,labels[1].y)
    return boxes[0]
  }
  const small=box(667,375,{barHeight:0,barLeft:219,cockpit:true,top:180})
  assert.ok(small.x>0&&small.x+small.w<219&&small.y>55&&small.y+small.h<135)
  const tall=box(390,844,{barHeight:95,top:205})
  assert.ok(tall.y>205&&tall.y+tall.h<335)
  const seat=box(1440,900,{barHeight:0,cockpit:true,glass:true,top:195,barLeft:925})
  assert.ok(seat.y>195&&seat.y+seat.h<280&&seat.x+seat.w<925)
  const chase=box(880,495,{barHeight:77})
  assert.ok(chase.y+chase.h<400)
})
