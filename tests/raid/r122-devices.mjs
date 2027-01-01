import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
const fourteen=process.argv.includes('--r14'),thirteen=fourteen||process.argv.includes('--r13'),freeBtn=thirteen?'duelBtn':'teamBtn'
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead122/devices')
const url=pathToFileURL(resolve(process.env.RAID_HTML??(fourteen?'dist/arena-r14/index.html':thirteen?'dist/arena-r13/index.html':'dist/arena-r122/index.html'))).href
mkdirSync(folder,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
 p.setDefaultTimeout(16000)
 await p.context().setOffline(true)
 const errors=[],l=console.log
 p.on('pageerror',e=>{l(e.message.slice(0,164),e.stack?.slice(0,275));errors.push(e.message.slice(0,158))})
 p.on('console',m=>{if(m.type()==='error')l('console',m.text().slice(0,166))})
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('http')})
 const root=p.locator('#missionLayer'),one=x=>p.locator('#'+x),click=x=>one(x).first().click(),key=x=>p.keyboard.press(x)
 const cmd=x=>root.locator('#'+x),tap=x=>cmd(x).click()
 const shot=async name=>{await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))));await p.screenshot({path:folder+'/'+name+'.jpg',quality:90});l('shot '+name)}

 p.setDefaultTimeout(65000)
 await p.goto(url+'?silent=1&test&stepped&seed=3214106')
 await one(freeBtn).waitFor()
 for(const [w,h] of [[1280,720],[1024,600],[844,390],[1366,768]]){
   await p.setViewportSize({width:w,height:h})
   await shot('lobby-'+w)
   const boxes=await p.locator('.launchList button:visible').evaluateAll(v=>v.map(b=>b.getBoundingClientRect().bottom))
   assert.ok(Math.max(...boxes)<h,'lobby clipped')
   await click('emberBtn')
   await tap('size')
   await shot('ember-'+w)
   if(thirteen){await tap('hangarBack');await click(freeBtn);await tap('size')}else await tap('modeBattle')
   await cmd('redTeam').locator('button').last().click()
   await shot('team-'+w)
   for(const id of ['pilot','hangarBack','missionSettings']){
     const b=await cmd(id).boundingBox()
     assert.ok(b&&b.x>=0&&b.x+b.width<=w+1,id+' clipped at '+w+' '+JSON.stringify(b))
   }
   // The launch bar stays in view while a compact roster scrolls.
   const lastRed=cmd('redLoadouts').locator('.seat').nth(2).locator('.arm-open').first()
   await lastRed.evaluate(b=>b.scrollIntoView({block:'center',behavior:'instant'}))
   await lastRed.click({trial:true,timeout:5000})
   if(thirteen){
     await tap('auto');await p.waitForFunction(()=>raidTest.flow.phase==='sortie')
     await p.evaluate(()=>raidTest.step(200));await shot('cast-'+w)
     for(const id of ['take','show13Seat','exit']){
       const b=await cmd(id).boundingBox()
       assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.width<=w+1&&b.y+b.height<=h+1,id+' outside viewport '+w+' '+JSON.stringify(b))
     }
     await tap('exit')
   }
   await tap('hangarBack')
 }
 // Emulate a standard controller and allow at least one neutral poll on each screen.
 await p.evaluate(()=>{
   const device={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
   Object.defineProperty(navigator,'getGamepads',{value:()=>[device]})
 })
 const pad=async i=>p.evaluate(async i=>{
   const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()))
   await frame();await frame()
   const b=navigator.getGamepads()[0].buttons[i]
   b.pressed=true;b.value=1;await frame();await frame()
   b.pressed=false;b.value=0;await frame()
 },i)
 await click(freeBtn);await cmd('pilot').waitFor()
 await pad(5)
 assert.ok(await root.evaluate(h=>h.shadowRoot.activeElement?.matches('button,select,input')))
 await pad(1);await one(freeBtn).waitFor()
 l('standard gamepad roster focus and back OK')
 await p.close()
 const q=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true})
 q.setDefaultTimeout(60000)
 await q.context().setOffline(true)
 q.on('pageerror',e=>{l(e.message.slice(0,130));errors.push(e.message.slice(0,158))})
 const c=await q.context().newCDPSession(q),touch=(type,...touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints})
 const m=q.locator('#missionLayer'),btn=sel=>m.locator(sel),tapQ=sel=>btn(sel).tap()
 const shotQ=async n=>{await q.screenshot({path:folder+'/'+n+'.jpg',quality:90});l(n)}
 const frame=()=>q.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))
 const step=async n=>{await q.evaluate(n=>raidTest.step(n),n);await frame();return q.evaluate(()=>raidTest.state.actions[1])}
 await q.goto(url+'?test&stepped&silent=1&seed=3214106')
 await q.locator('#emberBtn').waitFor()
 assert.match(await q.locator('#controlMode input[value="mouse"]').evaluate(b=>b.closest('label').textContent),/触控转向和俯仰/)
 await shotQ('mobile')
 await q.tap('#emberBtn');await frame();await shotQ('mobile-ember')
 await tapQ('#pilot');await q.waitForFunction(()=>raidTest.flow.phase==='sortie'&&raidTest.flow.control===1)
 await step(32)
 const finger=async(sel,id)=>{
   const box=await btn(sel).boundingBox()
   assert.ok(box,sel)
   return {id,x:box.x+box.width/2,y:box.y+box.height/2}
 }
 const a=await finger('#stick',11),b=await finger('#weapons [data-key="Mouse0"]',12)
 await touch('touchStart',a);await touch('touchStart',a,b)
 await touch('touchMove',{...a,x:a.x+38,y:a.y-21},b);await frame()
 const v=await step(8)
 await shotQ('mobile-hold')
 assert.ok(v.right>.57&&v.up>.21&&v.fire,JSON.stringify(v))
 await touch('touchEnd');await frame();const release=await step(3)
 assert.ok(!release.fire&&Math.abs(release.up)<.01&&Math.abs(release.right)<.01)
 await tapQ('#weapons [data-key="KeyG"]')
 assert.equal((await step(1)).flare,true);assert.equal((await step(1)).flare,false)
 await q.setViewportSize({width:390,height:844});await frame()
 await shotQ('portrait')
 await q.setViewportSize({width:844,height:390});await frame()
 const paused=await q.evaluate(()=>raidTest.flow.paused)
 l('paused after rotation',paused)
 if(!paused)await tapQ('#pause')
 await tapQ('#lobbyBack')
 await q.locator('#'+freeBtn).waitFor()
 l('device cycle complete')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
