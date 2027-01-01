import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
const fourteen=process.argv.includes('--r14'),thirteen=fourteen||process.argv.includes('--r13'),freeBtn=thirteen?'duelBtn':'teamBtn'
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead122/browser')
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

 p.setDefaultTimeout(50000)
 const open=url+'?test&stepped&silent=1&seed=3214106'
 let visits=0
 p.on('framenavigated',f=>{if(f===p.mainFrame())visits++})
 await p.goto(open)
 await one(freeBtn).waitFor()
 const isHome=async()=>{await one(freeBtn).waitFor();assert.ok(!(await root.isVisible()))}
 const settings=async()=>{await click('settingsButton');await one('settings').waitFor()}
 const step=async n=>{await p.evaluate(n=>raidTest.step(n),n);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))}
 const phase=name=>p.waitForFunction(name=>raidTest.flow.phase===name&&!raidTest.flow.dialog,name)
 const travel=async(x,y,n=1)=>{
   await cmd('scene').evaluate((c,[x,y,n])=>{
     const part=(v,k)=>Math.round((k+1)*v/n)-Math.round(k*v/n)
     for(let k=0;k<n;k++)c.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,composed:true,clientX:640,clientY:390,movementX:part(x,k),movementY:part(y,k)}))
     raidTest.step(0)
   },[x,y,n])
   await step(0)
 }
 await settings()
 await one('sens').fill('1.2')
 await one('lookGain').fill('0.75')
 await one('lowAssist').check()
 await key('Escape')
 await click(freeBtn)
 await tap('missionSettings');await one('settings').waitFor()
 assert.equal(await one('lookGain').inputValue(),'0.75')
 await key('Escape');await root.waitFor()
 await tap('size')
 await cmd('redTeam').locator('button').last().click()
 await shot('six')
 const lead=cmd('loadouts').locator('.seat').first()
 await lead.locator('select').first().selectOption('raven')
 await lead.getByRole('button',{name:'长机整备',exact:true}).click()
 await one('prep').waitFor();await shot('prep')
 await click('choosePaint');await p.waitForFunction(()=>document.querySelectorAll('#paintList button').length>5)
 const paint=p.locator('#paintList button').filter({hasText:'星轨夜航'}).first()
 await paint.click()
 await click('chooseMissile');await click('raidRead')
 await one('armCode').fill('PPDDSSFF');await click('armImport');await click('savePrep')
 await root.waitFor()
 assert.equal(await lead.getAttribute('data-pack'),'PPDDSSFF')
 await cmd('redLoadouts').locator('.seat').first().locator('.arm-open').first().click()
 await one('prep').waitFor();assert.equal(await one('choosePaint').isVisible(),thirteen);await shot('red')
 await click('leavePrep');await root.waitFor()
 await cmd('loadouts').locator('.seat').nth(1).locator('.paint-open').click()
 await one('prep').waitFor();await shot('paint');await key('Escape');await root.waitFor()
 await tap('pilot');await phase('sortie');await step(3)
 assert.deepEqual(await p.evaluate(()=>raidTest.state.sides),[0,1,1,1,0,0])
 assert.equal(await p.evaluate(()=>raidTest.sight.assist),true)
 assert.equal(await p.evaluate(()=>raidTest.state.config.paints[0]),37)
 await travel(1000,0,20)
 const angle=()=>p.evaluate(()=>raidTest.sight.sky.arc*180/Math.PI)
 const a=await angle();l('1000 units × 1.2',a);assert.ok(Math.abs(a-78.94)<.1)
 await travel(1000,0,20);const b=await angle();assert.ok(Math.abs(b-2*a)<.1)
 await shot('rear')
 await travel(620,0,14);await shot('beyond')
 const saved=await angle();assert.ok(saved<160&&saved>150)
 await key('p');await cmd('assistBox').uncheck();await cmd('sens').fill('1')
 await tap('controls');await tap('done')
 if(thirteen){
   assert.equal(await cmd('mixPaused').count(),0)
   const save=p.waitForEvent('download')
   await tap('photo13');const photo=await save;await photo.saveAs(folder+'/pilot.png')
   assert.ok(readFileSync(folder+'/pilot.png').length>65000)
 }else{await tap('mixPaused');await tap('done')}
 await tap('resume');await step(0);assert.ok(Math.abs(saved-await angle())<.01)
 await shot('restored')
 await key('y');await step(1);await key('5');await step(7)
 await p.keyboard.down('c');await travel(36,-14);await p.keyboard.up('c')
 await key('v');await step(1);await key('v');await step(5);await shot('seat')
 await key('p');await tap('leave')
 for(const team of ['loadouts','redLoadouts']){
   await cmd(team).locator('.pilot-open').first().click()
   await cmd('pilotBench').locator('[data-mode=custom]').click()
   await cmd('pbCode').fill(readFileSync('examples/raid/flight.js','utf8'))
   await cmd('pbAll').check()
   if(team==='loadouts')await shot('bench')
   await tap('pbSave');await cmd('pilotBench').waitFor({state:'hidden'})
 }
 await tap('auto');await phase('sortie');await step(300)
 l('6 seats',await p.evaluate(()=>raidTest.state.comms.map(x=>x?.intent)))
 assert.ok(await p.evaluate(()=>raidTest.state.comms.every(x=>!!x)))
 await key('t');await step(12);await key('p');await tap('lobbyBack');await isHome()
 await click('freeBtn');await click('practiceMap');await shot('maps')
 await key('Escape');await click('practiceKit');await shot('classicKit');await click('leavePrep')
 await click('highFree')
 await p.waitForFunction(()=>window.classicFlightTest?.().plane?.orbit&&classicFlightTest().stamp>3)
 const plane=await p.evaluate(()=>classicFlightTest())
 l('classic handoff',plane.plane)
 assert.equal(plane.plane.jet,'raven');assert.equal(plane.plane.pack,'PPDDSSFF');assert.equal(plane.sens,1);assert.equal(plane.assist,false)
 await shot('flight')
 await key('p');await p.locator('#paused .quit').click();await isHome()
 await click('emberBtn')
 await tap('library');await shot('library');await tap('done')
 await tap('dossier');await shot('brief');await tap('done')
 await tap('trialTalon');await phase('film');await shot('talon')
 await tap('fly12');await p.waitForFunction(()=>raidTest.flow.paused);await key('Space');await step(34)
 await key('p');await tap('lobbyBack');await isHome()
 if(thirteen){
   await click('duelBtn');await cmd('pilot').waitFor()
   await tap('solo');await cmd('redTeam').locator('button').first().click()
   await tap('pilot');await phase('sortie');await step(30)
   await key('p');await tap('lobbyBack')
   assert.equal(await p.locator('#difficulty').count(),0)
 }else{
   await click('duelBtn');await shot('duel');await click('launchDuel')
   await p.waitForFunction(()=>classicFlightTest()?.plane?.orbit&&classicFlightTest().stamp>3);await key('p');await p.locator('#paused .quit').click()
 }
 await click('skyCupBtn');await shot('cup');await click('skyBack')
 await click('watchBtn');await shot('events');await key('Escape')
 await click('guide');await shot('guide');await key('Escape')
 await click(freeBtn);await tap('hangarBack');await isHome()
 assert.equal(await p.locator('iframe').count(),0);assert.equal(visits,1);assert.equal(p.url(),open)
 l('single navigation, complete')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
