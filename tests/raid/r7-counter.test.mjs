import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEngine,loadEngine,settings} from '../../tools/raid/train.mjs'
import {intercept,react} from '../../tools/raid/escape.mjs'
import {pilotView} from '../../tools/raid/pilot.mjs'
import {build} from 'esbuild'
import {raidPhysics} from '../../tools/raid/physics-plugin.mjs'

const {createRaid,stepRaid,senseRaid,Recorder,Projection}=await loadEngine(await buildEngine())
const cfg=async(rules='R7')=>(await settings(['--rules',rules,'--team','1','--seed','7116','--boss','ace'])).config

test('R7 · 不同运行时的取整边界保留厘米级校验，真实偏移仍拒绝',async()=>{
  const {outputFiles}=await build({entryPoints:['src/raid/tape.ts'],plugins:[raidPhysics],
    bundle:true,write:false,format:'esm',target:'es2022',minify:true})
  const {positionStamp,validate}=await loadEngine(outputFiles[0].contents)
  const bits=[],key=7470*16+3
  const browser=positionStamp(-5026.0550041313245,key,bits)
  const offline=-5026.054993393444
  assert.notEqual(positionStamp(offline,key),browser)
  assert.equal(bits.length,1)
  const marks=new Map(bits.map(n=>[n>>1,n&1]))
  assert.equal(positionStamp(offline,key,undefined,marks),browser)
  assert.notEqual(positionStamp(offline+.01,key,undefined,marks),browser)
  assert.notEqual(positionStamp(offline,key+1,undefined,marks),browser)
  const t={config:await cfg(),format:'AA-R7',signature:'0',ticks:8000,inputs:[],rounding:bits}
  validate(t)
  assert.throws(()=>validate({...t,rounding:[...bits,...bits]}))
  assert.throws(()=>validate({...t,rounding:[-1]}))
  assert.throws(()=>validate({...t,rounding:[8001*32]}))
})

test('R7 · 贯星开火后保留反击窗口，公开散热与机身受击判定同步，可逆向拖动',async()=>{
  const config=await cfg(),s=createRaid(config),r=new Recorder(config)
  let t=0,heat=0,shell
  while(!s.winner){
    stepRaid(s);r.append(s)
    const a=s.p[0]
    if(!t&&s.events.some(e=>e.type==='launch'&&e.weapon==='lance')){
      t=s.tick
      heat=a.vent
      assert.ok(heat>=140&&heat<=207)
      assert.equal(a.ventStart,t)
      const v=senseRaid(s,1)
      assert.ok(v.visible)
      assert.equal(pilotView(v).ventTicks,heat)
      assert.equal(pilotView({...v,visible:false}).ventTicks,undefined)
      assert.equal(pilotView(v).ventStart,undefined)
      shell=s.projectiles.find(q=>q.special==='lance')?.id
    }
    if(!t||s.tick-t>=heat)continue
    if(s.tick-t<82)assert.ok(!s.events.some(e=>e.actor===0&&e.type==='launch'&&e.weapon!=='lance'))
    if(s.contacts.some(h=>h.id===shell&&h.target===1&&h.power))assert.fail('预期该局贯星已掠过')
    if(a.life)assert.equal(a.vent,heat-(s.tick-t))
  }
  assert.ok(t>0)
  const tape=r.finish(s),film=new Projection(tape)
  assert.ok(film.index())
  assert.equal(film.seek(t+12).p[0].vent,heat-12)
  assert.equal(film.seek(t-1).p[0].vent??0,0)
  assert.equal(film.seek(t).p[0].vent,heat)
  assert.throws(()=>new Projection({...tape,format:'AA-R6'}))
  assert.equal(film.seek(t+heat).p[0].vent,0)
})

test('R7 · 空爆保持 3 秒预警，贴海和水平飞行均留出可飞的路径',async()=>{
  const engine={createRaid,stepRaid}
  for(const spec of [{speed:170,y:1700},{speed:110,y:118,descent:-.09}]){
    const s=intercept(engine,await cfg(),spec)
    assert.equal(senseRaid(s,1).bursts.length,5)
    assert.ok(senseRaid(s,1).bursts.every(q=>q.ticks===180&&q.radius===35))
    for(const mode of ['pull','left','right','up'])assert.ok(react(engine,s,mode,30).clear)
    assert.ok(!react(engine,s,'straight',30).clear)
  }
})
