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
 await tap('size');await cmd('redTeam').locator('button').last().click()
 const presets=['gull','wick','post','bell','shear','needle','echo','forge','voyager','evade','guns','armed']
 for(let pass=0;pass<2;pass++){
   await findMap(pass?3:2)
   for(let i=0;i<6;i++){
     await cmd(i<3?'loadouts':'redLoadouts').locator('.pilot-open').nth(i%3).click()
     await cmd('pilotList13').selectOption(presets[pass*6+i])
     await tap('pbSave');await cmd('pilotBench').waitFor({state:'hidden'})
   }
   await shot('lineup'+pass)
   await tap('auto');await phase('sortie')
   await step(1500);await shot('merge'+pass)
   await step(14400)
   const report=await p.evaluate(()=>{
     const t=raidTest.record(),s=raidTest.state
     const fired=id=>t.inputs.filter(v=>v[1]===id&&v[2].fire).length
     return {map:s.config.map,seed:s.config.seed,winning:s.winner,shots:s.p.map((a,i)=>fired(i)),output:s.damage,
       runtime:raidTest.issues,red:s.config.rivals.map(a=>a.pack),length:t.ticks}
   })
   l(report)
   assert.deepEqual(report.runtime,[])
   if(pass)assert.equal(report.shots[0],0)
   await cmd('show13Skip').waitFor({timeout:60000})
   if(!pass)await tap('show13Skip')
   else await step(650)
   await cmd('leave').waitFor();await shot('report'+pass)
   assert.equal(await cmd('panel').locator('details').count(),0)
   await tap('leave')
 }
 for(const side of ['loadouts','redLoadouts']){
   await cmd(side).locator('.pilot-open').first().click()
   await cmd('pilotBench').locator('[data-mode=custom]').click()
   await cmd('pbCode').fill(readFileSync('examples/raid/flight.js','utf8'))
   await cmd('pbAll').check();await tap('pbSave');await cmd('pilotBench').waitFor({state:'hidden'})
 }
 await findMap(4);await tap('auto');await phase('sortie')
 await step(350)
 assert.ok(await p.evaluate(()=>raidTest.state.comms.every(x=>!!x)))
 await tap('exit');await tap('aces13');await click('aceCompetitive');await click('aceLaunch');await phase('sortie')
 await step(14400);await cmd('show13Skip').waitFor({timeout:66000})
 await tap('show13Skip')
 const line=await cmd('panel').locator('p.yellow').textContent()
 l(line);assert.match(line,/旅者/)
 await tap('replay');await phase('film');await step(350);await tap('exit')
 assert.equal(await cmd('panel').locator('p.yellow').textContent(),line)
 await tap('leave');await tap('aces13');await click('aceCompetitive');await shot('voyager')
 assert.deepEqual(errors,[])
 assert.equal(visits,1)
 l('PASS')
}catch(e){
 await shot('failure').catch(()=>{})
 l(await state().catch(()=>{}))
 throw e
}finally{await browser.close()}
