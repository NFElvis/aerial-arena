import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {mkdir,readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio','--disable-background-networking','--no-first-run']})
try{
  const dir='.cache/black-sun'
  await mkdir(dir,{recursive:true})
  const errors=[],p=await browser.newPage({viewport:{width:1280,height:720}})
  p.setDefaultTimeout(60000)
  p.on('pageerror',e=>{errors.push(e.message);console.log('exception',e.message.slice(0,250))})
  p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('webgl',m.text().slice(0,250))}})
  const click=id=>p.locator('#'+id).evaluate(b=>b.click())
  const key=k=>p.evaluate(code=>window.dispatchEvent(new KeyboardEvent('keydown',{code})),k)
  const shot=async id=>{
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    await p.screenshot({path:dir+'/'+id+'.jpg',quality:93})
  }
  await p.goto(pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r3/index.html')).href+'?seed=7120&test=1&intro=1&holdIntro=1')
  await p.waitForFunction(()=>window.raidTest)
  await shot('base')
  await click('solo');await click('pilot');await p.evaluate(()=>raidTest.pose(1.41));await shot('portrait')
  assert.equal(await p.evaluate(()=>raidTest.state.p.length),2)
  assert.equal(await p.evaluate(()=>raidTest.state.tick),0)
  await key('Space')
  await p.waitForFunction(()=>raidTest.state.tick>1)
  assert.equal(await p.evaluate(()=>document.pointerLockElement),null)
  assert.equal(await p.evaluate(()=>document.querySelector('#commands').hidden),true)
  const voices=await p.evaluate(()=>raidTest.flow.voices)
  if(process.env.RAID_VOICES)assert.equal(voices,34)
  console.log('voices',voices)
  await shot('pilot')
  await key('KeyT')
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r())))
  const held=await p.evaluate(()=>raidTest.flow.cam.mode)
  await p.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyT'})))
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r())))
  assert.equal(await p.evaluate(()=>raidTest.flow.cam.mode),'chase')
  console.log('目标视角',held)
  await p.evaluate(()=>{let n=0;while(!raidTest.state.p[0].arsenal&&n++<415)raidTest.step(1)})
  await shot('danger')
  await key('KeyP');await click('leave')
  await click('pair');await click('auto');await key('Space')
  await key('KeyM')
  await p.evaluate(()=>raidTest.step(9100))
  await p.waitForFunction(()=>raidTest.flow.dialog==='result')
  await click('replay')
  await p.waitForFunction(()=>raidTest.flow.phase==='film')
  const entries=await p.evaluate(()=>[...document.querySelector('#chapters').options].slice(1).map(o=>[o.text,+o.value]))
  console.log(entries.slice(0,24))
  const frame=async (time,focus,mode,key,clean=true)=>{
    await p.evaluate(args=>raidTest.frame(...args),[time,focus,mode,clean])
    await shot(key)
  }
  for(const [term,id,delay] of [['贯星重炮','lance',10],['赤潮六联','salvo',48],['日冕横扫','sun',31],['翻顶','flip',108],['反咬','snap',63]]){
    const found=entries.find(([s])=>s.includes(term))
    if(!found)continue
    await frame(found[1]+delay,0,'track',id)
    if(id==='sun')await frame(found[1]+delay,0,'portrait','sun-2')
    if(id==='salvo')await frame(found[1]+delay,0,'chase','salvo-2')
  }
  await frame(560,0,'track','fan')
  await frame(1719,0,'track','beam')
  await frame(1745,0,'portrait','crown')
  await frame(2895,0,'track','sweep')
  await frame(1746,1,'track','threat')
  await frame(1430,1,'chase','arena')
  await frame(960,0,'track','overlay',false)
  const snapshot=()=>p.evaluate(()=>JSON.stringify([raidTest.state.p[0].arsenal,raidTest.state.radio,raidTest.state.p[0].tactics,raidTest.state.p[0].life]))
  const a=await snapshot()
  await p.evaluate(()=>{raidTest.jump(201);raidTest.jump(960)})
  assert.equal(await snapshot(),a)
  await key('KeyT')
  assert.equal(await p.evaluate(()=>raidTest.flow.control>0),true)
  await p.evaluate(()=>raidTest.step(18));await key('KeyP');await click('leave')
  for(const [name,file] of [['old',process.env.RAID_R2],['scripts',process.env.RAID_TAPE]]){
    if(!file)continue
    const tape=JSON.parse(await readFile(file,'utf8'))
    await p.evaluate(t=>raidTest.review(t),tape)
    assert.equal(await p.evaluate(()=>raidTest.flow.phase),'film')
    await frame(940,0,'portrait',name)
    assert.equal(await p.evaluate(()=>!!raidTest.state.p[0].duel),name!=='old')
    await click('exit')
  }
  for(let i=0;i<3;i++){
    await click('library');await click('demo'+i)
    await p.waitForFunction(()=>raidTest.flow.phase==='film')
    console.log('精选',await p.evaluate(()=>raidTest.state.config.seed))
    await click('exit')
  }
  await p.setViewportSize({width:390,height:844});await shot('mobile')
  assert.deepEqual(errors,[])
  console.log('R3 单挑、组队、首秀、战斗演出、倒带与接管通过')
}finally{await browser.close()}
