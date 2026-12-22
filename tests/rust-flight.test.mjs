import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {portable,root,localKernel,loadLocalBundle} from '../tools/engine/artifact.mjs'
import {acceleration} from '../tools/engine/plugin.mjs'
import {ground,crossing,beacon,landscapes} from '../src/terrain.ts'
import {skyline,aboveSkyline} from '../tools/invite/trial-terrain.mjs'
import {peakSteps} from '../src/pillars.ts'
import {advanceFlight} from '../src/aero.ts'
import {cloudClarity,climateBands} from '../src/weather.ts'
import {openView,sense,step} from '../src/core.ts'
import {contestView} from '../src/contestView.ts'
import {arenaIds} from '../src/catalog.ts'
import {jetIds} from '../src/fleet.ts'
import {start} from '../tools/invite/physics.mjs'

const dir=mkdtempSync(join(tmpdir(),'flight-abi-'))
test.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
const require=createRequire(import.meta.url)
const native=process.env.AA_TEST_NATIVE==='1'?localKernel():null
const code=`
  export {backend} from './tools/engine/runtime.mjs'
  export {advanceFlight} from './tools/engine/flight.mjs'
  export {openView} from './tools/engine/visibility.mjs'
  export {cloudClarity} from './tools/engine/weather.mjs'
  export {ground} from './tools/engine/terrain.mjs'
  export {sense,step} from './src/core.ts'
  export {contestView} from './src/contestView.ts'
`
async function compile(name,options){
  const {outputFiles}=await build({stdin:{contents:code,resolveDir:root},platform:'node',target:'node24',format:'cjs',
    bundle:true,minify:true,write:false,plugins:[acceleration(options)]})
  if(options.dir)return loadLocalBundle(options,outputFiles[0].contents)
  const file=join(dir,name+'.cjs')
  writeFileSync(file,outputFiles[0].contents)
  return require(file)
}
const {wasm}=portable()
const impl=await compile('candidate',{wasm})
const engines=[impl]
if(native)engines.push(await compile('host',native))

function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
test('内核可在单文件中加载，缺少原生库时回退 Wasm，不支持 Wasm 时仍可按 JS 运行',async()=>{
  assert.equal(impl.backend,'wasm')
  if(native){
    assert.equal(engines[1].backend,'native')
    const run=require(join(native.dir,'arena-flight.node'))
    const detached=new Float64Array(1024)
    structuredClone(detached,{transfer:[detached.buffer]})
    for(const input of [new Uint8Array(1024),new Float64Array(12),new Float64Array(new SharedArrayBuffer(8192)),detached]){
      assert.throws(()=>run(input),TypeError)
    }
  }
  const fallback=await compile('bad-native',{wasm,native:Buffer.of(1)})
  assert.equal(fallback.backend,'wasm')
  const js=await compile('fallback',{wasm:Buffer.of(0)})
  assert.equal(js.backend,'js')
  for(const map of arenaIds){
    const state=start({map,seed:42})
    const another=structuredClone(state)
    for(let i=0;i<25;i++){
      const actions=[{right:.4},{up:.15}]
      js.step(another,actions)
      step(state,actions)
    }
    assert.deepEqual(another,state)
  }
})

