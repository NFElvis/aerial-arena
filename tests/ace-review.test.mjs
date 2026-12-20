import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rmdir,unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {arenaIds} from '../src/catalog.ts'
import {assigned} from '../src/challengers.ts'

const run=async(file,...args)=>JSON.parse((await promisify(execFile)(process.execPath,['tools/'+file+'.mjs',...args],{windowsHide:true})).stdout)
test('换座评测 · 双向统计与整备一致，拒绝少跑、重算、混用不同版本',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'aerial-ace-'))
  const created=[]
  t.after(async()=>{
    await Promise.all(created.map(file=>unlink(file)))
    await rmdir(folder)
  })
  const save=async(name,report)=>{
    const f=join(folder,name+'.json')
    await writeFile(f,'\uFEFF'+JSON.stringify(report))
    created.push(f)
    return f
  }
  const sheet=await run('challenge-review','league','1','2','2971','post,wick','--lobby')
  assert.equal(sheet.lobby,true)
  assert.equal(new Set(sheet.rows.map(r=>r.seed)).size,arenaIds.length)
  assert.ok(sheet.rows.every(r=>r.seed>=0&&r.seed<3000))
  assert.equal(sheet.rows.length,arenaIds.length*2)
  for(const id of ['post','wick']){
    assert.equal(sheet.cards[id].pack,assigned(id).pack)
    assert.match(sheet.cards[id].sha256,/^[0-9a-f]{64}$/)
  }
  const variant=await run('challenge-review','bench','1','2','2971','post','wick','--lobby','--pack=MMMSSSBB','--gun=classic')
  assert.equal(variant.cards.post.gun,'classic')
  assert.equal(variant.cards.post.pack,'MMMSSSBB')
  assert.notEqual(variant.cards.post.sha256,sheet.cards.post.sha256)
  assert.deepEqual(variant.cards.wick,sheet.cards.wick)
  for(const r of variant.rows){
    assert.equal(r.home.fired.laser,undefined)
    assert.equal(r.home.fired.horizon,undefined)
    assert.equal(r.home.decoys.horizon,undefined)
  }
  assert.ok(sheet.rows.some(r=>r.home.decoys.horizon>0))
  await assert.rejects(run('challenge-review','league','1','1','0','post,wick','--pack=MMMSSSBB'),/仅用于/)
  await assert.rejects(run('challenge-review','bench','1','1','0','post','wick','--gun=pod'),/--gun/)
  await assert.rejects(run('challenge-review','bench','1','1','0','post','--same','--gun=stream'),/冲突/)
  await assert.rejects(run('challenge-review','bench','1','1','0','post','wick','--reference='),/冲突/)
  const left=await save('blue',{...sheet,rows:sheet.rows.filter(r=>!r.side)})
  const right=await save('red',{...sheet,rows:sheet.rows.filter(r=>r.side)})
  const summary=(...files)=>run('challenge-summary',...files)
  const {summary:total,byMap,pilots:[a,b]}=await summary(left,right)
  assert.equal(total.games,arenaIds.length*2)
  assert.equal(a.games,total.games)
  assert.equal(a.losses,b.wins)
  assert.equal(b.losses,a.wins)
  assert.equal(a.draws,total.draws)
  for(const pilot of [a,b]){
    const {tactics:m}=pilot
    assert.ok(m.warningsEnded>=m.regained&&m.regained>=m.withinFive)
    assert.ok(Number.isInteger(m.readySamples)&&m.readySamples>=m.heldFireSamples)
    assert.ok(m.idleTurnSec>=0&&m.tailSec>=0)
    const all=Object.values(pilot.damage).reduce((n,x)=>n+x,0)/pilot.games
    assert.ok(Math.abs(m.effectiveBy20+m.effectiveAfter20-all)<.011)
  }
  assert.equal(total.noLaunchSeats,a.noLaunch+b.noLaunch)
  assert.equal(a.versus.wick.W,a.wins)
  for(const map of arenaIds)assert.equal(byMap[map].games,2)
  const bad=structuredClone(sheet)
  bad.cards.wick.sha256='0'.repeat(64)
  const altered=await save('changed',bad)
  await Promise.all([
    assert.rejects(summary(left),/缺少换边对局/),
    assert.rejects(summary(left,left),/重复的对局/),
    assert.rejects(summary(left,altered),/程序或整备不同/)
  ])
})
