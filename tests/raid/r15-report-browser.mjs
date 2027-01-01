import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking']})
try{
 const p=await b.newPage({viewport:{width:1440,height:920}})
 const errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 await p.context().setOffline(true)
 await p.goto(pathToFileURL(resolve(process.argv[2]??'.cache/lead15/report/空战兵棋实测.html')).href)
 assert.deepEqual(errors,[])
 assert.equal(await p.locator('#out tbody tr').count(),5)
 assert.equal(await p.locator('#flight tbody tr').count(),10)
 assert.match(await p.locator('#out').innerText(),/63.5%/)
 await p.screenshot({path:process.env.REPORT_SHOT??'.cache/lead15/table.jpg',quality:92})
 for(const [id,value] of [['rules','R14'],['group','gun'],['stage','team'],['map','city'],['series','2']])await p.selectOption('#'+id,value)
 assert.equal(await p.locator('#out tbody tr').count(),4)
 assert.equal(await p.locator('#scripts tbody tr').count(),20)
 await p.selectOption('#series','3')
 assert.equal(await p.locator('#scripts tbody tr').count(),12)
 assert.ok(!(await p.locator('#scripts').innerText()).includes('undefined'))
 assert.match(await p.locator('#sample').innerText(),/12 场/)
 await p.setViewportSize({width:390,height:844})
 assert.ok(await p.evaluate(()=>document.body.scrollWidth<=390))
 assert.deepEqual(errors,[])
 console.log('PASS')
}finally{await b.close()}
