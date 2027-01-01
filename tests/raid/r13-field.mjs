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

 await free();await cmd('pilot').waitFor()
 const fields=['coast','canyon','fjord','city','caldera','pillars']
 for(let i=0;i<6;i++){
   const blue=[1,2,3,3,1,2][i],red=[1,3,1,3,3,2][i]
   await cmd('team').locator('button').nth(blue-1).click()
   await cmd('redTeam').locator('button').nth(red-1).click()
   await findMap(i)
   const choose=[0,1,2,3,4,0][i]
   await cmd('seat13').selectOption(String(choose))
   await tap('pilot');await phase('sortie');await step(120)
   const expected=choose===3?0:choose>3?blue+choose-3:choose+1
   const data=await state();l('field',data.config.map,data.teams,'player',data.flow.control)
   assert.equal(data.flow.control,expected)
   assert.equal(data.config.map,fields[i])
   assert.equal(data.teams.length,blue+red)
   assert.ok(await p.evaluate(name=>raidTest.state.p.every(a=>a.map===name&&a.life>0),fields[i]))
   await shot(fields[i])
   await key('p');await tap('leave')
 }
 await tap('library')
 await tap('filter3');await tap('last9');await phase('film')
 await step(22)
 l('angles',await cmd('show13Angle').locator('option').allTextContents())
 await shot('sample')
 await tap('exit')
 await tap('auto');await phase('sortie')
 await cmd('show13Seat').selectOption('0')
 await tap('take');await step(20)
 assert.equal((await state()).flow.control,0)
 await step(14400)
 await cmd('show13Skip').waitFor({timeout:75000})
 await key('Escape');await cmd('retry').waitFor()
 await tap('retry');await phase('sortie');await step(45)
 assert.equal((await state()).flow.control,0)
 await key('p');await tap('lobbyBack')
 l('takeover seat retained on restart')
 assert.deepEqual(errors,[])
 assert.equal(visits,1)
 l('PASS')
}catch(e){
 await shot('failure').catch(()=>{})
 l(await state().catch(()=>{}))
 throw e
}finally{await browser.close()}
