import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {batch,buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'
import {openPilot,pilotView,readCommand} from '../../tools/raid/pilot.mjs'
import {compare} from '../../tools/raid/train-compare.mjs'

const example=name=>fileURLToPath(new URL('../../examples/raid/'+name+'.js',import.meta.url))
const args=['--team','2','--seed','2401','--games','2','--seconds','55','--pilot1',example('leader'),'--pilot2',example('wing'),
  '--replay','2401','--save','practice.raid.json']
test('R1 练习拒绝不存在的机位、非法配装和越界回放',async()=>{
  await assert.rejects(settings(['--pilot3','unknown.js']),/未启用/)
  await assert.rejects(settings(['--kit1','falcon:heavy:RMMMMMMM']),/配装/)
  await assert.rejects(settings(['--games','1','--replay','2402','--save','out.raid.json']),/replay/)
  await assert.rejects(settings(['--seed','2147483647','--games','2']),/seed/)
  await assert.rejects(settings(['--out','out.json','--save','out.json']),/分开保存/)
  const {config:c}=await settings(['--team','3','--kit3','raven:laser:PPDDFFBB'])
  assert.deepEqual(c.team[2],{jet:'raven',gun:'laser',pack:'PPDDFFBB',missile:'twin'})
})

test('R1 练习只给队友公开数据，脚本无 Node 对象，随机序列可复算，超额中止',async()=>{
  const o={self:{life:93,track:{private:1}},id:1,targetId:0,order:'split',allies:[{id:2,x:50,private:1}]}
  const v=pilotView(o)
  assert.equal(Object.hasOwn(v.self,'track'),false)
  assert.equal(Object.hasOwn(v.allies[0],'private'),false)
  assert.throws(()=>readCommand('{"order":"split"}',{...o,id:2}),/长机/)
  assert.throws(()=>readCommand('{"vector":10}',o),/未知/)
  async function once(seed,src){
    const vm=await openPilot(src,seed,1)
    try{return vm.tick(o)}finally{vm.dispose()}
  }
  const source='function pilot(v){return {thrust:Math.random(),order:v.order,fire:typeof process==="undefined"&&typeof require==="undefined"&&typeof Date==="undefined"}}'
  const a=await once(283,source)
  assert.equal(a.fire,true);assert.equal(a.order,'split')
  assert.deepEqual(await once(283,source),a)
  assert.notEqual((await once(284,source)).thrust,a.thrust)
  await assert.rejects(once(1,'function pilot(v){for(;;){}}'),/超过预算/)
  await assert.rejects(once(1,'async function pilot(){return {}}'),/同步/)
})

test('双程序并行与串行的逐局结算和输入录像一致，录像可回放',async()=>{
  const engine=await buildEngine()
  const a=await batch(await settings([...args,'--workers','1']),undefined,engine)
  const b=await batch(await settings([...args,'--workers','2']),undefined,engine)
  assert.deepEqual(a.report.rows,b.report.rows)
  assert.deepEqual(a.tape,b.tape)
  const edit=structuredClone(b.report)
  edit.rows.reverse()
  assert.equal(compare(a.report,edit).lost.length,0)
  const change=edit.rows[0]
  const key=change.winner==='team'?'lost':'gained'
  change.winner=change.winner==='team'?'boss':'team'
  assert.deepEqual(compare(a.report,edit)[key],[change.seed])
  edit.config.limit++
  assert.throws(()=>compare(a.report,edit),/时限/)
  edit.config.limit--
  change.seed+=10
  assert.throws(()=>compare(a.report,edit),/开局/)
  assert.equal(a.report.timing.gameMs.length,2)
  assert.ok(a.report.timing.gameMs.every(n=>n>0))
  assert.equal(a.tape.format,'AA-R1')
  assert.ok(a.tape.inputs.some(([,id,c])=>id===1&&c.order))
  assert.ok(!JSON.stringify(a.tape).includes('function pilot'))
  const {Projection}=await loadEngine(engine)
  const p=new Projection(JSON.parse(JSON.stringify(a.tape)))
  assert.ok(p.index())
  assert.equal(p.state.tick,a.report.rows[0].ticks)
  assert.equal(p.state.winner,a.report.rows[0].winner)
  for(const row of a.report.rows)for(const plane of row.planes){
    if(plane.id!==0)assert.ok(plane.usage.calls>0)
    for(const tally of [plane.byPart,plane.byWeapon])
      assert.ok(Math.abs(Object.values(tally).reduce((s,v)=>s+v,0)-plane.damage)<.001)
  }
})

test('三机可混用脚本和内置驾驶，短时限按同一规则结算',async()=>{
  const settings3=await settings(['--games','1','--team','3','--pilot2',example('wing'),'--seconds','2','--boss','elite'])
  const {report:{rows:[r],summary}}=await batch(settings3)
  assert.equal(r.ticks,120);assert.equal(r.winner,'boss')
  assert.equal(summary.atLimit,1)
  assert.equal(r.planes[2].usage.calls,20)
  assert.ok(!r.planes[3].usage)
})
