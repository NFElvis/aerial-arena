import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {buildEngine,loadEngine,play,settings} from '../../tools/raid/train.mjs'
import {raidPhysics} from '../../tools/raid/physics-plugin.mjs'

const root=resolve('.')
const engine=await loadEngine(await buildEngine())

async function loadUiHelpers(){
  const stubPlugin={
    name:'m3-node-stub',
    setup(b){
      b.onResolve({filter:/^(fs|path|crypto|module|url|worker_threads)$/},args=>({path:args.path,namespace:'node-stub'}))
      b.onLoad({filter:/.*/,namespace:'node-stub'},()=>({contents:'export default {};',loader:'js'}))
    }
  }
  const r=await build({
    absWorkingDir:root,
    stdin:{
      resolveDir:root,
      loader:'ts',
      contents:`
        export {classifyHitFeedback} from './src/raid/hud.ts'
        export {tacticalRelay} from './src/raid/theater.ts'
        export {closing} from './src/raid/briefing.ts'
      `
    },
    plugins:[stubPlugin,raidPhysics],
    bundle:true,
    platform:'neutral',
    mainFields:['module','main'],
    format:'esm',
    target:'es2022',
    write:false,
    define:{
      R10_EDITION:'true',R9_EDITION:'true',R8_EDITION:'true',
      R7_EDITION:'true',R6_EDITION:'true',R5_EDITION:'true'
    }
  })
  return import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].contents).toString('base64'))
}

const ui=await loadUiHelpers()

