// Release path, no game test hooks and no manual stepping. Capture only
// a headless Chromium window. Browser input never moves the system pointer.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const b=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
 headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']})
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead11/smoke')
mkdirSync(folder,{recursive:true})
try{
 const p=await b.newPage({viewport:{width:1280,height:720}})
 p.setDefaultTimeout(90000)
 await p.context().setOffline(true)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message.slice(0,180)))
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
 const app=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r11/index.html')).href
 const press=key=>p.keyboard.press(key)
 const frames=n=>p.evaluate(n=>new Promise(done=>{
   const next=()=>--n>0?requestAnimationFrame(next):done(0)
   requestAnimationFrame(next)
 }),n)
 const shot=async name=>{await frames(2);await p.screenshot({path:folder+'/'+name+'.jpg',quality:93});console.log(name)}
 await p.goto(app)
 await p.locator('#modeBattle').waitFor({state:'visible'})
 assert.equal(await p.evaluate(()=>!!window.raidTest),false)
 await p.click('#modeBattle');await p.click('#solo');await p.click('#redTeam button:nth-child(3)')
 await p.fill('#seed','710842');await p.click('#pilot')
 await p.locator('#pickEnemy').waitFor({state:'visible'})
 await press('y');await p.keyboard.down('Shift')
 await p.mouse.move(670,330)
 await p.mouse.down()
 await p.mouse.move(753,306,{steps:3})
 await frames(6)
 await p.mouse.up();await p.keyboard.up('Shift')
 await shot('one-v-three');await press('v');await press('v')
 await shot('cockpit');await press('p')
 await p.click('#leave');await p.click('#modeRaid');await p.click('#pair')
 await p.click('#auto')
 await p.locator('#position').waitFor({state:'visible'})
 await p.waitForFunction(()=>!document.getElementById('position').innerText.startsWith('00:00'))
 await shot('observe')
 await press('t');await frames(4);await press('p')
 await p.locator('#resume').waitFor({state:'visible'})
 await p.click('#leave')
 await p.goto(app+'?intro=1')
 await p.click('#pilot')
 await frames(5)
 await press('Space')
 await p.locator('#pause').waitFor({state:'visible'})
 await shot('after-intro')
 assert.deepEqual(errors,[])
 console.log('release startup OK')
}finally{await b.close()}
