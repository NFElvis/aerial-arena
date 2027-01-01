// Static, offline report. Use the same headless browser as r121-browser.
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking']})
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead121/report')
mkdirSync(folder,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:1440,height:920}})
 const errors=[]
 await p.context().setOffline(true)
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('external request')})
 p.on('pageerror',e=>{console.error(e.message.slice(0,230));errors.push(e.message)})
 await p.goto(pathToFileURL(resolve(process.argv[2])).href)
 const shot=name=>p.screenshot({path:folder+'/'+name+'.jpg',fullPage:true,quality:93})
 await p.waitForFunction(()=>document.querySelector('video')?.readyState>=2)
 const video=()=>p.locator('#film').evaluate(v=>[v.duration,v.currentTime,v.videoWidth,v.videoHeight])
 const [duration,,w,h]=await video()
 assert.deepEqual([duration,w,h],[19,1920,1080])
 assert.equal(await p.locator('.row').count(),5)
 assert.match(await p.locator('.nums').last().innerText(),/0\.72/)
 await shot('report')
 for(const [i,seconds] of [0,376/60,554/60,732/60].entries()){
   await p.locator('nav button').nth(i).click()
   await p.waitForFunction(t=>{
     const v=document.querySelector('video')
     return v.currentTime>t+.2&&v.currentTime<t+2&&!v.paused&&!v.seeking
   },seconds)
   await p.locator('video').evaluate(v=>v.pause())
   console.log('chapter',i+1,await video())
 }
 for(let i=0;i<4;i++){
   await p.locator('.toolbar button').nth(i).click()
   for(const f of await p.locator('.filters select').all()){
     const n=await f.locator('option').count()
     await f.selectOption({index:n-1})
   }
   assert.equal(await p.locator('.row').count(),5)
   const data=await p.locator('#rows').innerText()
   assert.doesNotMatch(data,/undefined|NaN|null|Infinity/)
   console.log(i,await p.locator('#legend').innerText())
 }
 await p.locator('details summary').last().click()
 await p.locator('#log').setInputFiles({name:'not-flight.json',mimeType:'application/json',buffer:Buffer.from('{}')})
 await p.waitForFunction(()=>document.querySelector('#traceMsg')?.innerText.includes('请选择'))
 const from=process.argv[3]
 if(from){
   for(const k of ['raid','classic']){
     const src=resolve(from,k+'-sight.json')
     assert.ok(existsSync(src))
     await p.locator('#log').setInputFiles(src)
     await p.waitForFunction(()=>!document.querySelector('#traceBlock').hidden)
     await p.locator('#trace').press('End')
     assert.match(await p.locator('#traceInfo').innerText(),/白圈位移/)
     await p.locator('#graph').click()
     await shot('trace-'+k)
     await p.locator('#log').setInputFiles({name:'wrong.json',mimeType:'application/json',buffer:Buffer.from('[]')})
     await p.waitForFunction(()=>document.querySelector('#traceBlock').hidden)
   }
 }
 for(const w of [1024,844,390,360]){
   await p.setViewportSize({width:w,height:800})
   await p.locator('.toolbar button').first().click()
   const extra=await p.evaluate(()=>document.body.scrollWidth-innerWidth)
   assert.ok(extra<=0,'overflow '+w+' +'+extra)
   if(w===390)await shot('report-narrow')
 }
 if(from){
   await p.locator('.home').click()
   await p.waitForSelector('#modeClassic')
 }
 assert.deepEqual(errors,[])
 console.log('report OK')
}finally{await browser.close()}