test('两次半步的刚体积分逐字段相等，覆盖五机型、受损、失速、滚转、垂直和指向飞行',()=>{
  const rng=random(98171),axis=()=>rng()*2-1
  for(let j=0;j<40;j++){
    const a=start({seed:j+1,blue:{jet:jetIds[j%jetIds.length]}}).p[0]
    Object.assign(a,{engine:rng(),port:rng(),starboard:rng(),wing:rng(),tail:rng(),hull:rng(),
      bank:axis()*Math.PI,pitch:j%5?axis()*1.5:Math.PI/2,surge:rng(),throttle:axis(),
      y:axis()*12500,manual:j%3===0,mouseAim:j%4===0,postBreakArc:j%2?null:0})
    for(let i=0;i<120;i++){
      const c={right:axis(),up:axis(),direct:j%3===0,level:j%7===0,bank:i<30?0:axis(),rudder:axis(),
        flip:i<10?1:0,skyTarget:j%4===0,drop:axis()*.01,sweep:axis()*.02,flaps:i%30>10}
      const before={...a}
      advanceFlight(a,c,1/60)
      for(const engine of engines){
        const actual={...before}
        engine.advanceFlight(actual,c,1/60)
        assert.deepEqual(actual,a,engine.backend+' '+j+' / '+i)
      }
    }
  }
})
test('保守地形界、格线和遮挡判定与冻结版一致，含桥下、塔尖、灯塔和单格擦边',()=>{
  const rng=random(442),axis=n=>n*(rng()*2-1)
  function ray(map,x,z,y,tx,tz,ty){
    const a={x,y,z,map},b={x:tx,y:ty,z:tz,map}
    const h=ground(x,z,map),open=openView(a,b)
    for(const e of engines){
      assert.equal(e.ground(x,z,map),h,map+' ground '+[x,z])
      assert.equal(e.openView(a,b),open,map+' ray '+JSON.stringify([a,b]))
    }
  }
  for(const map of arenaIds){
    for(const [x,z,w,d] of landscapes[map]){
      for(const f of [-1,-.5,0,.5,1]){
        const x0=x+w*f,z0=z+d*f
        const h=ground(x0,z0,map)
        ray(map,x0,z0,h,x0+128,z0-96,h)
      }
    }
    for(let j=0;j<1200;j++){
      const x=j%3?axis(11000):Math.floor(axis(320))*32,z=j%5?axis(11000):Math.floor(axis(80))*128
      const y=ground(x,z,map)+axis(500)
      ray(map,x,z,y,x+axis(5000),z+axis(5000),y+axis(900))
    }
  }
  for(const y of [1,75,99,112,119,299,300,309,310]){
    for(const x of [0,...crossing.towers,-996,887])ray('coast',x,crossing.z-300,y,x,crossing.z+300,y)
    ray('coast',beacon.x-200,beacon.z,y,beacon.x+200,beacon.z,y)
  }
})
test('云层纹理和风移逐射线相等，实际选手输入的内容及序列化键序一致',()=>{
  const rng=random(972),axis=n=>n*(rng()*2-1)
  for(const map of arenaIds){
    const {base,depth}=climateBands[map]
    let obscured=0
    for(let i=0;i<800;i++){
      const a={x:axis(6400),y:base+depth*rng(),z:axis(6400)}
      const b={x:a.x+axis(4800),y:a.y+axis(depth),z:a.z+axis(4800)}
      const t=180*rng(),value=cloudClarity(map,a,b,t,8000)
      if(value<1)obscured++
      for(const e of engines)assert.equal(e.cloudClarity(map,a,b,t,8000),value,map+' cloud '+i)
    }
    assert.ok(obscured>0)
    const state=start({map,seed:8})
    for(let i=0;i<65;i++){
      Object.assign(state.p[0],{x:axis(6500),z:axis(6500),y:rng()*2400,
        vx:axis(320),vz:axis(320),vy:axis(145),normalG:axis(9)})
      const observed=sense(state,0)
      for(const e of engines){
        const actual=e.sense(state,0)
        assert.deepEqual(actual,observed)
        assert.equal(JSON.stringify(e.contestView(actual)),JSON.stringify(contestView(observed)))
      }
    }
  }
})

test('低空与峡湾高脊恢复沿用原始探测时序，整步状态精确相等',()=>{
  const rng=random(56204),axis=n=>n*(rng()*2-1)
  let assists=0
  for(const map of arenaIds){
    const s=start({map,seed:63})
    for(let j=0;j<100;j++){
      const state=structuredClone(s),a=state.p[0]
      const x=axis(6000),z=axis(6000)
      Object.assign(a,{x,z,y:ground(x,z,map)+(j%5===0?1600:12+rng()*70),pitch:axis(.35),
        lift:axis(.6),vx:axis(235),vz:axis(235),vy:-rng()*90,mouseAim:true})
      const expected=structuredClone(state)
      const actions=[{skyTarget:true,up:-.16,thrust:.38},{level:true}]
      step(expected,actions)
      if(expected.p[0].lowAssist)assists++
      for(const e of engines){
        const got=structuredClone(state)
        e.step(got,actions)
        assert.deepEqual(got,expected,e.backend+' '+map+' '+j)
      }
    }
  }
  assert.ok(assists>20)
})

test('石峰按需填充的合成地表在全部网格顶点及两侧三角形内与渲染地表一致',()=>{
  let vertices=0
  function check(x,z){
    const h=ground(x,z,'pillars')
    for(const e of engines)assert.equal(e.ground(x,z,'pillars'),h)
  }
  for(const p of landscapes.pillars){
    if(p[6]!==4)continue
    const n=peakSteps(p)
    const x=i=>p[0]+(2*i/n-1)*p[2],z=j=>p[1]+(2*j/n-1)*p[3]
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      check(x(i),z(j));vertices++
      if(i<n&&j<n&&(i+j)%7===0){
        check(x(i+.13),z(j+.26))
        check(x(i+.6),z(j+.81))
      }
    }
  }
  assert.equal(vertices,357478)
})

test('离线地形上界覆盖每种山形、格线、跨海桥和灯塔',()=>{
  for(const map of arenaIds){
    if(map==='city')continue // separate harbour intersection code
    const cells=skyline(map)
    function check(x,z){
      const h=ground(x,z,map)
      if(aboveSkyline(cells,x,h,z))assert.fail([map,x,h,z].join(' '))
    }
    for(const [x,z,w,d]of landscapes[map]){
      for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++)check(x+i*w/8,z+j*d/8)
    }
    for(let x=-8192;x<=8192;x+=128)for(let z=-8192;z<=8192;z+=128)check(x,z)
    assert.equal(aboveSkyline(cells,15000,5000,0),false)
  }
  const cells=skyline('coast')
  for(const x of crossing.towers)assert.equal(aboveSkyline(cells,x,crossing.top+5,crossing.z),false)
  assert.equal(aboveSkyline(cells,beacon.x,beacon.y+59,beacon.z),false)
})
