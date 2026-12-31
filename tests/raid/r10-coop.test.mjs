import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import vm from 'node:vm'
import {build} from 'esbuild'
import {settings,buildEngine,loadEngine,play} from '../../tools/raid/train.mjs'
import {openPilot,pilotView,readCommand} from '../../tools/raid/pilot.mjs'
import {raidPhysics} from '../../tools/raid/physics-plugin.mjs'

const root=resolve('.')
const engine=await loadEngine(await buildEngine())

async function bundleBrowserSandbox(){
  const stubPlugin={
    name:'browser-sandbox-test',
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
        export {openBrowserPilot,validatePilotSource} from './src/raid/browserPilot.ts'
        export {createRaid,stepRaid,senseRaid} from './src/raid/sim.ts'
        export {Recorder,Projection} from './src/raid/tape.ts'
        export {rookiePilot} from './src/raid/rookiePilot.ts'
        export {trace} from './src/raid/hitProfile.ts'
        export {capturePose} from './src/projectiles.ts'
        export {Vector3} from 'three'
      `
    },
    plugins:[stubPlugin,raidPhysics],
    bundle:true,
    platform:'browser',
    format:'iife',
    globalName:'__R10BrowserBundle',
    target:'es2022',
    write:false
  })
  const sandbox={
    console,WebAssembly,Uint8Array,Int32Array,Float64Array,ArrayBuffer,DataView,
    TextDecoder,TextEncoder,atob,btoa,performance,URL,setTimeout,clearTimeout,structuredClone,
    Math,JSON,Object,Array,Error,Map,Set,Promise,Symbol,Number,String,Boolean,RegExp,Date
  }
  sandbox.globalThis=sandbox
  sandbox.window=sandbox
  sandbox.self=sandbox
  vm.runInNewContext(r.outputFiles[0].text,sandbox)
  return sandbox.__R10BrowserBundle
}

const browserApi=await bundleBrowserSandbox()

test('R10 · 兼容校验：R1–R9 观察字段零新增，非 R10 拒绝 radio',()=>{
  const s=engine.createRaid({seed:2401,boss:'ace',limit:14400,rules:'R9',team:[
    {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
    {jet:'volt',gun:'stream',pack:'MMMMSSLB',missile:'standard'}
  ]})
  const v9=pilotView(engine.senseRaid(s,1),'R9')
  assert.equal(v9.allySight,undefined)
  assert.equal(v9.enemies,undefined)
  assert.equal(v9.boss,undefined)
  assert.equal(v9.subsystems,undefined)
  assert.equal(v9.allies[0].underThreat,undefined)
  assert.throws(()=>readCommand('{"right":0,"radio":{"intent":"engage"}}',engine.senseRaid(s,1),'R9'),/radio/)
})

test('R10 · 双向 radio 校验：正常解析、非法字段拦截与事件/哈希写入',()=>{
  const s=engine.createRaid({seed:2401,boss:'ace',limit:14400,rules:'R10',team:[
    {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
    {jet:'volt',gun:'stream',pack:'MMMMSSLB',missile:'standard'}
  ]})
  const view=engine.senseRaid(s,2)
  const cmd=readCommand(JSON.stringify({
    right:0.2,up:-0.1,thrust:0.8,
    radio:{intent:'flank',focus:'radar',data:[120,0.5],tag:'切右翼拆雷达'}
  }),view,'R10')
  assert.equal(cmd.radio.intent,'flank')
  assert.equal(cmd.radio.focus,'radar')
  assert.deepEqual(cmd.radio.data,[120,0.5])
  assert.equal(cmd.radio.tag,'切右翼拆雷达')

  assert.throws(()=>readCommand('{"radio":{"intent":"hack"}}',view,'R10'))
  assert.throws(()=>readCommand('{"radio":{"intent":"engage","data":[1,2,3,4,5]}}',view,'R10'))
  assert.throws(()=>readCommand('{"radio":{"intent":"engage","tag":"这个标语超过了十二个字上限"}}',view,'R10'))

  engine.stepRaid(s,[undefined,{right:0,up:0,thrust:0.5},{right:0,up:0,thrust:0.5,radio:cmd.radio}])
  assert.equal(s.comms[2].intent,'flank')
  assert.ok(s.events.some(e=>e.type==='radio'&&e.actor===2&&e.detail==='切右翼拆雷达'))
  const nextView=pilotView(engine.senseRaid(s,1),'R10')
  assert.equal(nextView.allies[0].radio.tag,'切右翼拆雷达')
  assert.equal(typeof nextView.allies[0].flares,'number')
  assert.equal(typeof nextView.allies[0].underThreat,'boolean')
})

test('R10 · 数据链共享视野 allySight 与 Boss 子系统公开态边界',()=>{
  const s=engine.createRaid({seed:2401,boss:'ace',limit:14400,rules:'R10',team:[
    {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
    {jet:'volt',gun:'stream',pack:'MMMMSSLB',missile:'standard'}
  ]})
  // 将 Boss 与 2 号机置于高空清晰互视范围内，将 1 号机置于超视距（> 8000m）模拟单机失视
  Object.assign(s.p[0],{x:0,y:2800,z:-1500,vx:0,vy:0,vz:180,speed:180,yaw:Math.PI,pitch:0,bank:0,clouded:false})
  Object.assign(s.p[2],{x:500,y:2800,z:-600,vx:0,vy:0,vz:-180,speed:180,yaw:0,pitch:0,bank:0,clouded:false})
  Object.assign(s.p[1],{x:0,y:2800,z:7800,vx:0,vy:0,vz:-180,speed:180,yaw:0,pitch:0,bank:0,clouded:false})
  s.p[0].vent=90
  s.p[0].modules.radar.disabled=true
  engine.stepRaid(s,[undefined,{right:0,up:0,thrust:.5},{right:0,up:0,thrust:.5}])

  const v1=pilotView(engine.senseRaid(s,1),'R10')
  assert.equal(v1.visible,false)
  assert.equal(v1.enemies[0].visible,false)
  assert.equal(v1.enemies[0].x,undefined)
  assert.equal(v1.subsystems,undefined)
  assert.ok(v1.allySight&&v1.allySight.from===2)

  // 2 号机可见时可看到 subsystems 且正确反映雷达失效与发动机暴露
  const v2=pilotView(engine.senseRaid(s,2),'R10')
  assert.equal(v2.visible,true)
  assert.equal(v2.boss.modules.radar,'disabled')
  assert.ok(v2.boss.ventTicks>0)
  const radarSub=v2.subsystems.find(x=>x.id==='radar')
  const engSub=v2.subsystems.find(x=>x.id==='engine')
  assert.equal(radarSub.intact,false)
  assert.equal(engSub.exposed,true)

  // 两机均失去视线时 allySight 不得存在
  Object.assign(s.p[2],{x:0,y:2800,z:8200})
  engine.stepRaid(s,[undefined,{right:0,up:0,thrust:.5},{right:0,up:0,thrust:.5}])
  const v1Blind=pilotView(engine.senseRaid(s,1),'R10')
  assert.equal(v1Blind.allySight,undefined)
})

test('R10 · 浏览器 QuickJS 沙盒与 Node 正式裁判 100% 逐帧同构一致',async()=>{
  const coopCode=await readFile(resolve(root,'examples/raid/coop-pair.js'),'utf8')
  const {config,pilots}=await settings([
    '--rules','R10','--boss','ace','--team','2','--seed','2401',
    '--kit1','falcon:classic:MMMMSSLB','--kit2','volt:stream:MMMMSSLB',
    '--pilot1','examples/raid/coop-pair.js','--pilot2','examples/raid/coop-pair.js'
  ])
  config.roster=[{name:'AI·长机'},{name:'AI·僚机'}]

  // 1. Node 裁判端跑完一局
  const nodeRun=await play(engine,config,pilots,true)

  // 2. 浏览器 QuickJS bundle 跑完全同开局
  const bs=browserApi.createRaid(config)
  const rec=new browserApi.Recorder(config)
  const vm1=await browserApi.openBrowserPilot(coopCode,config.seed,1,'R10')
  const vm2=await browserApi.openBrowserPilot(coopCode,config.seed,2,'R10')
  try{
    const held=[undefined,undefined,undefined]
    while(bs.winner===null&&bs.tick<config.limit){
      if(bs.tick%6===0){
        held[1]=bs.p[1].life>0?vm1.tick(browserApi.senseRaid(bs,1)):undefined
        held[2]=bs.p[2].life>0?vm2.tick(browserApi.senseRaid(bs,2)):undefined
      }
      browserApi.stepRaid(bs,held)
      rec.append(bs)
    }
  }finally{
    vm1.dispose();vm2.dispose()
  }
  const browserTape=rec.finish(bs)

  assert.equal(browserTape.format,'AA-R10')
  assert.equal(browserTape.ticks,nodeRun.tape.ticks)
  assert.equal(bs.winner,nodeRun.row.winner)
  assert.equal(browserTape.signature,nodeRun.tape.signature)

  // 校验 AA-R10 录像可通过完整 Projection 复算
  const proj=new engine.Projection(browserTape)
  assert.ok(proj.index())
  assert.equal(proj.state.winner,nodeRun.row.winner)
})

test('R10 · 浏览器沙盒异常与死循环熔断、初训僚机运行校验',async()=>{
  const cfg={seed:2401,boss:'ace',limit:600,rules:'R10',team:[
    {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
    {jet:'volt',gun:'stream',pack:'MMMMSSLB',missile:'standard'}
  ]}
  const loopRes=await browserApi.validatePilotSource('function pilot(v){while(true){} return {}}',cfg,2)
  assert.equal(loopRes.ok,false)
  assert.match(loopRes.error,/预算|超时/)

  const syntaxRes=await browserApi.validatePilotSource('function pilot(v){ return ??? }',cfg,2)
  assert.equal(syntaxRes.ok,false)

  const okRes=await browserApi.validatePilotSource('function pilot(v){return {thrust:0.8,radio:{intent:"cover",tag:"测试就绪"}}}',cfg,2)
  assert.equal(okRes.ok,true)
  assert.equal(okRes.sampleAction.radio.tag,'测试就绪')

  // 初训僚机跑 300 步并能正常录制与复算
  const s=browserApi.createRaid({...cfg,roster:[{name:'玩家'},{name:'初训僚机'}]})
  const rec=new browserApi.Recorder(s.config)
  let held=[undefined,{thrust:0.7},{thrust:0.7}]
  for(let k=0;k<300&&s.winner===null;k++){
    if(k%6===0){
      held[2]=s.p[2].life>0?browserApi.rookiePilot(browserApi.senseRaid(s,2),'R10'):undefined
    }
    browserApi.stepRaid(s,held)
    rec.append(s)
  }
  const tape=rec.finish(s)
  const proj=new browserApi.Projection(tape)
  assert.ok(proj.index())
  assert.ok(proj.events.some(e=>e.type==='radio'&&e.actor===2))

  // Node openPilot 同样按 R10 正常熔断死循环
  await assert.rejects(async()=>{
    const vmNode=await openPilot('function pilot(v){while(true){} return {}}',2401,2,'R10')
    try{vmNode.tick(engine.senseRaid(s,2))}finally{vmNode.dispose()}
  },/预算|超时/)
})

test('R10 · 子系统坐标与 XF-01 真实物理碰撞体对齐（含掠翼展开/收拢）',()=>{
  const cfg={seed:2401,boss:'ace',limit:14400,rules:'R10',team:[
    {jet:'falcon',gun:'classic',pack:'MMMMSSLB',missile:'standard'},
    {jet:'volt',gun:'stream',pack:'MMMMSSLB',missile:'standard'}
  ]}
  const V=browserApi.Vector3
  for(const sweep of [0,1]){
    for(const side of [-1,1]){
      const sFront=browserApi.createRaid(cfg)
      const bF=sFront.p[0],pF=sFront.p[1]
      bF.x=0;bF.y=1400;bF.z=0;bF.yaw=0;bF.pitch=0;bF.bank=0;bF.spin=0;bF.sweep=sweep
      pF.x=side*160;pF.y=1420;pF.z=-140
      browserApi.stepRaid(sFront,[undefined,{thrust:0.6},{thrust:0.6}])
      bF.x=0;bF.y=1400;bF.z=0;bF.yaw=0;bF.pitch=0;bF.bank=0;bF.spin=0;bF.sweep=sweep
      pF.x=side*160;pF.y=1420;pF.z=-140
      const frontView=browserApi.senseRaid(sFront,1)
      assert.equal(frontView.visible,true)
      const radar=frontView.subsystems.find(x=>x.id==='radar')
      assert.ok(radar)
      const poseF=browserApi.capturePose(bF)
      const oF=new V(pF.x,pF.y,pF.z),dirF=new V(radar.x-pF.x,radar.y-pF.y,radar.z-pF.z).normalize()
      const hRadar=browserApi.trace(bF,oF,oF.clone().addScaledVector(dirF,500),poseF,poseF,0.045)
      assert.equal(hRadar.hit,'body')
      assert.ok(hRadar.lz<-5,`radar lz=${hRadar.lz}`)

      const sRear=browserApi.createRaid(cfg)
      const bR=sRear.p[0],pR=sRear.p[1]
      bR.x=0;bR.y=1400;bR.z=0;bR.yaw=0;bR.pitch=0;bR.bank=0;bR.spin=0;bR.sweep=sweep
      pR.x=side*160;pR.y=1430;pR.z=180
      browserApi.stepRaid(sRear,[undefined,{thrust:0.6},{thrust:0.6}])
      bR.x=0;bR.y=1400;bR.z=0;bR.yaw=0;bR.pitch=0;bR.bank=0;bR.spin=0;bR.sweep=sweep
      pR.x=side*160;pR.y=1430;pR.z=180
      const rearView=browserApi.senseRaid(sRear,1)
      assert.equal(rearView.visible,true)
      const poseR=browserApi.capturePose(bR)
      const oR=new V(pR.x,pR.y,pR.z)

      const eng=rearView.subsystems.find(x=>x.id==='engine')
      const vec=rearView.subsystems.find(x=>x.id==='vector')
      const ctl=rearView.subsystems.find(x=>x.id==='control')
      assert.ok(eng&&vec&&ctl)

      const hEng=browserApi.trace(bR,oR,oR.clone().addScaledVector(new V(eng.x-pR.x,eng.y-pR.y,eng.z-pR.z).normalize(),500),poseR,poseR,0.045)
      assert.equal(hEng.hit,'body',`sweep=${sweep} side=${side} eng hit=${hEng.hit}`)
      assert.equal(hEng.powerBay,true,`sweep=${sweep} side=${side} eng powerBay=${hEng.powerBay}`)

      const hVec=browserApi.trace(bR,oR,oR.clone().addScaledVector(new V(vec.x-pR.x,vec.y-pR.y,vec.z-pR.z).normalize(),500),poseR,poseR,0.045)
      assert.equal(hVec.hit,'body',`sweep=${sweep} side=${side} vec hit=${hVec.hit}`)
      assert.equal(hVec.powerBay,true,`sweep=${sweep} side=${side} vec powerBay=${hVec.powerBay}`)

      const hCtl=browserApi.trace(bR,oR,oR.clone().addScaledVector(new V(ctl.x-pR.x,ctl.y-pR.y,ctl.z-pR.z).normalize(),500),poseR,poseR,0.045)
      assert.equal(hCtl.hit,'tail',`sweep=${sweep} side=${side} ctl hit=${hCtl.hit}`)
    }
  }
})
