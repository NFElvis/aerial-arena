// Offline release rehearsal. Chromium is always headless and muted.
// Inspect the game's own final mix upstream of the muted audio device.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead11/package')
const page=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r11/index.html')).href
mkdirSync(folder,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:1520,height:855},acceptDownloads:true})
 p.setDefaultTimeout(75000)
 const errors=[],external=[]
 p.on('pageerror',e=>errors.push(e.message.slice(0,150)))
 p.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())})
 await p.context().setOffline(true)
 await p.addInitScript(()=>{
   const meter=window.mixCheck={peak:0,tones:[],frames:0}
   const link=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(...args){
     if(args[0]===this.context.destination){
       const analyser=this.context.createAnalyser()
       analyser.fftSize=1024;link.call(this,analyser)
       const buffer=new Float32Array(1024)
       setInterval(()=>{analyser.getFloatTimeDomainData(buffer);meter.frames++;for(const x of buffer)meter.peak=Math.max(Math.abs(x),meter.peak)},35)
     }
     return link.apply(this,args)
   }
   const ramp=AudioParam.prototype.exponentialRampToValueAtTime
   AudioParam.prototype.exponentialRampToValueAtTime=function(v,t){
     if(v>300)meter.tones.push([v,Math.round(t*1000)])
     return ramp.call(this,v,t)
   }
 })
 const click=q=>p.locator('#'+q).first().evaluate(b=>b.click())
 const ready=phase=>p.waitForFunction(x=>raidTest.flow.phase===x&&!raidTest.flow.dialog,phase)
 const step=n=>p.evaluate(n=>raidTest.step(n),n)
 const frame=(t,i,mode,clean=true)=>p.evaluate(x=>raidTest.frame(...x),[t,i,mode,clean])
 const shot=async name=>{
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
   await p.screenshot({path:folder+'/'+name+'.jpg',quality:95})
   console.log(name)
 }
 await p.goto(page+'?test=1&stepped=1&seed=41077')
 await p.waitForFunction(()=>!!window.raidTest)
 assert.equal(await p.locator('#sound').innerText(),'声音 开')
 await click('trialSalvo');await ready('film')
 const base=await p.evaluate(()=>[raidTest.state.tick,raidTest.flow.cam.focus])
 const launch=base[0]+195
 await p.keyboard.press('t');await step(93)
 assert.equal(await p.evaluate(()=>raidTest.state.p[0].arsenal?.kind),'salvo')
 await p.waitForFunction(()=>mixCheck.peak>.0001)
 const audio=await p.evaluate(()=>mixCheck)
 const freq=audio.tones.map(x=>x[0])
 console.log('mix',audio.peak,audio.frames,audio.tones.slice(-10))
 assert.ok([1030,1380,1490].every(x=>freq.includes(x)))
 assert.ok(Number.isFinite(audio.peak)&&audio.peak>0&&audio.peak<=1.01)
 await shot('alert')
 await p.keyboard.press('p');await click('leave')
 await click('trialSalvo');await ready('film')
 await frame(launch+19,0,'track');await shot('cold')
 await frame(launch+42,0,'track');await shot('burn')
 await frame(launch+76,base[1],'track');await shot('fan')
 await click('exit')
 await click('trialCobra');await ready('film')
 const start=await p.evaluate(()=>raidTest.state.tick+216)
 await frame(start+58,0,'portrait');await shot('cobra')
 await frame(start+55,2,'track');await shot('tail')
 await click('exit')
 await click('library');await click('demo7');await ready('film')
 await frame(834,1,'wide',false);await shot('fleet')
 const download=p.waitForEvent('download')
 await click('save')
 const record=await download
 await record.saveAs(folder+'/exported.raid.json')
 await click('exit')
 await click('library')
 await p.locator('#open').setInputFiles(folder+'/exported.raid.json')
 await ready('film')
 const config=await p.evaluate(()=>[raidTest.state.config.rules,raidTest.state.config.team.length,raidTest.state.config.rivals?.length])
 assert.deepEqual(config,['R11',3,3])
 if(process.env.OLD_TAPE){
   await click('exit');await click('library')
   await p.locator('#open').setInputFiles(process.env.OLD_TAPE)
   await ready('film')
   assert.equal(await p.evaluate(()=>raidTest.state.config.rules),'R10')
   await frame(1100,1,'track',false);await shot('archive')
 }
 await click('exit')
 await p.setViewportSize({width:1024,height:600})
 await click('modeBattle');await click('size');await click('redTeam button:nth-child(3)')
 await click('pilot');await ready('sortie');await step(525)
 await shot('small')
 await p.setViewportSize({width:844,height:390});await step(4);await shot('compact')
 await p.setViewportSize({width:390,height:844});await step(4);await shot('portrait')
 assert.deepEqual(external,[])
 assert.deepEqual(errors,[])
 writeFileSync(folder+'/delivery-qa.json',JSON.stringify({audio,config,external,errors},null,2))
}finally{await browser.close()}
