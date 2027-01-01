import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead13/browser')
const url=pathToFileURL(resolve(process.env.RAID_HTML??'dist/arena-r13/index.html')).href
mkdirSync(folder,{recursive:true})
const errors=[],l=console.log
const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
p.setDefaultTimeout(23500)
await p.context().setOffline(true)
p.on('pageerror',e=>{l(e.message.slice(0,180),e.stack?.slice(0,275));errors.push(e.message.slice(0,150))})
p.on('console',m=>{if(m.type()==='error')l('console',m.text().slice(0,180))})
p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
const root=p.locator('#missionLayer'),one=x=>p.locator('#'+x),click=x=>one(x).first().click(),key=x=>p.keyboard.press(x)
const cmd=x=>root.locator('#'+x),tap=x=>cmd(x).click()
const flush=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))
const shot=async name=>{await flush();await p.screenshot({path:folder+'/'+name+'.jpg',quality:89});l('shot '+name)}
const step=async(n=1)=>{await p.evaluate(n=>raidTest.step(n),n);await flush()}
const state=()=>p.evaluate(()=>({flow:raidTest.flow,tick:raidTest.state.tick,config:raidTest.state.config,teams:raidTest.state.sides}))
const phase=name=>p.waitForFunction(name=>raidTest.flow.phase===name&&!raidTest.flow.dialog,name)
const free=()=>click('duelBtn')
const findMap=async i=>{await tap('field13');await one('mapChoices').locator('button').nth(i).click();await click('useMap');await cmd('field13').waitFor()}
const open='?test&stepped&silent=1&seed=3214106'
let visits=0
p.on('framenavigated',f=>{if(f===p.mainFrame())visits++})
try{
 await p.goto(url+open,{timeout:80000,waitUntil:'domcontentloaded'})
 await one('duelBtn').waitFor()

 await free()
 if(process.env.OLD_TAPE){
   await tap('library')
   await cmd('open').setInputFiles(process.env.OLD_TAPE)
   await phase('film')
   l('input archive', (await state()).config.seed)
   await p.evaluate(()=>raidTest.frame(2400,1,'chase',false));await flush()
   await shot('old40')
   await step(120)
   assert.equal((await state()).tick,2520)
   await tap('exit')
 }
 await tap('size');await cmd('redTeam').locator('button').last().click()
 await findMap(3);await tap('auto');await phase('sortie')
 await step(120)
 await cmd('show13Desk').waitFor()
 await shot('live')
 await tap('layersButton13')
 await tap('layerLess');await shot('layers')
 const down=p.waitForEvent('download')
 await tap('photoClean')
 const pic=await down
 await pic.saveAs(folder+'/sky.png')
 assert.ok(readFileSync(folder+'/sky.png').length>65000)
 await tap('layerAll');await tap('layerClose')
 await tap('layersButton13');await tap('layerHide')
 await cmd('deck').waitFor({state:'hidden'})
 await p.mouse.click(660,381)
 await cmd('deck').waitFor()
 await cmd('show13Talk').selectOption('off')
 await cmd('show13Talk').selectOption('text')
 await cmd('show13Seat').selectOption('0');await cmd('show13Lens').selectOption('cockpit')
 await step(45)
 assert.equal((await state()).flow.cam.focus,0)
 await shot('cockpit')
 await tap('show13Auto')
 await step(900);await shot('call')
 await step(14400)
 l('terminal',(await state()).flow,await p.evaluate(()=>raidTest.state.reason))
 await cmd('show13Skip').waitFor({timeout:50000})
 await step(12);await shot('ending')
 await cmd('show13EndView').selectOption({index:1});await step(30)
 await tap('show13Skip');await cmd('finish13').waitFor()
 await shot('result')
 assert.equal(await root.locator('.unit13').count(),7)
 const pend=p.waitForEvent('download')
 await tap('export')
 const file=await pend
 assert.match(file.suggestedFilename(),/R13/)
 const out=folder+'/match.raid.json'
 await file.saveAs(out);const full=JSON.parse(readFileSync(out,'utf8'))
 assert.equal(full.format,'AA-R13')
 await tap('finish13');await phase('film')
 await step(33);await shot('angle')
 await step(1000);await flush()
 await tap('exit');await tap('best13');await phase('film')
 await step(15);await shot('highlights')
 await tap('exit');await tap('replay');await phase('film')
 await step(241);await tap('analysis13');await shot('report')
 await root.locator('.report13 [data-event]').first().click();await step(40)
 await tap('exit');await tap('leave')
 await tap('library');await cmd('open').setInputFiles(out)
 await phase('film');await step(241)
 await cmd('show13Seat').selectOption('0')
 await tap('take');await phase('sortie');await step(3)
 assert.equal((await state()).flow.control,0)
 await key('p');await tap('lobbyBack')
 l('export + review + red takeover passed',full.signature,full.ticks)
 assert.deepEqual(errors,[])
 assert.equal(visits,1)
 l('PASS')
}catch(e){
 await shot('failure').catch(()=>{})
 l(await state().catch(()=>{}))
 throw e
}finally{await browser.close()}
