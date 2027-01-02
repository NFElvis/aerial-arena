import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const b=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--mute-audio','--disable-background-networking']})
try{
 const p=await b.newPage({viewport:{width:1420,height:980}})
 const issues=[]
 p.on('pageerror',e=>issues.push(e.message))
 p.on('request',r=>{if(/^http/.test(r.url()))issues.push(r.url())})
 await p.context().setOffline(true)
 await p.goto(pathToFileURL(resolve(process.argv[2],'双机战术试飞.html')).href)
 p.setDefaultTimeout(8000)
 assert.equal(await p.locator('canvas').count(),2)
 assert.equal(await p.locator('#clips button').count(),9)
 await p.screenshot({path:'.cache/study/dashboard.jpg',fullPage:true})
 for(let i=0;i<9;i++){
   await p.locator('#clips button').nth(i).click()
   const cue=Number(await p.inputValue('#track'))
   await p.click('#restart');assert.equal(await p.inputValue('#track'),'0')
   await p.click('#key');await p.selectOption('#rate','4');await p.click('#play')
   await p.waitForTimeout(450)
   await p.click('#play');assert(Number(await p.inputValue('#track'))>cue)
   await p.evaluate(()=>{for(let t=0;t<=stop;t+=2.75)seek(t)})
   await p.click('#end')
   for(const v of await p.locator('.caption small').allTextContents())assert.match(v,/胜|平局/)
 }
 await p.selectOption('#stage','both')
 assert.equal(await p.locator('tbody tr').first().locator('td').nth(3).innerText(),'58')
 await p.setViewportSize({width:390,height:850})
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2))
 assert.deepEqual(issues,[])
 console.log('PASS 9 对片段、18 条航迹、统计切换、播放、跳转和窄屏')
}finally{await b.close()}
