// Real-time classic-page pull-over. Use the same local build as r121-browser.
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {isolateMotion} from './r121-lock.mjs'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking']})
const folder=process.env.RAID_SHOTS??'.cache/lead121/classic-five'
mkdirSync(folder,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 await p.context().setOffline(true)
 await isolateMotion(p,true)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message.slice(0,135)))
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
 p.setDefaultTimeout(70000)
 const url=new URL('飞行中心/经典飞行.html',pathToFileURL(resolve(process.env.RAID_HTML??'.cache/lead121/pkg/苍穹竞技场.html')))
 const sample=()=>p.evaluate(()=>classicFlightTest())
 for(const jet of ['raven','falcon','wisp','volt','orca']){
   url.search='test=1&capture=1&silent=1&fly=free&physics=realistic&map=coast&start=entry&kmh=810&sky_orbit=1&sky_lowAssist=0&sky_sens=1&pack=PPDDSSFF&jet='+jet
   await p.goto(url.href)
   await p.waitForFunction(()=>window.classicFlightTest?.().plane?.orbit===true)
   await p.keyboard.press('l')
   await p.waitForFunction(()=>classicFlightTest().locked)
   const init=await sample()
   assert.equal(init.assist,false);assert.equal(init.plane.jet,jet);assert.equal(init.plane.pack,'PPDDSSFF')
   await p.keyboard.down('Shift')
   await p.evaluate(()=>{
     const c=document.getElementById('hud')
     for(let k=0;k<20;k++)c.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:640,clientY:360,movementY:-25}))
   })
   await p.waitForFunction(()=>classicFlightTest()?.mark?.arc>2.2)
   const up=await sample()
   await p.screenshot({path:folder+'/'+jet+'-up.jpg',quality:86})
   await p.waitForFunction(()=>{const f=classicFlightTest();return f.mark&&f.mark.arc<.053&&f.plane.y>1690})
   const end=await sample()
   await p.keyboard.up('Shift')
   assert.ok(end.plane.y>init.plane.y&&end.plane.speed>100)
   console.log(jet,'step',end.stamp,'start arc',(up.mark.arc*180/Math.PI).toFixed(1),'end arc',(end.mark.arc*180/Math.PI).toFixed(1),'speed',Math.round(end.plane.speed*3.6),'alt',Math.round(end.plane.y))
   await p.screenshot({path:folder+'/'+jet+'-end.jpg',quality:86})
   await p.keyboard.press('p')
 }
 assert.deepEqual(errors,[])
 console.log('classic five OK')
} finally {await browser.close()}
