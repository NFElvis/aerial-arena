import test from 'node:test'
import assert from 'node:assert/strict'
import {arenaIds} from '../../src/catalog.ts'
import {flightGuide} from '../../src/raid/flightGuide.ts'
import {pilotView,readCommand} from '../../tools/raid/pilot.mjs'
import {buildEngine,loadEngine,settings,play,practiceRound} from '../../tools/raid/train.mjs'

const options=(...args)=>settings(['--rules','R14',...args.map(String)])
const engine=await loadEngine(await buildEngine())

test('R14 练习入口 · 六图九种编队、三档对手、地图与时限边界',async()=>{
  for(const map of arenaIds)for(const n of [1,2,3])for(const m of [1,2,3]){
    const {config:c}=await options('--map',map,'--team',n,'--red',m,'--seconds',360)
    assert.deepEqual([c.rules,c.team.length,c.rivals.length,c.map,c.limit,c.boss],['R14',n,m,map,21600,'spar'])
  }
  const normal=(await options('--red',1)).config
  assert.equal(normal.map,'coast')
  assert.equal(normal.limit,14400)
  assert.equal((await options()).config.boss,'ace')
  for(const boss of ['ace','elite','spar']){
    const {config:c}=await options('--boss',boss,'--map','coast')
    assert.equal(c.limit,14400)
    assert.equal(c.rivals,undefined)
    assert.equal(engine.createRaid(c).p[1].map,'coast')
  }
  for(const args of [['--red',2,'--seconds',361],['--red',2,'--boss','elite'],['--red',2,'--map','ridge'],
    ['--team',0],['--red',4],['--boss','ace','--seconds',241],['--boss','elite','--map','fjord'],['--redAll','x.js']]){
    await assert.rejects(options(...args))
  }
  await assert.rejects(settings(['--rules','R13']))
  await assert.rejects(settings(['--rules','R12','--red','1','--map','city']))
  assert.equal((await settings([])).config.rules,undefined)
})

test('R14 编程指南单独启用，旧版本不泄露新操作',()=>{
  const text=flightGuide('红 2',false,false,true)
  for(const word of ['红 2','R14 并肩作战','v.id===v.leaderId','v.requests','request:\'help\'','request:\'focus\'','age（秒）','4 求援','5 集火'])assert.ok(text.includes(word),word)
  for(const args of [[],[undefined,true],[undefined,true,true]]){
    assert.doesNotMatch(flightGuide(...args),/leaderId|v\.requests|R14/)
  }
})

test('R14 递补指挥按队内编号，红方物理零号与队友、余烬挑战同样适用',async()=>{
  for(const args of [[],['--red',3]]){
    const {config}=await options('--team',3,...args)
    for(const seats of [ [1,2,3],...(args.length?[[0,4,5]]:[]) ]){
      const s=engine.createRaid(config)
      for(const [i,id] of seats.entries()){
        const view=pilotView(engine.senseRaid(s,id),'R14')
        assert.equal(view.leaderId,i+1)
        assert.equal(view.id,view.leaderId)
        assert.equal(readCommand('{"order":"cover"}',view,'R14').order,'cover')
        if(i<2)assert.throws(()=>readCommand('{"order":"split"}',engine.senseRaid(s,seats[i+1]),'R14'))
        s.p[id].life=0
      }
    }
  }
})

// Run one source in independent QuickJS seats. A pilot can only see requests
// sent by its own teammates on a previous decision, even across a switch.
const probe=`function pilot(v){
  if(v.leaderId!==1||v.remainingTime>v.timeLimit||!v.terrainFan||v.map!==v.self.map)throw Error('战区或队长')
  const ownTarget=v.mode==='raid'?0:v.side==='blue'?4:5
  if(v.time===0&&v.requests.length)throw Error('当前步泄露')
  if(v.time>0){
    if(v.requests.length!==v.allies.length)throw Error('队内收件数')
    for(const m of v.allies){
      const r=v.requests.find(x=>x.from===m.id)
      if(!r||r.age<=0||r.age>v.time||r.targetId!==ownTarget||r.kind!==(m.id===1?'focus':'help'))throw Error('目标或时序')
      if(m.radio?.intent!=='cover'||m.radio.data[0]!==ownTarget)throw Error('电台')
    }
  }
  return {targetId:ownTarget,request:v.id===1?'focus':'help',radio:{intent:'cover',data:[ownTarget]}}
}`

test('R14 公开接口经真实沙盒和录像往返，双向请求与电台并存',async()=>{
  for(const args of [['--red',2,'--map','city'],['--boss','elite']]){
    const {config}=await options('--team',3,'--seconds',1,...args)
    const ids=config.rivals?[0,1,2,3,4]:[1,2,3]
    const pilots=ids.map(id=>({id,source:probe}))
    const {row,tape}=await practiceRound(config,()=>play(engine,config,pilots,true))
    assert.equal(row.events.request,ids.length)
    assert.equal(tape.format,'AA-R14')
    const replay=new engine.Projection(tape)
    assert.ok(replay.index())
    assert.equal(replay.state.winner,row.winner)
    for(const id of ids)assert.equal(row.planes[id].usage.calls,10)
  }
})
