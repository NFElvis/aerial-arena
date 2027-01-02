import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--mute-audio','--disable-background-networking']})
const report=JSON.parse(readFileSync(resolve(process.argv[2],'results/results.json'),'utf8'))
try{
 const p=await browser.newPage({viewport:{width:1280,height:800}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(r.url().startsWith('http'))errors.push('network')})
 await p.context().setOffline(true)
 for(const id of [80,81,82,24,138,35]){
   await p.goto(pathToFileURL(resolve(process.argv[2],'精选回放.html')).href+'?test&stepped&silent=1',{timeout:60000})
   if(id===80)await p.screenshot({path:'.cache/场次.jpg'})
   await p.locator('[data-match="'+id+'"]').click()
   await p.waitForFunction(()=>window.raidTest?.flow.phase==='film',null,{timeout:35000})
   const opened=await p.evaluate(()=>({tick:raidTest.state.tick,seed:raidTest.state.config.seed,paused:raidTest.flow.paused,side:raidTest.state.config.roster[0].name}))
   assert.equal(opened.seed,report.rows[id-1].seed)
   assert.equal(opened.side,report.rows[id-1].blue+'-1')
   console.log(id,opened)
   if(id===80){
     await p.evaluate(()=>raidTest.step(620))
     await p.screenshot({path:'.cache/播放.jpg'})
   }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
