import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {format} from '../src/pilotFile.ts'
import {assemble} from '../src/challengers.ts'
import {encodeSortie,decodeSortie,recordContest,reviewSortie} from '../src/sortie.ts'
import {edition,rulesId,HZ} from '../src/contestRules.ts'
import {register} from '../src/contest.ts'
const judge={fingerprint:'b'.repeat(64),commit:'mock',runtime:'Node'}
const draw='ea3795120aa132255174aacd021ba2a0'
const file={callsign:'挑战者',author:'QA',engine:edition,rules:rulesId,jet:'falcon',gun:'classic',pack:'MMMMSSLB'}
const entry=(source)=>register(format(file,source))
const once=async()=>{
  const a=await entry('function pilot(v){return {up:-1,thrust:Math.random(),lowAssist:false}}')
  const b=await entry('function pilot(v){return {pointer:{right:.01,up:.04},fire:true,pod:false}}')
  return recordContest([a,b],'coast',draw,judge)
}

test('只存动作、比赛卡与校验帧，改掉程序后原场仍可独立重放，输入含指向教官已转换的轴量',async()=>{
  const r=await once(),body=await encodeSortie(r)
  assert(!body.includes('function pilot'));assert(!body.includes('"source"'))
  assert.equal(r.checkpoints[0].tick,0)
  assert.equal(r.checkpoints.at(-1).tick,r.decision.score.tick)
  assert.equal(r.actions[0][2].cursorX,.01)
  const record=await decodeSortie(body,judge)
  const {frames,corrections}=reviewSortie(record,judge)
  assert.equal(corrections,0)
  assert.equal(frames.length,r.decision.score.tick+1)
  assert.deepEqual(JSON.parse(JSON.stringify(frames.at(-1))),record.checkpoints.at(-1))
  assert.deepEqual(reviewSortie(record,judge,false).frames,[])
  assert.deepEqual((await once()).decision,r.decision)
  assert.equal(createHash('sha256').update(JSON.stringify(record)).digest('hex'),JSON.parse(body).sha256)
})
test('成绩、校验帧、操作时序、版本或文件校验不符时拒绝播放；极小的连续量漂移只按原帧校正',async()=>{
  const r=await once(),raw=await encodeSortie(r)
  await assert.rejects(decodeSortie(raw.replace('挑战者','某人'),judge),/摘要/)
  await assert.rejects(decodeSortie(raw.slice(0,-10),judge),/读取/)
  await assert.rejects(decodeSortie(raw,{...judge,fingerprint:'a'.repeat(64)}),/不匹配/)
  for(const alter of [
    v=>v.actions[0][0]=1,v=>v.actions[0][1].thrust=3,v=>v.actions[0][2].unlisted=true,
    v=>v.actions[0][1].up=.84,v=>v.checkpoints[1].p[0].y-=.03,
    v=>v.decision.score.winner=2,v=>v.decision.score.points=[0,0],v=>v.decision.contact=true,
    v=>v.fixture.players[0].kit.gun='pod',v=>v.engine.rules='legacy',v=>v.engine.budget.tickLimit=12,
    v=>v.fixture.draw='not-a-draw',v=>v.checkpoints.pop()
  ]){
    const copy=JSON.parse(raw).record;alter(copy)
    assert.throws(()=>reviewSortie(copy,judge,false))
  }
  const almost=JSON.parse(raw).record
  almost.checkpoints[1].p[0].x+=1e-10
  const {frames,corrections}=reviewSortie(almost,judge)
  assert.ok(corrections>0)
  assert.equal(frames[HZ].p[0].x,almost.checkpoints[1].p[0].x)
})
test('判罚与最末有效输入分开记录，出错的第 3 秒双方都不会先飞一步',async()=>{
  const a=await entry('function pilot(v){return v.time>=3?{fire:1}:{}}')
  const b=await entry('function pilot(v){return {right:v.time>=3?1:0}}')
  const c=await entry('while(true){}'),d=await entry('function pilot(){while(true){}}')
  for(const pair of [[a,b],[c,b],[b,d],[c,c],[a,a]]){
    const r=await recordContest(pair,'coast',draw,judge)
    const file=await decodeSortie(await encodeSortie(r),judge)
    const {frames}=reviewSortie(file,judge)
    assert.equal(file.actions.length,pair[0]===a?30:0)
    assert.equal(file.decision.score.tick,pair[0]===a?180:0)
    assert.equal(frames.at(-1).winner,file.decision.score.winner)
    assert.equal(frames.length,file.decision.score.tick+1)
    if(pair[0]===a)assert.equal(frames.at(-2).winner,null)
    const forged=structuredClone(file)
    forged.decision.failures[0].seat=1-forged.decision.failures[0].seat
    assert.throws(()=>reviewSortie(forged,judge))
  }
})
test('真实王牌带武器、损伤和首选整备的录像能从 JSON 逐帧还原',async()=>{
  const body=await readFile('examples/challenge/flight.template.js','utf8')
  const entries=await Promise.all(['bell','echo'].map(id=>register(assemble(id,body))))
  const r=await recordContest(entries,'pillars',draw,judge)
  const copy=await decodeSortie(await encodeSortie(r),judge)
  const {frames,corrections}=reviewSortie(copy,judge)
  assert.equal(corrections,0);assert.ok(!r.decision.failures.length)
  assert.ok(frames.some(s=>s.projectiles.length))
  assert.ok(frames.some(s=>s.contacts.length))
  assert.equal(frames[0].p[0].pack,entries[0].card.kit.pack)
  assert.ok(frames.every(f=>f.court))
  assert.equal(frames.at(-1).reason,r.decision.score.reason)
})
