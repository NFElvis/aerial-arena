// Smoke test the actual, settled local desk, never starts a session.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--mute-audio','--disable-background-networking']})
try{
 const p=await browser.newPage({viewport:{width:1440,height:960}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(r.url().startsWith('http'))errors.push('unexpected network')})
 await p.context().setOffline(true)
 const goto=async(page)=>p.goto(pathToFileURL(resolve(process.argv[2],page)).href)
 await goto('本场战报.html')
 assert.equal(await p.locator('#demo').isVisible(),false)
 assert.equal(await p.locator('#list tbody tr').count(),252)
 await p.screenshot({path:'.cache/主榜.jpg'})
 await p.locator('#matrix button').first().click()
 assert.equal(await p.locator('#list tbody tr').count(),12)
 await goto('开发复盘.html')
 assert.equal(await p.locator('#demo').isVisible(),false)
 assert.match(await p.locator('#status').innerText(),/四席已封卷/)
 await p.screenshot({path:'.cache/过程.jpg'})
 for(const id of 'ABCD'){
   await p.selectOption('#seat',id)
   await p.fill('#find','封卷')
   assert((await p.locator('#list button').count())>0)
 }
 if(process.argv[3]){
   await goto(process.argv[3])
   await p.waitForFunction(()=>document.querySelector('output').textContent.length>0,null,{timeout:10000})
   assert.equal(await p.locator('#demo').isVisible(),false)
   assert.equal(await p.locator('#pair option').count(),24)
   await p.click('#weapon')
   await p.click('#play')
   await p.waitForTimeout(2100)
   await p.click('#play')
   await p.screenshot({path:'.cache/复飞.jpg'})
   for(let i=0;i<24;i++){
     await p.selectOption('#pair',String(i))
     await p.click('#end')
     for(const t of await p.locator('.status span').allTextContents())assert.match(t,/胜|平局/)
   }
   await p.setViewportSize({width:390,height:844})
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2))
 }
 assert.deepEqual(errors,[])
 console.log('PASS 计分、对局筛选、四席交卷、双屏逐场与窄屏')
}finally{await browser.close()}
