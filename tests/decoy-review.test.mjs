import {test} from 'node:test'
import assert from 'node:assert/strict'
import {comparison,examples,pulseTimes} from '../src/compare.ts'
import {decoyStudy,summarizePulses} from '../tools/decoy-review.mjs'
import {create,step,BRAIN,sense} from '../src/core.ts'
import {matchSetup,missiles} from '../src/catalog.ts'
import {trimStart} from '../src/aero.ts'
import {specials,singlePack} from '../src/payload.ts'
function setup(id,d){
 let s=create(false,0,matchSetup(new URLSearchParams({map:'coast',jet:'falcon',red_jet:'falcon',pack:singlePack(id),missile:id})))
 const [a,b]=s.p;for(const p of [a,b]){Object.assign(p,{x:0,y:1600,z:p===a?0:-d,yaw:0,speed:185});trimStart(p)}
 a.warming=0;a.lock=missiles[id].lock
 return s
}
// One pulse; both aircraft then keep flying straight. These are game
// scenarios for QA, not recommended ranges for a moving target.
function run(id,pulse){
 const s=setup(id,id==='horizon'?2100:1350)
 const study=decoyStudy()
 let input,range
 study.frame(s)
 do{
   if(s.tick%BRAIN===0){
     input=[{missile:s.tick===0},{flare:s.tick===pulse}]
     study.action(s.tick,input)
   }
   if(s.tick===pulse)range=Math.round(sense(s,1).incomingRange)
   step(s,input)
   study.frame(s)
   // Keep flying after an early hit. A delayed pulse can extend the flight.
 }while(s.tick<360)
 const {unused,pulses}=study.results()
 assert.equal(unused,0);assert.equal(pulses.length,1)
 assert.equal(s.p[1].flares,1)
 assert.equal(pulses[0].range,range)
 assert.equal(pulses[0].actual.power,100-s.p[1].life)
 assert.ok(!pulses[0].actual.incomplete&&!pulses[0].without.incomplete)
 return pulses[0]
}
test('同一局只撤掉一次诱饵，区分原本会中、过早重捕与过晚偏不开',()=>{
 const early=run('standard',18),mid=run('standard',42),late=run('standard',72)
 const summary=summarizePulses([{unused:0,pulses:[early,mid,late]}])
 assert.equal(summary.all.avoided,1)
 assert.equal(summary.all.bothMiss,0)
 assert.equal(summary.delays.cases,3)
 assert.equal(summary.delays.hits[0],2)
 assert.equal(summary.delays.without,3)
 assert.throws(()=>summarizePulses([{}]),/未收到/)
 assert.deepEqual([early.range,mid.range,late.range],[1294,825,57])
 assert.deepEqual([early,mid,late].map(x=>[x.actual.power,x.without.power]),[[34,34],[0,34],[34,34]])
})
test('六种现役导弹都会受干扰，叠羽可只中一发，碎云仍可能近炸',()=>{
 for(const id of specials){
   const p=run(id,42)
   assert.ok(p.without.power>p.actual.power)
   if(id==='twin')assert.deepEqual([p.without.hits,p.actual.hits],[2,1])
 }
 const nova=run('nova',66)
 assert.deepEqual([nova.actual.splash,nova.actual.power,nova.without.power],[1,16,32])
})
test('网页追弹的五个时间点复用实战碰撞，各分支帧号相同且只改目标机诱饵',()=>{
 const expected={standard:[66,66,100,100,66],swift:[76,76,100,100,100],
   horizon:[62,62,100,100,100],nova:[68,68,100,84,84],twin:[52,52,76,100,100],comet:[44,44,100,100,100]}
 for(const card of specials){
   const clips=comparison(card)
   assert.equal(clips.decoys,card)
   assert.deepEqual(examples.map(k=>clips[k].at(-1).p[0].life),expected[card])
   for(const key of examples){
     const tape=clips[key],t=pulseTimes[key]
     assert.equal(tape.length,clips.turn.length)
     assert.deepEqual(tape[clips.launch],clips.turn[clips.launch])
     assert.equal(tape[clips.launch].projectiles[0].card,card)
     assert.equal(tape.findIndex(s=>s.p[0].flareAge===0),t?clips.launch+t:-1)
     if(t)assert.deepEqual(tape[clips.launch+t-1],clips.turn[clips.launch+t-1])
   }
 }
 const twin=comparison('twin').straight
 assert.deepEqual(twin[101].contacts.map(c=>[c.beat,c.power]),[[2,24]])
 assert.equal(comparison('nova').firstPulse[80].contacts[0].splash,true)
})
