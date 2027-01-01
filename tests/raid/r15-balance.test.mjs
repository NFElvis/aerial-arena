import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine} from '../../tools/raid/train.mjs'
import {buildPilotView,parsePilotAction} from '../../src/raid/coop.ts'
import {Board15} from '../../src/raid/board15.ts'
import {recommendation141} from '../../src/raid/armament141.ts'
const e=await loadEngine(await buildEngine())
const kit=(gun='heavy')=>({jet:'falcon',gun,pack:'MMMMSSLB',missile:'standard'})
const config=(rules,regular=true)=>({rules,seed:150041,limit:14400,team:[kit()],map:'coast',
  ...(regular?{boss:'spar',rivals:[kit('stream')]}:{boss:'elite'})})

test('普通战雷鸣公开速度与相对实弹速度相同，余烬和 R14 保留旧速度',()=>{
  for(const rules of ['R14','R15'])for(const regular of [true,false]){
    const s=e.createRaid(config(rules,regular))
    const view=buildPilotView(e.senseRaid(s,1),rules)
    assert.equal(view.muzzleSpeed,rules==='R15'&&regular?1290:1140)
    assert.ok(Array.isArray(view.requests))
    assert.equal(view.leaderId,1)
    assert.equal(parsePilotAction('{"request":"help"}',e.senseRaid(s,1),rules).request,'help')
    e.stepRaid(s,[{},{fire:true}])
    const q=s.projectiles.find(q=>q.owner===1&&q.gun==='heavy')
    assert.ok(q)
    const a=s.p[1]
    assert.ok(Math.abs(Math.hypot(q.dx*q.pace*60-a.vx,q.dy*q.pace*60-a.vy,q.dz*q.pace*60-a.vz)-view.muzzleSpeed)<1e-5)
  }
})
test('R14 与 R15 余烬同输入开局保持逐步一致',()=>{
  const runs=['R14','R15'].map(r=>e.createRaid(config(r,false)))
  for(let t=0;t<480;t++){
    for(const s of runs)e.stepRaid(s)
    if(!(t%30))for(const key of ['p','projectiles','damage','target','requests'])assert.deepEqual(runs[0][key],runs[1][key])
  }
})
test('战报的实弹、持续照射、吊舱、敌我伤害与整局重算一致',()=>{
  const c=config('R15')
  c.team.push({...kit('laser'),pack:'PPDDSSFF',missile:'twin'})
  c.rivals.push({...kit('classic'),pack:'PPMMSSSS'})
  const s=e.createRaid(c),rec=new e.Recorder(s.config),live=new Board15(s)
  while(!s.winner){e.stepRaid(s);rec.append(s);live.record(s)}
  const tape=rec.finish(s)
  assert.equal(tape.format,'AA-R15')
  assert.throws(()=>new e.Projection({...tape,format:'AA-R14'}))
  const film=new e.Projection(tape),imported=new Board15(film.state)
  let done=false
  do{done=film.index(1);imported.record(film.state)}while(!done)
  assert.deepEqual(imported,live)
  for(const [i,m] of live.rows.entries()){
    const stats=[...m.values()]
    assert.equal(stats.reduce((k,r)=>k+r.damage,0),s.damage[i])
    assert.equal(stats.reduce((k,r)=>k+r.own,0),s.friendly[i])
    assert.equal((m.get(s.p[i].gun)?.fired??0)+(m.get('pod')?.fired??0),s.p[i].shots)
  }
})
test('疾矢两个公开处方仅为普通战推荐，王牌不自动改装',()=>{
  for(const id of ['brace15','press15']){
    assert.deepEqual(recommendation141(id,true),{gun:'classic',pack:'PPDDSSFF',missile:'twin'})
    assert.equal(recommendation141(id,false),undefined)
  }
})
