// Drive a fresh local build through the offline file: links. No desktop input.
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {isolateMotion} from './r121-lock.mjs'

const folder=resolve(process.env.RAID_SHOTS??'.cache/lead121/check')
const main=pathToFileURL(resolve(process.env.RAID_HTML??'.cache/lead121/pkg/苍穹竞技场.html')).href
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,
  args:['--mute-audio','--disable-background-networking','--disable-back-forward-cache','--autoplay-policy=no-user-gesture-required']})
const start=main+'?silent=1&test=1&capture=1&stepped=1&seed=3214106'
mkdirSync(folder,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(47000)
 await p.context().setOffline(true)
 await isolateMotion(p,process.argv.includes('--virtual-capture'))
 const errors=[]
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('external resource')})
 p.on('pageerror',e=>{console.error('page error',e.message.slice(0,194),e.stack?.slice(0,240));errors.push(e.message.slice(0,194))})
 const click=id=>p.locator('#'+id).click(),key=k=>p.keyboard.press(k)
 const frames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(0)))))
 const shot=async name=>{await frames();await p.screenshot({path:folder+'/'+name+'.jpg',quality:92})}
 const waitHome=()=>p.waitForFunction(()=>window.raidTest?.flow.phase==='base')
 const run=async()=>{await p.goto(start);await waitHome()}
 const input=async(samples,steps=0)=>{
   await p.evaluate(([data,steps])=>{
     for(const [movementX,movementY] of data){
       const opt={bubbles:true,clientX:innerWidth/2,clientY:innerHeight/2,movementX,movementY}
       document.getElementById('scene').dispatchEvent(new MouseEvent('mousemove',opt))
     }
     raidTest.step(steps)
   },[samples,steps])
   await frames()
 }
 const roll=async(x,y,steps=0)=>input(Array.from({length:12},()=>[x,y]),steps)
 const sight=()=>p.evaluate(()=>{
   const {state:s,flow:f,sight:m}=raidTest,a=s.p[f.control]
   return {jet:a.jet,tick:s.tick,bank:a.bank,active:m.cursor.active,yaw:m.cursor.yaw,pitch:m.cursor.pitch,
     sky:m.sky,assist:m.assist,rejected:m.rejected,mode:f.cam.cockpitView,health:a.life,lock:m.lock}
 })
 const reset=async()=>{await p.mouse.click(716,416,{button:'middle'});await input([])}
 const exportTrace=async source=>{
   const waiting=p.waitForEvent('download')
   await click('trace121')
   const download=await waiting
   await download.saveAs(folder+'/'+source+'-sight.json')
   const data=JSON.parse(readFileSync(folder+'/'+source+'-sight.json','utf8'))
   assert.equal(data.format,'AA-R12.1-sight')
   assert.ok(data.frames.length>0&&data.frames.length<=720)
   assert.ok(data.frames.some(r=>r.ring?.every(Number.isFinite)))
   console.log('trace',source,data.frames.length,'records')
   if(source==='raid')assert.ok(data.frames.some(r=>r.largest===480&&r.dx===3))
   if(source==='classic-spike')assert.ok(data.frames.some(r=>r.rawX===-511&&r.dx===5&&r.largest===996))
 }
 const classic=()=>p.evaluate(()=>classicFlightTest())
 const inClassic=()=>p.waitForFunction(()=>window.classicFlightTest?.().plane?.orbit===true)
 const out=async()=>{
   if(!await p.locator('#paused').isVisible())await key('Escape')
   await click('exitArena121')
   await waitHome()
   assert.equal(await p.locator('#modeClassic').getAttribute('aria-pressed'),'true')
 }
 await run()
 await shot('hub')
 await click('modeClassic')
 await shot('classic')
 await click('modeBattle');await shot('battle')
 await click('modeRaid');await click('flightOptions')
 await p.locator('#floor121').check()
 await p.locator('#sens').fill('1.2')
 await shot('options')
 await click('done')
 await click('pilot')
 await p.waitForFunction(()=>window.raidTest?.sight?.lock==='locked')
 assert.ok((await sight()).assist)
 await input([[1,0],[1,0],[480,0],[1,0]])
 const spike=await sight()
 assert.equal(spike.rejected,1,JSON.stringify(spike))
 assert.ok(spike.sky.arc<.01)
 await reset()
 await input([[1,0],[1,0],[480,0],[230,0]])
 assert.ok((await sight()).sky.arc>2.7)
 await key('p');await exportTrace('raid');await p.locator('#floor121').uncheck()
 await p.locator('#sens').fill('1');await click('resume')
 await p.waitForFunction(()=>!raidTest.flow.paused)
 assert.ok(!(await sight()).assist)
 await reset()
 await roll(0,-49)
 const top=await sight()
 assert.ok(top.sky.arc>2.1&&top.sky.y<450,JSON.stringify(top))
 await shot('overhead')
 await input([],48)
 await shot('pull-up')
 const target=await sight()
 await key('p');await click('resume');await input([])
 const resumed=await sight()
 assert.equal(target.yaw,resumed.yaw);assert.equal(target.pitch,resumed.pitch)
 await key('p');await click('leave')
 const select=p.locator('#loadouts .seat').first().locator('select').first()
 for(const [i,jet] of ['raven','orca','volt','wisp','falcon'].entries()){
   const battle=i===1||i===3
   await click(battle?'modeBattle':'modeRaid')
   await select.selectOption(jet);await click('pilot')
   await p.waitForFunction(()=>window.raidTest?.flow.control===1)
   await roll(i%2?-48:48,0,2)
   const r=await sight()
   assert.equal(r.jet,jet)
   assert.ok(r.sky?.arc>2.02&&r.sky.arc<3.05&&r.health>0,JSON.stringify(r))
   console.log('rear',jet,battle?'formation':'ace',Math.round(r.sky.arc*180/Math.PI),r.lock)
   if(i===0){
     await shot('rear')
     await key('v');await input([],5);await shot('hud')
     assert.equal((await sight()).mode,'hud')
     await key('v');await input([],4);await shot('cockpit')
     assert.equal((await sight()).mode,'cockpit')
     await key('v');await input([],16);await shot('bank')
     await p.keyboard.down('c');await input([[34,29]],2)
     await p.keyboard.up('c');await input([],3)
   }
   await reset();assert.equal((await sight()).active,false)
   await roll(10,18,4)
   await p.keyboard.down('w');await input([],6);await p.keyboard.up('w')
   assert.ok(!(await sight()).active)
   await key('p');await click('leave')
 }
 await click('modeClassic')
 await select.selectOption('raven')
 await p.locator('#loadouts .seat').first().locator('.arm-open').first().click()
 await click('chooseMissile');await click('raidRead');await p.locator('#armCode').fill('PPDDSSFF')
 await click('armImport');await click('savePrep')
 await click('classicHigh')
 await inClassic()
 const high=await classic()
 assert.equal(high.plane.pack,'PPDDSSFF')
 assert.equal(high.plane.jet,'raven')
 assert.ok(!high.assist&&high.plane.y>1480&&high.plane.y<1540)
 await p.mouse.move(720,450);await p.mouse.move(720,12,{steps:5})
 await p.waitForFunction(()=>classicFlightTest().mark?.arc>1.56)
 await shot('classic-up')
 console.log('vertical',await classic())
 await key('Escape')
 await shot('classic-paused');await exportTrace('classic')
 await click('resume')
 await p.waitForFunction(()=>classicFlightTest().active)
 await out()
 await click('aid121')
 for(const [id,map] of [['classicFree','fjord'],['classicDuel','pillars'],['classicTrail','coast']]){
   await p.locator('#map121').selectOption(map);await click(id)
   await inClassic()
   const r=await classic()
   assert.equal(r.plane.map,map);assert.equal(r.assist,true);assert.equal(r.plane.jet,'raven');assert.equal(r.plane.pack,'PPDDSSFF')
   await p.mouse.move(720,450);await p.mouse.move(1260,452,{steps:6})
   await p.waitForFunction(()=>classicFlightTest().active)
   await shot(id)
   console.log(id,r.plane)
   await out()
 }
 await click('classicHangar');await p.waitForSelector('#toArena121')
 await shot('classic-home')
 await click('settingsButton')
 const preferences=p.locator('#orbit121')
 assert.ok(await preferences.isChecked())
 await key('Escape');await click('toArena121');await waitHome()
 assert.equal(await p.locator('#aid121').getAttribute('aria-pressed'),'true')
 for(const [w,h] of [[1280,720],[1024,576],[844,390],[390,844]]){
   await p.setViewportSize({width:w,height:h})
   for(const mode of ['Classic','Raid','Battle']){
     await click('mode'+mode)
     await shot(w+'-'+mode)
     const {delta,cut}=await p.evaluate(()=>{
       const b=document.getElementById('base')
       return {delta:b.scrollWidth-b.clientWidth,cut:[...document.querySelectorAll('#modes11 button,#pilot121 button,#classic121 button,header nav button')].filter(x=>x.offsetWidth&&x.getBoundingClientRect().right>innerWidth+1).map(x=>x.id)}
     })
     console.log('bounds',w,mode,delta,cut)
     assert.ok(delta<=2&&cut.length===0)
   }
 }
 if(process.argv.includes('--virtual-capture')){
   // Test the other page's lock transition and trace without taking an OS lock.
   await p.setViewportSize({width:1280,height:720})
   const sample=new URL('飞行中心/经典飞行.html',main)
   sample.search='silent=1&test=1&capture=1&fly=free&map=coast&physics=realistic&start=entry&sky_orbit=1'
   await p.goto(sample.href);await inClassic()
   await key('l');await p.waitForFunction(()=>classicFlightTest().locked)
   await p.evaluate(()=>{
     const canvas=document.getElementById('hud')
     for(const [i,x] of [-996,2,1,480,2].entries()){
       const e=new MouseEvent('mousemove',{bubbles:true,movementX:x,clientX:640,clientY:360})
       Object.defineProperty(e,'timeStamp',{value:window.lastCapture121+i*83})
       canvas.dispatchEvent(e)
     }
   })
   await frames();await key('p');await exportTrace('classic-spike')
 }
 assert.deepEqual(errors,[])
 console.log('verified R12.1 browser')
}finally{await browser.close()}
