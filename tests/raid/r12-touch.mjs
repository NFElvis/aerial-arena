// Two simultaneous fingers in isolated Chromium. Never uses the desktop.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
 headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking','--enable-unsafe-swiftshader']})
const dir=resolve(process.env.RAID_SHOTS??'.cache/lead12/touch')
mkdirSync(dir,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message.slice(0,166)))
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('external request')})
 p.setDefaultTimeout(80000)
 await p.context().setOffline(true)
 const c=await p.context().newCDPSession(p)
 const fire='#weapons [data-key="Mouse0"]'
 const finger=async (selector,id)=>{
   const box=await p.locator(selector).boundingBox()
   assert.ok(box,selector)
   const x=box.x+box.width/2,y=box.y+box.height/2
   assert.ok(await p.evaluate(({x,y,selector})=>document.elementFromPoint(x,y)?.matches(selector),{x,y,selector}),selector+' occluded')
   return {id,x,y}
 }
 const touch=(type,...touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints})
 const step=async n=>{
   await p.evaluate(n=>raidTest.step(n),n)
   return p.evaluate(()=>raidTest.state.actions[1])
 }
 const shot=async name=>{
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))
   await p.screenshot({path:dir+'/'+name+'.jpg',quality:94})
 }
 const frame=async()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r(0))))
 await p.goto(pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r12/index.html')).href+'?test=1&stepped=1&silent=1&seed=64534')
 await p.waitForFunction(()=>!!window.raidTest)
 assert.equal(await p.evaluate(()=>matchMedia('(pointer:coarse)').matches),true)
 await shot('portrait-menu')
 await p.tap('#pilot');await p.waitForFunction(()=>raidTest.flow.phase==='sortie'&&raidTest.flow.control===1)
 await step(95)
 for(const [k,w,h,sign]of [['portrait',390,844,1],['landscape',844,390,-1]]){
   await p.setViewportSize({width:w,height:h});await frame();await step(2)
   const a=await finger('#stick',11),b=await finger(fire,12)
   await touch('touchStart',a)
   await touch('touchStart',a,b)
   await touch('touchMove',{...a,x:a.x+sign*38,y:a.y-21},b)
   await frame()
   const cmd=await step(9)
   console.log(k,cmd.right,cmd.up,cmd.fire)
   assert.ok(cmd.right*sign>.57&&cmd.up>.21);assert.equal(cmd.fire,true)
   await shot(k+'-hold')
   await touch('touchEnd');await frame()
   const clear=await step(3)
   assert.ok(!clear.fire&&Math.abs(clear.up)<.01&&Math.abs(clear.right)<.01)
   await p.tap('#weapons [data-key="KeyG"]')
   assert.equal((await step(1)).flare,true)
   assert.equal((await step(1)).flare,false)
   await p.tap('#view');await p.tap('#view');await step(2);await shot(k+'-pit')
   await p.tap('#view')
 }
 const r=await p.evaluate(()=>raidTest.record())
 writeFileSync(dir+'/touch.raid.json',JSON.stringify(r))
 await p.tap('#pause');await p.tap('#leave')
 assert.deepEqual(errors,[])
 console.log('two-finger input, release, decoy, view modes, pause and exit passed')
}finally{await browser.close()}
