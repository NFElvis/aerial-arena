import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {buildEngine,loadEngine,play,settings} from '../../tools/raid/train.mjs'
import {raidPhysics} from '../../tools/raid/physics-plugin.mjs'

const root=resolve('.')
const engine=await loadEngine(await buildEngine())

async function loadTheater(){
  const stubPlugin={
    name:'r11-theater-node-stub',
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
        export * from './src/raid/emberTheater.ts'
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
      R12_EDITION:'true',R11_EDITION:'true',R10_EDITION:'true',R9_EDITION:'true',R8_EDITION:'true',
      R7_EDITION:'true',R6_EDITION:'true',R5_EDITION:'true'
    }
  })
  return import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].contents).toString('base64'))
}

const th=await loadTheater()

function mkRaid(overrides={}){
  return {
    config:{
      seed:2401,boss:'ace',limit:14400,rules:'R12',
      team:[
        {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
        {jet:'volt',gun:'stream',pack:'MMMMSSLB',missile:'standard'}
      ]
    },
    phase:{index:0,since:0},
    tick:0,
    p:[
      {id:0,life:209,relic:true,duel:true,stage:1,x:0,y:2000,z:0,vx:0,vy:0,vz:-200,yaw:0,pitch:0,bank:0,normalG:2.2,alpha:.08,speed:200},
      {id:1,life:100,x:-400,y:2000,z:600,vx:0,vy:0,vz:-200,yaw:0,pitch:0,bank:0,speed:200},
      {id:2,life:100,x:400,y:2000,z:600,vx:0,vy:0,vz:-200,yaw:0,pitch:0,bank:0,speed:200}
    ],
    target:[1,0,0],
    projectiles:[],
    contacts:[],
    events:[],
    damage:[0,0,0],
    friendly:[0,0,0],
    actions:[{},{},{}],
    winner:null,
    reason:'',
    order:'attack',
    ...overrides
  }
}

test('R12 剧场 · 34 条台词完整性、零旧人名及原创燃命高潮文本校验',()=>{
  const sysKeys=Object.keys(th.SYS_LINES)
  const emberKeys=Object.keys(th.EMBER_LINES)
  assert.equal(sysKeys.length,7)
  assert.equal(emberKeys.length,27)
  const allTexts=[...Object.values(th.SYS_LINES),...Object.values(th.EMBER_LINES)].map(x=>x.text).join('\n')
  for(const banned of ['周衡','林岚','小梁','沈砚','罗桂兰','方穗','折锋','失明','黑了','全黑']){
    assert.equal(allTexts.includes(banned),false,`台词库中不应残留禁词: ${banned}`)
  }
  assert.match(th.EMBER_LINES.p3_final_burn.text,/仪表断了.*心跳.*代码永远算不出.*最后一回合/)
})

test('R12 剧场 · 非 R12 版本与普通编队战彻底零污染静默',()=>{
  const t=new th.EmberTheater()
  const r10=mkRaid({tick:40,config:{seed:2401,boss:'ace',limit:14400,rules:'R10',team:[{jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'}]}})
  t.step(r10)
  assert.equal(t.state(r10).active,false)
  assert.equal(t.state(r10).line,null)
  assert.equal(t.consumeCue(),undefined)

  const battle=mkRaid({
    tick:40,
    network:{lines:[]},
    sides:[0,1,1],
    p:[
      {id:0,life:100,x:0,y:2000,z:0,vx:0,vy:0,vz:-200,yaw:0,pitch:0,bank:0,normalG:2,alpha:.05,speed:200},
      {id:1,life:100,x:400,y:2000,z:0,vx:0,vy:0,vz:-200,yaw:0,pitch:0,bank:0,speed:200},
      {id:2,life:100,x:-400,y:2000,z:0,vx:0,vy:0,vz:-200,yaw:0,pitch:0,bank:0,speed:200}
    ]
  })
  t.step(battle)
  assert.equal(t.state(battle).active,false)
  assert.equal(t.consumeCue(),undefined)
})

test('R12 剧场 · 全流程触发：读心点名、破招偏移、友伤爆笑、拆件双句、三幕燃命与胜负双分支',()=>{
  const t=new th.EmberTheater()
  const drain=()=>{const out=[];let c;while((c=t.consumeCue()))out.push(c);return out}

  // 1. 开场双机
  const sOpen=mkRaid({tick:35})
  t.step(sOpen)
  let st=t.state(sOpen)
  assert.equal(st.active,true)
  assert.equal(st.line?.id,'open_squad')
  assert.equal(st.vitals.pattern,'idle')
  assert.equal(drain().at(-1)?.id,'open_squad')

  // 2. 跳过常规冷却后触发读心点名（左方向 repeats=2）
  const sRead=mkRaid({
    tick:400,
    phase:{index:0,since:0,pursuit:{contacts:{1:{tick:396,heading:0,arc:0,steady:0,breakAt:396,direction:-1,repeats:2,threat:.6}}}}
  })
  t.step(sRead)
  st=t.state(sRead)
  assert.equal(st.vitals.pattern,'locked')
  assert.equal(st.line?.id,'read_turn')
  assert.match(st.line.text,/向左压坡拉起/)
  drain()

  // 3. 反方向打乱 + 连续交叉命中破除读心
  const sBreak=mkRaid({
    tick:420,
    phase:{index:1,since:420,pursuit:{contacts:{1:{tick:418,heading:0,arc:0,steady:0,breakAt:418,direction:1,repeats:1,threat:.8}}}},
    events:[{tick:420,type:'flank',actor:1,target:0,value:92,detail:'92°'}]
  })
  sBreak.p[0].stage=2
  t.step(sBreak)
  st=t.state(sBreak)
  assert.equal(st.vitals.pattern,'broken')
  assert.equal(st.line?.id,'read_broken')
  drain()

  // 4. 友军误伤嘲讽（P1 优先级覆盖或冷却后立刻播）
  const sFF=mkRaid({
    tick:720,
    phase:{index:1,since:420},
    events:[{tick:720,type:'hit',actor:1,target:2,value:4,detail:'机身'}]
  })
  sFF.p[0].stage=2
  t.step(sFF)
  assert.equal(t.state(sFF).line?.id,'punish_ff')
  drain()

  // 5. 强断蓄力拯救队友
  const sInt=mkRaid({
    tick:900,
    phase:{index:1,since:420},
    events:[{tick:900,type:'burst',actor:2,target:0,weapon:'interrupt',detail:'协同打断·贯星'}]
  })
  sInt.p[0].stage=2
  t.step(sInt)
  assert.equal(t.state(sInt).line?.id,'praise_interrupt')
  drain()

  // 6. 拆毁雷达触发 SYS -> 间隔 0.35s(21 ticks) -> 余烬回应
  const sMod=mkRaid({
    tick:1100,
    phase:{index:1,since:420},
    events:[{tick:1100,type:'module',actor:1,target:0,weapon:'radar',detail:'测距雷达失效'}]
  })
  sMod.p[0].stage=2
  t.step(sMod)
  assert.equal(t.state(sMod).line?.id,'sys_radar')
  assert.equal(drain()[0]?.speaker,'sys')
  const pairTick=1100+th.SYS_LINES.sys_radar.durationTicks+21
  const sModFollow=mkRaid({tick:pairTick,phase:{index:1,since:420}})
  sModFollow.p[0].stage=2
  t.step(sModFollow)
  assert.equal(t.state(sModFollow).line?.id,'mod_radar')
  drain()

  // 7. 进入第三幕：LIMITER OFF + Beat Drop + ECG 心电激活
  const sP3=mkRaid({tick:1400,phase:{index:2,since:1400}})
  sP3.p[0].stage=3;sP3.p[0].normalG=14.7;sP3.p[0].tactics={mode:13}
  t.step(sP3)
  st=t.state(sP3)
  assert.equal(st.vitals.limiterOff,true)
  assert.equal(st.vitals.superG,true)
  assert.ok(st.vitals.gLoad===14.7&&st.vitals.bpm>=148)
  assert.equal(st.line?.id,'sys_limiter')
  const p3Cues=drain()
  assert.equal(p3Cues.some(c=>c.limiter&&c.beatdrop),true)

  const sP3Follow=mkRaid({tick:1400+th.SYS_LINES.sys_limiter.durationTicks+21,phase:{index:2,since:1400}})
  sP3Follow.p[0].stage=3
  t.step(sP3Follow)
  assert.equal(t.state(sP3Follow).line?.id,'phase3_enter')
  drain()

  // 8. 残血 < 18% 原创燃命高潮（覆盖普通句）
  const sCrit=mkRaid({tick:1700,phase:{index:2,since:1400}})
  sCrit.p[0].stage=3;sCrit.p[0].life=32
  t.step(sCrit)
  assert.equal(t.state(sCrit).line?.id,'sys_crit')
  assert.equal(t.state(sCrit).vitals.vitalWarn,3)
  const sBurn=mkRaid({tick:1700+th.SYS_LINES.sys_crit.durationTicks+21,phase:{index:2,since:1400}})
  sBurn.p[0].stage=3;sBurn.p[0].life=30
  t.step(sBurn)
  assert.equal(t.state(sBurn).line?.id,'p3_final_burn')

  // 9. 击落全胜 & 击落战损 & 击落后 ECG 0.8s 归平
  const sWin=mkRaid({tick:2100,phase:{index:2,since:1400},winner:'team'})
  sWin.p[0].stage=3;sWin.p[0].life=0
  t.step(sWin)
  assert.equal(t.state(sWin,0).line?.id,'end_win_full')
  assert.equal(t.state(sWin,0).vitals.flatline,false)
  assert.equal(t.state(sWin,0.9).vitals.flatline,true)
  assert.equal(t.state(sWin,0.9).vitals.bpm,0)

  // 10. 败北双分支验证：速败 vs 三幕惜败
  const tEarly=new th.EmberTheater()
  const sLose1=mkRaid({tick:500,phase:{index:1,since:300},winner:'boss'})
  sLose1.p[1].life=0;sLose1.p[2].life=0
  tEarly.step(sLose1)
  assert.equal(tEarly.state(sLose1).line?.id,'end_lose_early')

  const tLate=new th.EmberTheater()
  const sPhase3Only=mkRaid({tick:1400,phase:{index:2,since:1400}})
  sPhase3Only.p[0].stage=3
  tLate.step(sPhase3Only)
  const sLose3=mkRaid({tick:1900,phase:{index:2,since:1400},winner:'boss'})
  sLose3.p[0].stage=3;sLose3.p[1].life=0;sLose3.p[2].life=0
  tLate.step(sLose3)
  assert.equal(tLate.state(sLose3).line?.id,'end_lose_p3')
})

test('R12 剧场 · 赛评精简模式过滤与倒带 reset 幂等，且底层物理零扰动',async()=>{
  const tc=new th.EmberTheater()
  tc.mode='compact'
  const sOpen=mkRaid({tick:35})
  tc.step(sOpen)
  assert.equal(tc.state(sOpen).line,null,'精简模式应跳过开场寒暄')
  const sFF=mkRaid({tick:500,events:[{tick:500,type:'hit',actor:1,target:2,value:4,detail:'机身'}]})
  tc.step(sFF)
  assert.equal(tc.state(sFF).line?.id,'punish_ff','精简模式应保留友军误伤等高光句')
  // 倒带时间（tick 回退）自动 reset
  tc.step(mkRaid({tick:10}))
  assert.equal(tc.state(mkRaid({tick:10})).line,null)

  // R12 确定性仿真重放一致性检验
  const {config,pilots}=await settings([
    '--rules','R12','--boss','ace','--team','2','--seed','2401',
    '--kit1','falcon:classic:MMMMSSLB','--kit2','volt:stream:MMMMSSLB',
    '--pilot1','examples/raid/coop-pair.js','--pilot2','examples/raid/coop-pair.js'
  ])
  const runA=await play(engine,config,pilots,true)
  const runB=await play(engine,config,pilots,true)
  assert.equal(runA.tape.format,'AA-R12')
  assert.equal(runA.tape.signature,runB.tape.signature)
})
