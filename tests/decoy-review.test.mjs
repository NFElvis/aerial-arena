import {test} from 'node:test'
import assert from 'node:assert/strict'
import {comparison,examples} from '../tools/decoy-fixture.ts'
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
// Fixed actions on both branches, withholding only the release. Game
// scenarios for QA, not recommended ranges for a moving target.
function run(id,pulse,pull=1e4){
 const s=setup(id,id==='horizon'?2100:1350)
 const study=decoyStudy()
 let input,range
 study.frame(s)
 do{
   if(s.tick%BRAIN===0){
     input=[{missile:s.tick===0},{flare:s.tick===pulse,...(s.tick>=pull?{up:1,bodyAxes:true}:{})}]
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
test('旧航迹能骗开追弹，但同向直飞、过早与过晚都可能受击',()=>{
 const early=run('standard',18,66),mid=run('standard',84,66),late=run('standard',120,66)
 const summary=summarizePulses([{unused:0,pulses:[early,mid,late]}])
 assert.equal(summary.all.avoided,1)
 assert.equal(summary.all.bothMiss,0)
 assert.equal(summary.delays.cases,3)
 assert.equal(summary.delays.hits[0],2)
 assert.equal(summary.delays.without,3)
 assert.throws(()=>summarizePulses([{}]),/未收到/)
 assert.deepEqual([early.range,mid.range,late.range],[1318,513,44])
 assert.deepEqual([early,mid,late].map(x=>[x.actual.power,x.without.power]),[[34,34],[0,34],[34,34]])
 assert.equal(run('standard',84).actual.power,34)
})
test('六种弹的直飞对照与配合变向，叠羽可只中一发，碎云能近炸',()=>{
 const rhythm={standard:[84,66],swift:[102,78],horizon:[108,84],nova:[132,84],twin:[102,72],comet:[78,60]}
 for(const id of specials){
   const [at,turn]=rhythm[id],v=run(id,at,turn),straight=run(id,at)
   assert.equal(v.actual.power,0)
   assert.ok(v.without.power>v.actual.power)
   assert.ok(straight.actual.hits>0)
   if(id==='twin')assert.deepEqual([v.without.hits,run(id,126,turn).actual.hits],[2,1])
 }
 const nova=run('nova',162,84)
 assert.deepEqual([nova.actual.splash,nova.actual.power],[1,16])
})
test('来弹对照的五个分支同帧切换。组合分支在实际放出诱饵前与只变向完全一致',()=>{
 const expected={standard:[66,66,100,66,66],swift:[76,76,100,76,76],
   horizon:[62,62,100,62,62],nova:[68,68,100,84,84],twin:[52,52,100,76,76],comet:[44,44,100,44,44]}
 for(const card of specials){
   const clips=comparison(card)
   assert.equal(clips.decoys,card)
   assert.deepEqual(examples.map(k=>clips[k].at(-1).p[0].life),expected[card])
   for(const key of examples){
     const tape=clips[key],t=key==='secondPulse'?clips.lateAt:key==='slight'||key==='straight'?clips.flareAt:0
     assert.equal(tape.length,clips.turn.length)
     assert.deepEqual(tape[clips.launch],clips.turn[clips.launch])
     assert.equal(tape[clips.launch].projectiles[0].card,card)
     assert.equal(tape.findIndex(s=>s.p[0].flareAge===0),t?t+1:-1)
   }
   assert.deepEqual(clips.straight[clips.flareAt],clips.firstPulse[clips.flareAt])
   assert.deepEqual(clips.turn[clips.flareAt],clips.slight[clips.flareAt])
   assert.deepEqual(clips.turn[clips.turnAt],clips.straight[clips.turnAt])
 }
 assert.deepEqual(comparison('twin').turn[153].contacts.map(c=>[c.beat,c.power]),[[2,24]])
 assert.equal(comparison('nova').firstPulse[168].contacts[0].splash,true)
})
