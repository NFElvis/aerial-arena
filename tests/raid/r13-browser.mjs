import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead13/browser')
const fourteen=process.argv.includes('--r14')
const url=pathToFileURL(resolve(process.env.RAID_HTML??(fourteen?'dist/arena-r14/index.html':'dist/arena-r13/index.html'))).href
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

 await shot('home')
 assert.equal(await p.locator('.launchList button:visible').count(),6)
 await free();await cmd('pilot').waitFor();await shot('solo')
 let s=await state();assert.deepEqual(s.teams,[0,1]);assert.equal(s.config.rules,fourteen?'R14':'R13')
 await tap('pilot');await phase('sortie');await step(10)
 assert.ok(!await cmd('pickEnemy').isVisible());await shot('duel')
 await key('p');await tap('leave')
 await tap('size');await cmd('redTeam').locator('button').last().click()
 await findMap(1);await cmd('duration13').selectOption('150');await cmd('seat13').selectOption('3')
 await shot('six')
 const red=cmd('redLoadouts').locator('.seat').first()
 await red.locator('.paint-open').click()
 await one('prep').waitFor();await one('choosePaint').waitFor()
 await shot('redPaint');await click('leavePrep')
 const blue=cmd('loadouts').locator('.seat').first()
 await blue.locator('.pilot-open').click()
 await cmd('pilotList13').selectOption('gull');await shot('pilot')
 await tap('pbSave');await cmd('pilotBench').waitFor({state:'hidden'})
 await tap('schemes13');await cmd('plans13').locator('div button').nth(1).click()
 await tap('solo')
 await tap('schemes13');await cmd('plans13').locator('div button').first().click()
 await tap('pilot');await phase('sortie');await step(125);s=await state()
 assert.deepEqual(s.teams,[0,1,1,1,0,0]);assert.equal(s.flow.control,0)
 assert.equal(s.config.redRoster[0].name,'玩家');assert.equal(s.config.roster[0].name,'界鸥')
 assert.equal(s.config.map,'canyon');assert.equal(s.config.limit,9000)
 await key('2');await step(9);assert.equal(await p.evaluate(()=>raidTest.state.network.orders[0]),'cover')
 await key(fourteen?'t':'y');await step(6);await shot('red')
 await key('p');await tap('lobbyBack');await free();await cmd('pilot').waitFor()
 await tap('aces13');await one('aceLaunch').waitFor();await shot('cards')
 await click('aceLaunch');await phase('sortie');await step(220);s=await state()
 assert.deepEqual(s.teams,[0,1]);assert.equal(s.config.redRoster[0].name,'界鸥')
 await shot('formal')
 await key('p');await tap('lobbyBack');await click('emberBtn');await tap('pilot');await phase('sortie');await step(8)
 assert.equal((await state()).config.rules,fourteen?'R14':'R12')
 await key('p');await tap('lobbyBack');await click('watchBtn');await click('archive13');await cmd('import').waitFor()
 await shot('archive')
 assert.deepEqual(errors,[])
 assert.equal(visits,1)
 l('PASS')
}catch(e){
 await shot('failure').catch(()=>{})
 l(await state().catch(()=>{}))
 throw e
}finally{await browser.close()}
