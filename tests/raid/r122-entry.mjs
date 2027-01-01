import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
const fourteen=process.argv.includes('--r14'),thirteen=fourteen||process.argv.includes('--r13'),freeBtn=thirteen?'duelBtn':'teamBtn'
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead122/entry')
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

 p.setDefaultTimeout(60000)
 const baseFile=readFileSync(resolve(process.env.RAID_HTML??(fourteen?'dist/arena-r14/index.html':thirteen?'dist/arena-r13/index.html':'dist/arena-r122/index.html')),'utf8')
 assert.equal((baseFile.match(/<!doctype html>/gi)??[]).length,1)
 assert.ok(!baseFile.includes('<iframe')&&!baseFile.includes('经典飞行.html'))
 // Normal launch, no query, test API or clock overrides. Only headless browser input.
 await p.addInitScript(()=>{if(!location.search)localStorage.setItem('aa1.sens','0.75')})
 await p.goto(url)
 await one('emberBtn').waitFor()
 assert.equal(await one('sens').inputValue(),'0.75')
 assert.equal(await one('sens').evaluate(e=>e.nextElementSibling.textContent),'75%')
 l('retained 75% sensitivity after startup')
 assert.equal(await p.evaluate(()=>!!window.raidTest||!!window.classicFlightTest),false)
 await shot('home')
 await click('emberBtn');await tap('solo');await shot('mission')
 await tap('pilot');await cmd('pause').waitFor();await key('Space')
 await tap('pause');await cmd('lobbyBack').waitFor();await tap('lobbyBack')
 await one(freeBtn).waitFor()
 assert.equal(p.url(),url)
 await click(freeBtn)
 await tap('solo');await cmd('redTeam').locator('button').last().click()
 await tap('pilot');await cmd('pickEnemy').waitFor()
 await key('y');await key('v');await shot('flight')
 await key('p');await tap('lobbyBack');await one('duelBtn').waitFor()
 assert.equal(p.url(),url)
 l('normal audio home, boss and formation OK')
 // Native browser lock in an isolated headless window. Hardware reports are
 // discarded by this test so only deterministic, relative samples reach the app.
 await p.addInitScript(()=>{
   for(const type of ['pointermove','mousemove'])window.addEventListener(type,e=>{
     if(e.isTrusted&&document.pointerLockElement)e.stopImmediatePropagation()
   },true)
   localStorage.setItem('aa1.rawMouse','0')
   localStorage.setItem('aa1.sens','1')
   localStorage.setItem('aa1.keys',JSON.stringify({layoutVersion:5,pause:'KeyO',powerUp:'WheelDown',powerDown:'WheelUp',camera:'KeyJ',recent:'KeyV'}))
 })
 await p.goto(url+'?test&capture&silent=1&stepped&seed=3214106')
 await click('emberBtn');await tap('pair');await tap('pilot')
 await p.waitForFunction(()=>window.raidTest?.sight?.lock==='locked')
 assert.ok(await p.evaluate(()=>document.pointerLockElement?.id==='missionLayer'&&document.getElementById('missionLayer').shadowRoot.pointerLockElement?.id==='scene'))
 const frame=async(n=1)=>{await p.evaluate(n=>raidTest.step(n),n);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))}
 const move=async(distance,vertical=0,split=32)=>{
   await cmd('scene').evaluate((c,[x,y,n])=>{
     for(let i=0;i<n;i++){
       const d=k=>Math.round(k*(i+1)/n)-Math.round(k*i/n)
       c.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,composed:true,movementX:d(x),movementY:d(y)}))
     }
   },[distance,vertical,split]);await frame(0)
 }
 const angle=()=>p.evaluate(()=>raidTest.sight.sky.arc*180/Math.PI)
 const pose=()=>p.evaluate(()=>[raidTest.sight.cursor.yaw,raidTest.sight.cursor.pitch])
 await move(500);const a=await angle()
 await move(10,0,1);const b=await angle()
 await move(1740);const c=await angle()
 await move(10,0,1);const d=await angle()
 assert.ok(Math.abs((b-a)-(d-c))<1e-5)
 l('10-unit angle change at 500 and 2250',b-a,d-c)
 const high=await pose()
 await p.keyboard.down('c');await move(60,20,3);await p.keyboard.up('c')
 assert.deepEqual(high,await pose())
 await key('o');await cmd('resume').waitFor();await key('o')
 await p.waitForFunction(()=>!raidTest.flow.paused&&raidTest.sight.lock==='locked')
 assert.deepEqual(high,await pose())
 await key('j');await frame();assert.equal(await p.evaluate(()=>raidTest.flow.cam.cockpitView),'hud')
 await cmd('scene').evaluate(c=>c.dispatchEvent(new WheelEvent('wheel',{deltaY:100,bubbles:true,composed:true})))
 await frame();assert.ok(await p.evaluate(()=>raidTest.state.actions[1].lever>0))
 await p.keyboard.down('s');await move(0,-400);await frame(12)
 assert.ok(await p.evaluate(()=>raidTest.state.actions[1].up>0))
 const turn=await pose();await p.keyboard.up('s');await frame(3);assert.deepEqual(turn,await pose())
 await key('o')
 const download=p.waitForEvent('download');await tap('trace121')
 const rec=await download;assert.ok(rec.suggestedFilename().includes(fourteen?'R14':thirteen?'R13':'R12.2'))
 await rec.saveAs(folder+'/trace.json')
 await tap('lobbyBack')
 assert.ok(await p.evaluate(()=>!document.pointerLockElement))
 l('pointer lock and remapped controls passed')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