function stubRaid(overrides={}){
  return {
    config:{seed:2401,boss:'elite',limit:14400,rules:'R10',team:[
      {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
      {jet:'volt',gun:'stream',pack:'MMMMSSLB',missile:'standard'}
    ]},
    tick:120,
    p:[
      {id:0,life:200,relic:true,vent:0},
      {id:1,life:100},
      {id:2,life:100}
    ],
    events:[],
    winner:null,
    reason:'',
    ...overrides
  }
}

test('R10 · 4 级命中反馈分级 classifyHitFeedback（0/1/2/3/4 级全覆盖）',()=>{
  assert.equal(ui.classifyHitFeedback(stubRaid(),1).tier,0)

  const t1=ui.classifyHitFeedback(stubRaid({
    events:[{tick:120,type:'hit',actor:1,target:0,value:2,detail:'机翼'}]
  }),1)
  assert.equal(t1.tier,1)

  const t2Flank=ui.classifyHitFeedback(stubRaid({
    events:[{tick:120,type:'flank',actor:1,target:0,value:92,detail:'92°'}]
  }),1)
  assert.equal(t2Flank.tier,2)
  assert.match(t2Flank.tag,/侧翼压制.*92°/)

  const t2Vent=ui.classifyHitFeedback(stubRaid({
    p:[{id:0,life:180,relic:true,vent:40},{id:1,life:100},{id:2,life:100}],
    events:[{tick:120,type:'hit',actor:1,target:0,value:3,detail:'发动机'}]
  }),1)
  assert.equal(t2Vent.tier,2)
  assert.equal(t2Vent.tag,'散热核心直击')

  const t2Heavy=ui.classifyHitFeedback(stubRaid({
    events:[{tick:120,type:'hit',actor:1,target:0,value:8,detail:'机身'}]
  }),1)
  assert.equal(t2Heavy.tier,2)
  assert.equal(t2Heavy.tag,'重火力命中')

  const t3Mod=ui.classifyHitFeedback(stubRaid({
    events:[
      {tick:120,type:'hit',actor:1,target:0,value:10,detail:'机身'},
      {tick:120,type:'module',actor:0,target:0,weapon:'radar',detail:'测距雷达失效'}
    ]
  }),1)
  assert.equal(t3Mod.tier,3)
  assert.match(t3Mod.tag,/模块摧毁/)

  const t3Int=ui.classifyHitFeedback(stubRaid({
    events:[{tick:120,type:'burst',actor:2,target:0,weapon:'interrupt',detail:'协同打断·贯星'}]
  }),1)
  assert.equal(t3Int.tier,3)
  assert.equal(t3Int.tag,'协同打断·贯星')

  const t4Kill=ui.classifyHitFeedback(stubRaid({
    events:[
      {tick:120,type:'module',actor:0,target:0,weapon:'vector',detail:'喷口作动器失效'},
      {tick:120,type:'kill',actor:1,target:0}
    ]
  }),1)
  assert.equal(t4Kill.tier,4)
  assert.equal(t4Kill.tag,'目标击落')
})

test('R10 · 塔台危机联动 tacticalRelay 全事件识别与 R9 零干扰隔离',()=>{
  const r9=stubRaid({
    config:{seed:2401,boss:'elite',limit:14400,rules:'R9',team:[
      {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
      {jet:'volt',gun:'stream',pack:'MMMMSSLB',missile:'standard'}
    ]},
    events:[{tick:120,type:'module',actor:0,target:0,weapon:'radar',detail:'测距雷达失效'}]
  })
  assert.equal(ui.tacticalRelay(r9,1),null)

  assert.match(ui.tacticalRelay(stubRaid({
    events:[{tick:120,type:'burst',actor:2,target:0,weapon:'interrupt',detail:'协同打断·贯星'}]
  }),1).message,/集火强断/)

  assert.match(ui.tacticalRelay(stubRaid({
    events:[{tick:120,type:'module',actor:0,target:0,weapon:'radar'}]
  }),1).message,/雷达已毁/)

  assert.match(ui.tacticalRelay(stubRaid({
    events:[{tick:120,type:'module',actor:0,target:0,weapon:'vector'}]
  }),1).message,/矢量喷口瘫痪/)

  assert.match(ui.tacticalRelay(stubRaid({
    events:[{tick:120,type:'module',actor:0,target:0,weapon:'control'}]
  }),1).message,/尾舵损毁/)

  assert.match(ui.tacticalRelay(stubRaid({
    events:[{tick:120,type:'warning',actor:0,target:2,weapon:'lance',value:64}]
  }),1).message,/友机遭贯星锁线/)

  assert.equal(ui.tacticalRelay(stubRaid({
    events:[{tick:120,type:'warning',actor:0,target:1,weapon:'lance',value:64}]
  }),1),null)
})

test('R10 · 战后文学收束 closing 覆盖全部 5 类结局并保留 R5/R9 不变',()=>{
  const r9Win=stubRaid({
    config:{seed:2401,boss:'elite',limit:14400,rules:'R9',team:[]},
    winner:'team'
  })
  assert.match(ui.closing(r9Win),/余烬已被击落/)

  const r5Win=stubRaid({
    config:{seed:2401,boss:'ace',limit:9000,rules:'R5',team:[]},
    winner:'team'
  })
  assert.match(ui.closing(r5Win),/第七课/)

  const baseEvents=[
    {tick:100,type:'flank',actor:1,target:0,value:85},
    {tick:200,type:'module',actor:0,target:0,weapon:'radar'},
    {tick:300,type:'burst',actor:2,target:0,weapon:'interrupt'}
  ]

  const r10Full=ui.closing(stubRaid({winner:'team',events:baseEvents}))
  assert.match(r10Full,/双机协同完成/)
  assert.match(r10Full,/协同战果：侧翼交叉压制 1 次 · 拆毁要害部件 1 处 · 协同打断蓄力 1 次/)

  const r10Sacrifice=ui.closing(stubRaid({
    winner:'team',
    p:[{id:0,life:0,relic:true},{id:1,life:42},{id:2,life:0}]
  }))
  assert.match(r10Sacrifice,/学会看彼此的航线/)

  const r10Draw=ui.closing(stubRaid({
    winner:'draw',
    p:[{id:0,life:0,relic:true},{id:1,life:0},{id:2,life:0}]
  }))
  assert.match(r10Draw,/谁也没有独活/)

  const r10Timeout=ui.closing(stubRaid({
    winner:'boss',
    p:[{id:0,life:88,relic:true},{id:1,life:51},{id:2,life:0}]
  }))
  assert.match(r10Timeout,/脱离拦截空域/)

  const r10Wipe=ui.closing(stubRaid({
    winner:'boss',
    p:[{id:0,life:120,relic:true},{id:1,life:0},{id:2,life:0}]
  }))
  assert.match(r10Wipe,/AI 僚机工坊/)
})

test('R10 · M3 全程零物理扰动与同开局确定性一致校验',async()=>{
  const {config,pilots}=await settings([
    '--rules','R10','--boss','ace','--team','2','--seed','2401',
    '--kit1','falcon:classic:MMMMSSLB','--kit2','volt:stream:MMMMSSLB',
    '--pilot1','examples/raid/coop-pair.js','--pilot2','examples/raid/coop-pair.js'
  ])
  const runA=await play(engine,config,pilots,true)
  const runB=await play(engine,config,pilots,true)
  assert.equal(runA.tape.format,'AA-R10')
  assert.equal(runA.tape.signature,runB.tape.signature)
  assert.equal(runA.row.winner,runB.row.winner)
  const proj=new engine.Projection(runA.tape)
  assert.ok(proj.index())
  assert.equal(proj.state.winner,runA.row.winner)
})
