import assert from 'node:assert/strict'
import test from 'node:test'
import {existsSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {judge,rehearse,schedule} from '../../tools/trial15b/judge.mjs'

const kit=resolve('dist/raid-practice-r15b/tools/raid/train.mjs')
const engine=process.env.TRIAL_ENGINE??(existsSync(kit)?kit:resolve('tools/raid/train.mjs'))
const trainer=await import(pathToFileURL(engine))
const trials=mkdtempSync(join((await import('node:os')).tmpdir(),'aa-trial15b-'))
const seeds=[601,602,603,604,605,606]
const dummy='function pilot(v){return {thrust:.35,fire:v.inRange===true,missile:!!v.locked}}'
function options(name){
  const teams=Object.fromEntries([...'ABCDEFG'].map(id=>[id,{
    default:{entry:'cruise',kits:['falcon:classic:MMMMSSLB','wisp:stream:PPDDSSFF:twin'],pilots:['lead.js','wing.js']},
    sources:{'lead.js':dummy,'wing.js':dummy},maps:{}
  }]))
  teams.A.maps.coast={entry:'trail',kits:['volt:heavy:MMMMSSLB','raven:laser:PPMMSSFF'],pilots:['wing.js','lead.js']}
  return {teams,seeds,engine,out:join(trials,name),workers:2,seconds:1,limit:2}
}
const read=p=>JSON.parse(readFileSync(p,'utf8'))

test('七队六图私有种子，同图换边，四队互赛和三基准独立计算',()=>{
  const games=schedule(seeds)
  assert.equal(games.length,252)
  for(let j=0;j<252;j+=2){
    const [a,b]=games.slice(j,j+2)
    assert.deepEqual([a.blue,a.red,a.map,a.seed],[b.red,b.blue,b.map,b.seed])
    assert.equal(a.seed,seeds[(j/2)%6])
    assert.notEqual(a.blue,a.red)
  }
  for(const id of 'ABCDEFG'){
    assert.equal(games.filter(g=>g.blue===id).length,36)
    assert.equal(games.filter(g=>g.red===id).length,36)
  }
  assert.throws(()=>schedule([22,1,3]))
  assert.throws(()=>schedule([1,2,3,4,5,2147483648]))
})

test('两场完整 150 秒上限假人复飞，核对逐图覆盖、机位、录像、主榜和断点',async()=>{
  const o=options('full')
  o.seconds=150
  const r=await rehearse(o)
  assert.equal(r.mode,'rehearsal')
  assert.equal(r.games,2);assert.equal(r.mainMetrics.games,2)
  assert.equal(r.metrics.simulated,2);assert.equal(r.metrics.forfeits,0)
  assert.equal(r.standings.reduce((n,s)=>n+s.points,0),2)
  assert.ok(r.benchmarks.every(x=>!x.games))
  const e=await trainer.loadEngine(await trainer.buildEngine())
  for(const g of r.rows){
    const tape=read(join(o.out,g.replay.path)),c=tape.config
    assert.equal(tape.format,'AA-R15B');assert.equal(c.limit,9000)
    assert.equal(c.roster[0].name,g.blue+'-1');assert.equal(c.redRoster[1].name,g.red+'-2')
    const a=g.blue==='A'
    assert.equal(a?c.entry:c.redEntry,'trail')
    assert.deepEqual((a?c.team:c.rivals).map(k=>k.jet),['volt','raven'])
    const film=new e.Projection(tape)
    assert.equal(film.index(),true)
    assert.equal(film.state.winner,g.run.winner)
    assert.equal(g.winner,film.state.winner==='team'?g.blue:film.state.winner==='boss'?g.red:null)
  }
  assert.deepEqual(await rehearse({...o,onProgress:()=>assert.fail('重复计分')}),r)
  await assert.rejects(rehearse({...o,seeds:[91,92,93,94,95,96]}),/不能复用/)
  await assert.rejects(judge(o),/不能复用/)
  const changed=structuredClone(o)
  changed.teams.A.sources['wing.js']+=' '
  await assert.rejects(rehearse(changed),/不能复用/)
  writeFileSync(join(o.out,r.rows[0].replay.path),'{}')
  await assert.rejects(rehearse(o),/断点录像不匹配/)
})

test('同帧双方异常双方零分，先违规单方判负，红方二号与蓝方二号归属正确',async()=>{
  const o=options('fault')
  o.teams.B.sources['wing.js']='function pilot(){return {bad:true}}'
  const r=await rehearse(o)
  assert.deepEqual(r.rows.map(g=>g.winner),['A','A'])
  assert.deepEqual(r.rows.map(g=>g.faults[0].seat),[3,2])
  assert.equal(r.metrics.forfeits,2)
  assert.equal(r.standings.find(s=>s.team==='B').faults,2)
  assert.ok(r.rows.every(g=>!g.replay&&!g.run))
  o.out=join(trials,'double')
  o.teams.A.sources['lead.js']='function pilot(){throw Error("bad")}'
  const both=await rehearse(o)
  assert.ok(both.rows.every(g=>g.faults.length===2&&g.winner===null))
  assert.ok(both.standings.every(s=>s.points===0&&s.draws===0))
  o.out=join(trials,'init')
  o.teams.A.sources['lead.js']='const semanticallyInvalid=17'
  const init=await rehearse(o)
  assert.ok(init.rows.every(g=>g.faults[0].tick===-1&&g.winner==='B'))
})

test('伪造程序长度、无效武备、残缺源码不入榜。中断只续未完成的场次',async()=>{
  const o=options('restart')
  const bad=structuredClone(o)
  bad.teams.C.sources['lead.js']=''
  await assert.rejects(rehearse(bad),/缺少有效源码/)
  const unknown=structuredClone(o)
  unknown.out=join(trials,'invalid')
  unknown.teams.B.default.kits[0]='invalid-kit'
  await assert.rejects(rehearse(unknown),/裁判中断/)
  assert.ok(!existsSync(join(unknown.out,'results.json')))
  await assert.rejects(rehearse({...o,workers:1,onProgress(){throw Error('interrupt')}}),/interrupt/)
  const log=[]
  const r=await rehearse({...o,onProgress:(n,k,row)=>log.push([n,k,row.id])})
  assert.equal(r.games,2)
  assert.deepEqual(log,[[2,2,2]])
})

test('所有 252 个排程按 1 秒假人演练，换边、三张积分表及每个录像互相一致',async()=>{
  const o={...options('fake-all'),limit:252,workers:3}
  const r=await rehearse(o)
  assert.equal(r.games,252)
  assert.equal(r.mainMetrics.games,72)
  assert.equal(r.metrics.simulated,252)
  for(const [table,n,games] of [[r.standings,4,36],[r.benchmarks,4,36],[r.all,7,72]]){
    assert.equal(table.length,n)
    for(const t of table){
      assert.equal(t.games,games)
      assert.equal(t.wins+t.losses+t.draws,t.games)
      assert.equal(t.points,t.wins+.5*t.draws)
    }
  }
  assert.equal(r.all.reduce((n,s)=>n+s.points,0),252)
  assert.equal(r.standings.reduce((n,s)=>n+s.points,0),72)
  assert.equal(new Set(r.rows.map(g=>g.replay.path)).size,252)
  for(const row of r.rows){
    const {config:c,ticks}=read(join(o.out,row.replay.path))
    assert.equal(ticks,60)
    assert.equal(c.seed,row.seed)
    assert.equal(c.map,row.map)
    assert.equal(c.roster[0].name,row.blue+'-1')
    assert.equal(c.redRoster[1].name,row.red+'-2')
  }
  assert.deepEqual(read(join(o.out,'results.json')),r)
})
