import {createRequire} from 'node:module'
import {mkdirSync,existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const b=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking']})
const folder=process.env.RAID_SHOTS??'.cache/lead12/chart-test'
mkdirSync(folder,{recursive:true})
try{
 const p=await b.newPage({viewport:{width:1366,height:820}})
 await p.context().setOffline(true);const errors=[]
 p.on('pageerror',e=>{console.log('error',e.stack?.slice(0,270));errors.push(e.message.slice(0,160))})
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
 await p.goto(pathToFileURL(resolve(process.argv[2])).href)
 async function shot(name){await p.screenshot({path:folder+'/'+name+'.jpg',quality:94})}
 const links=await p.locator('a').evaluateAll(all=>all.map(a=>a.href))
 for(const link of links){
   assert.equal(new URL(link).protocol,'file:')
   assert.ok(existsSync(fileURLToPath(link)),link)
 }
 const csv=readFileSync(fileURLToPath(links.find(s=>s.endsWith('.csv'))),'utf8').trim().split(/\r?\n/)
 assert.equal(csv.length,1001)
 assert.equal(new Set(csv.slice(1).map(row=>row.split(',')[0])).size,1000)
 assert.equal(await p.locator('#groups tr').count(),8)
 assert.equal(await p.locator('#matched tr').count(),9)
 assert.equal(await p.locator('#keys tr').count(),6)
 const count=await p.locator('#kitTable tr').count()
 assert.ok(count===4||!await p.locator('#loadouts').count())
 assert.ok(await p.locator('#motion').innerText().then(s=>s.includes('90°')))
 assert.ok(!/undefined|NaN/.test(await p.locator('body').innerText()))
 for(let i of [0,1]){
   const wins=csv.slice(1).filter(row=>row.split(',')[1+i]==='风切').length
   assert.equal(await p.locator(i?'#newWin':'#oldWin').innerText(),wins/10+'%')
 }
 const btns=p.locator('#tabs button')
 assert.equal(await btns.count(),5);await shot('board')
 await p.evaluate(()=>{for(let i=0;i<30;i++){document.querySelector('#zero').click();document.querySelector('#play').click();advance(performance.now()-40);stop()}})
 for(let k=0;k<5;k++){
   await btns.nth(k).click()
   await p.click('#zero');await p.selectOption('#pace','4')
   const slider=()=>p.locator('#timeline').inputValue()
   assert.equal(await slider(),'0')
   await p.click('#play')
   await p.waitForFunction(()=>Number(document.querySelector('#timeline').value)>13)
   await p.click('#play')
   await p.locator('#marks button').filter({hasText:'最大迎角'}).click()
   if(k===3){await p.evaluate(()=>window.scrollTo(0,0));await shot('boards')}
   const max=await p.locator('#timeline').getAttribute('max')
   await p.locator('#timeline').fill(max)
   assert.equal(await slider(),max)
   console.log(k,await p.locator('.event').allTextContents())
 }
 await p.evaluate(()=>document.querySelector('#mainStats').scrollIntoView({block:'start'}))
 await shot('stats')
 await p.evaluate(()=>window.scrollTo(0,0));await btns.nth(0).click()
 await p.setViewportSize({width:390,height:844})
 await shot('mobile')
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390)
 if(links.some(s=>s.endsWith('.mp4'))){
   await p.setViewportSize({width:1280,height:720})
   await p.goto(links.find(s=>s.includes('.mp4#t=')))
   const meta=await p.evaluate(async()=>{
     const v=document.querySelector('video')
     if(v.readyState<1)await new Promise((resolve,reject)=>{v.onloadedmetadata=resolve;v.onerror=reject})
     v.pause()
     const info=[v.videoWidth,v.videoHeight,v.duration]
     for(const time of [0.54,7.9,12.8,15.9,19.6,22.1]){
       v.currentTime=time
       await new Promise(r=>v.onseeked=r)
       info.push(v.currentTime)
     }
     return info
   })
   assert.equal(meta[0],1600);assert.equal(meta[1],900)
   assert.ok(Math.abs(meta[2]-1381/60)<.03)
   console.log('local video',meta)
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
