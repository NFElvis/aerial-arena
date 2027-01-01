// Full offline loop with the same release HTML. The host audio output stays
// muted. We meter actual browser audio graph signals before the destination.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
const thirteen=process.argv.includes('--r13')
const unified=thirteen||process.argv.includes('--r122')
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead12/release')
const page=pathToFileURL(resolve(process.env.RAID_HTML??(thirteen?'dist/arena-r13/index.html':unified?'dist/arena-r122/index.html':'dist/raid-r12/index.html'))).href
const chromium=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:[
 '--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required',
 ...process.env.GPU?[]:['--use-angle=swiftshader','--enable-unsafe-swiftshader']]})
mkdirSync(folder,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true})
 await p.context().setOffline(true)
 p.setDefaultTimeout(96000)
 const errors=[]
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('external request')})
 p.on('pageerror',e=>{errors.push(e.message.slice(0,180));console.error(e.message.slice(0,180))})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
 await p.addInitScript(()=>{
   const meter=window.mixCheck={frames:0,peak:0,tones:[]}
   const link=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(...args){
     if(args[0]===this.context.destination){
       const a=this.context.createAnalyser(),v=new Float32Array(1024)
       a.fftSize=v.length;link.call(this,a)
       setInterval(()=>{a.getFloatTimeDomainData(v);meter.frames++
         for(const x of v)meter.peak=Math.max(meter.peak,Math.abs(x))},35)
     }
     return link.apply(this,args)
   }
   const ramp=AudioParam.prototype.exponentialRampToValueAtTime
   AudioParam.prototype.exponentialRampToValueAtTime=function(v,t){
     if(v>300||v<100)meter.tones.push(v)
     return ramp.call(this,v,t)
   }
 })
 const ui=unified?p.locator('#missionLayer'):p
 const click=name=>ui.locator('#'+name).first().click()
 const key=k=>p.keyboard.press(k)
 const step=n=>p.evaluate(n=>raidTest.step(n),n)
 const state=()=>p.evaluate(()=>{const {phase,dialog,control,cam,paused}=raidTest.flow
   const {tick,config}=raidTest.state;return {phase,dialog,control,cam:cam.focus,paused,tick,rules:config.rules}})
 const ready=x=>p.waitForFunction(x=>window.raidTest&&raidTest.flow.phase===x&&!raidTest.flow.dialog,x)
 const shot=async name=>{
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(0)))))
   await p.screenshot({path:folder+'/'+name+'.jpg',quality:94})
   console.log(name,JSON.stringify(await state()))
 }
 const record=async name=>writeFileSync(folder+'/'+name+'.raid.json',JSON.stringify(await p.evaluate(()=>raidTest.record())))
 await p.goto(page+'?test=1&stepped=1&seed=41077')
 if(unified)await p.locator('#emberBtn').click()
 await ready('base')
 assert.equal(await ui.locator('#sound').innerText(),'声音 开')
 await click('mix')
 for(const label of ['中文配音','剧场字幕','精简字幕','中文配音']){
   assert.equal(await ui.locator('#theaterMode').innerText(),label);await click('theaterMode')
 }
 await shot('mix');await click('done')
 await click('trialSalvo');await ready('film')
 await click('fly12')
 const signs=()=>p.evaluate(()=>mixCheck.tones.slice())
 const audioStart=(await signs()).length
 await key('Space')
 assert.equal((await state()).tick,2370)
 const warning=(await signs()).slice(audioStart)
 assert.ok([1030,1380,1490].every(v=>warning.filter(x=>x===v).length===1))
 await step(21)
 assert.equal(await p.evaluate(()=>raidTest.state.p[0].arsenal?.kind),'salvo')
 await p.waitForFunction(()=>mixCheck.peak>.0001)
 const audio=await p.evaluate(()=>mixCheck)
 console.log('audio',audio.frames,audio.peak,audio.tones.slice(-12))
 assert.ok(Number.isFinite(audio.peak)&&audio.peak>0&&audio.peak<=1.01)
 await shot('separate');await step(137);await shot('ignite')
 await key('p');await click('leave')
 await click('trialLance');await ready('film');await click('fly12')
 await key('Space');await step(35);await shot('fixed')
 await key('p');await click('retry3');await ready('sortie')
 const third=await state()
 assert.ok(third.tick>0&&third.tick<=4116&&third.control===1)
 assert.equal(await p.evaluate(()=>raidTest.state.phase.index),2)
 await step(43);await shot('third')
 await record('third');await key('p');await click('leave')
 await click('trialTalon');await ready('film');await click('fly12')
 const gunStart=(await signs()).length
 await key('p');await click('resume')
 await key('p');await click('resume')
 const gun=(await signs()).slice(gunStart)
 assert.ok([1460,1790].every(v=>gun.filter(x=>x===v).length===1))
 assert.equal((await state()).tick,2021)
 console.log('staged cues',warning,gun)
 await step(28);await shot('pre-turn')
 // No evasive input. Record the exact hit and verify the debrief jump.
 const end=await p.evaluate(()=>{
   const losses=[]
   for(let n=0;n<14401&&!raidTest.state.winner;n++){
     raidTest.step(1)
     for(const e of raidTest.state.events)if(e.target>0&&(e.type==='kill'||e.type==='crash'))losses.push(e)
   }
   return {tick:raidTest.state.tick,losses,winner:raidTest.state.winner}
 })
 console.log('losses',JSON.stringify(end))
 assert.ok(end.winner)
 await p.waitForFunction(()=>raidTest.flow.dialog==='result')
 await shot('debrief');await record('loss')
 const loss=end.losses.find(e=>e.target===2)??end.losses[0]
 assert.ok(loss)
 await click('studyLoss');await ready('film')
 const review=await state()
 assert.equal(review.cam,loss.target);assert.equal(review.tick,Math.max(0,loss.tick-300))
 await shot('review');await key('t')
 const live=await state()
 assert.equal(live.control,loss.target);assert.equal(live.tick,review.tick)
 await p.keyboard.down('s');await step(65);await p.keyboard.up('s')
 await record('second-chance');await shot('second-chance')
 await key('p');await click('leave')
 await click('library')
 await ui.locator('#demo8').waitFor()
 assert.equal(await ui.locator('#panel [id^="demo"]').count(),thirteen?12:9)
 if(thirteen){
   assert.equal(await ui.locator('.archive13 [id^="last"]').count(),3)
   await click('filter3')
 }
 await click('demo8');await ready('film')
 assert.equal(await p.evaluate(()=>raidTest.state.config.seed),3214106)
 await click('exit');if(unified)await click('trialSlice');else{await click('library');await click('playSlice')}await ready('film')
 assert.equal((await state()).tick,1842)
 await click('leave12');if(unified){await click('trialCobra');await ready('film');await click('fly12');await key('Space')}else{await click('library');await click('flyCounter')}await ready('sortie')
 assert.equal((await state()).tick,9343);assert.equal((await state()).control,1)
 await key('p');await click('leave')
 await click('library');await click('demo7');await ready('film')
 await p.evaluate(()=>raidTest.frame(834,1,'wide',false));await shot('fleet')
 const download=p.waitForEvent('download')
 await click('save');await (await download).saveAs(folder+'/exported.raid.json')
 await click('exit');await click('library')
 const open=t=>ui.locator('#open').setInputFiles(t)
 await ui.locator('#import').waitFor()
 assert.ok(await ui.locator('#import').evaluate(el=>typeof el.onclick==='function'))
 await open(folder+'/exported.raid.json');await ready('film')
 const config=await p.evaluate(()=>[raidTest.state.config.rules,raidTest.state.config.team.length,raidTest.state.config.rivals?.length])
 assert.deepEqual(config,['R12',3,3]);await click('exit')
 if(process.env.OLD_TAPE){
   await click('library');await open(process.env.OLD_TAPE);await ready('film')
   assert.equal((await state()).rules,'R11')
   await p.evaluate(()=>raidTest.frame(595,1,'track',false));await shot('archive')
   await click('exit')
 }
 await p.setViewportSize({width:1024,height:600})
 if(thirteen){await click('hangarBack');await p.locator('#duelBtn').click()}else await click('modeBattle')
 await click('size');await click('redTeam button:nth-child(3)')
 await click('pilot');await ready('sortie');await step(525)
 await shot('small')
 await p.setViewportSize({width:844,height:390});await step(4);await shot('compact')
 await p.setViewportSize({width:390,height:844});await step(4);await shot('portrait')
 assert.deepEqual(errors,[])
 writeFileSync(folder+'/delivery-qa.json',JSON.stringify({audio,config,end,third,review,errors},null,2))
 console.log('R12 offline release OK')
}finally{await browser.close()}
