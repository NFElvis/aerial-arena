import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking']})
try{
 const p=await b.newPage({viewport:{width:1366,height:850}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.context().setOffline(true)
 await p.goto(pathToFileURL(resolve(process.argv[2]??'dist/raid-compare-r15b/同步对照.html')).href)
 await p.waitForTimeout(600)
 assert.deepEqual(errors,[])
 for(const group of ['plans','roles']){
   await p.click('#'+group)
   await p.click('#kill')
   await p.click('#play')
   const t=Number(await p.locator('#t').inputValue())
   await p.waitForTimeout(600)
   await p.click('#play')
   assert.ok(Number(await p.locator('#t').inputValue())>t)
   await p.screenshot({path:'.cache/bshots/'+group+'.jpg'})
   await p.click('#end')
   const result=await p.locator('.status span').allInnerTexts()
   console.log(group,result)
   assert.deepEqual(result,group==='plans'?['红队胜　84.70 秒','蓝队胜　46.37 秒']:['红队胜　69.22 秒','蓝队胜　58.65 秒'])
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
