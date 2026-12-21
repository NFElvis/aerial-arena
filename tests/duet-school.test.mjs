import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {artifacts} from '../tools/duet/pack.mjs'
import {kitVersion} from '../tools/duet/cup-policy.mjs'
import {drills,opponents,target} from '../tools/duet/roster.mjs'
import {accumulator,describe,line} from '../tools/duet/feedback.mjs'
import {train} from '../tools/invite/practice.mjs'
import {register} from '../src/contest.ts'
import {builtinPilot} from '../tools/builtin-pilot.mjs'

test('06.3 · 五个固定陪练，选手材料无对手程序，旧名单不能绕过入口',async t=>{
  const pack=await artifacts(2),files=pack.info,pool=pack.coachFiles
  assert.equal(kitVersion,'06.3')
  assert.equal(target,'dodge')
  assert.deepEqual(opponents,['rookie','intercept','circle','pressure'])
  assert.deepEqual(Object.keys(pool),[target,...opponents])
  assert.deepEqual(JSON.parse(files['manifest.json']).drills,drills)
  assert.equal(pool.pressure,builtinPilot('bell'))
  assert.equal(pool.circle,builtinPilot('wick'))
  assert.doesNotMatch(files['START.md'],/--vs=(track|weave|extend|cross)\b/)
  const template=files['examples/template.pilot.js']
  for(const id of drills){
    assert(files['START.md'].includes(id))
    const entry=await register(pool[id])
    assert(entry.card.kit.pack)
    for(const b of [...Object.values(files),pack.portable['Work/arena.cjs'],pack.portable['Judge/pilot-worker.cjs']])
      assert(!Buffer.from(b).includes(pool[id]),id)
  }
  const dir=mkdtempSync(join(tmpdir(),'aa062-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'worker.cjs')
  writeFileSync(path,pack.portable['Judge/pilot-worker.cjs'])
  const runner=createRequire(import.meta.url)(path)
  await t.test('字段诊断独立于正式检查，涵盖别名、解构、失联、来弹、拼写与合法可选属性',async()=>{
    const src=template.replace('return {thrust:0.35,level:true}',`
      const {self:s}=view
      const {clearance:h}=s
      void s.sped
      if(view.incoming)void s.incomingTime
      if(!view.visible)void s.terrainFan
      void s.queued
      void view.other.pack
      void JSON.stringify(s)
      return {level:true}
    `)
    const plain=await runner.checkPilot(src)
    const verbose=await runner.checkPilot(src,true)
    const {fields,...clean}=verbose
    assert(plain.valid)
    assert.deepEqual(clean,plain)
    assert.equal(fields.completed,5)
    assert.deepEqual(Object.fromEntries(fields.warnings.map(w=>[w.path,w.hint])),{
      'view.self.clearance':'view.clearance','view.self.sped':'view.self.speed',
      'view.self.incomingTime':'view.incomingTime','view.self.terrainFan':'view.terrainFan'
    })
    const bad=await runner.checkPilot(template.replace('thrust:0.35','thrust:view.self.clearance/10'),true)
    assert.equal(bad.valid,false)
    assert.equal(bad.fields.warnings[0].hint,'view.clearance')
    assert.equal((await runner.checkPilot('broken',true)).valid,false)
    const good=await runner.checkPilot(template.replace('thrust:0.35','thrust:AA.forward(view.self).y||0.1'),true)
    assert(good.valid)
    assert.deepEqual(good.fields,{completed:5,warnings:[]})
  })
  await t.test('规避靶不还击，红方统计也以本人为准；无事件明细时统计结果相同',async()=>{
    const practice=(vs,trace=false)=>train({args:{vs,file:pool.intercept,trace,seed:51},judge:pack.judge},undefined,pool)
    for(const tag of ['weave','track','extend','cross','wick','gull','__proto__','constructor'])
      assert.equal((await practice(tag)).valid,false,tag)
    const plain=await practice(target),trace=await practice(target,true)
    assert(plain.valid&&trace.valid)
    assert.equal(plain.rows.length,2)
    for(const [i,row] of plain.rows.entries()){
      assert.equal(row.me,i)
      assert.deepEqual(describe(row),describe(trace.rows[i]))
      assert.deepEqual(row.stats[1-i].shots,{})
      assert.equal(describe(row).taken,0)
      const hits=trace.rows[i].events.filter(e=>['hit','kill'].includes(e[3])&&e[4]==='ME')
      assert.equal(describe(row).firstHitSeconds,hits[0]?.[2]??null)
      assert.equal(describe(row).damage30,hits.filter(e=>e[1]<=1800).reduce((s,e)=>s+e[8],0))
    }
  })
})

test('跨批汇总按真实发射数加权，不将撞地或平局当先手',()=>{
  const a=accumulator()
  const stats=(time,shots,hits)=>({damage:time===null?{}:{classic:12},firstHitSeconds:time,damage30:time===null||time>30?0:12,
    shots:{classic:shots,pod:1},hits:{classic:hits},stall:2,border:0,ground:0})
  const push=(me,other,contact=false)=>{
    const row={stats:[other,me],me:1,outcome:'D',points:[1,1],faults:[],contact}
    row.feedback=describe(row)
    a.add('self',row)
  }
  push(stats(30,2,1),stats(30,1,1))
  push(stats(34,8,3),stats(null,0,0))
  push({...stats(null,0,0),ground:100},stats(null,0,0),true)
  const v=a.report().self
  assert.deepEqual([v.first,v.simultaneous,v.zeroDamage,v.meanFirstHitSeconds,v.meanDamage30,v.meanReceived],[1,1,1,32,4,4])
  assert.deepEqual([v.gun.shots,v.gun.hits,v.gun.hitRate,v.missile.hitRate],[13,4,.308,null])
  assert.deepEqual([v.contacts,v.ground,v.games],[1,1,3])
  assert.match(line('self',v),/零伤 1/)
})
