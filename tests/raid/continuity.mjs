// Offline UI validation. No physical mouse, no native audio.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
 headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
const version=process.argv[2]??'R10',path=resolve(process.env.RAID_HTML??'dist/raid-'+version.toLowerCase()+'/index.html')
const out=process.env.RAID_SHOTS??'.cache/lead11/'+version;mkdirSync(out,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[]
 p.setDefaultTimeout(75000)
 p.on('pageerror',e=>{console.log('error',e.message.slice(0,140));errors.push(e.message.slice(0,200))})
 const click=q=>p.locator(q).first().evaluate(b=>b.click())
 const step=n=>p.evaluate(n=>raidTest.step(n),n)
 const shot=async k=>{await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await p.screenshot({path:out+'/'+k+'.jpg',quality:92})}
 await p.goto(pathToFileURL(path).href+'?test=1&stepped=1&seed=2401')
 await p.waitForFunction(()=>!!window.raidTest)
 await click('#size');await shot('lobby');await click('#pair')
 const ready=st=>p.waitForFunction(v=>raidTest.flow.phase===v&&!raidTest.flow.dialog,st)
 for(const trial of (version==='R11'?['Cobra','Slice','Shoulder','Salvo','Lance']:['Cobra','Shoulder','Lance'])){
   await click('#trial'+trial);await ready('film')
   const info=await p.evaluate(()=>[raidTest.state.config.rules,raidTest.state.config.seed,raidTest.state.tick])
   console.log('trial',trial,info);assert.equal(info[0],version)
   if(trial==='Salvo'){
    await p.keyboard.press('t');await step(100);await shot('tide')
    assert.equal(await p.evaluate(()=>raidTest.state.p[0].arsenal?.kind),'salvo')
    await p.keyboard.press('p');await click('#leave');continue
   }
   if(trial!=='Lance'){await click('#exit');continue}
   await p.keyboard.press('t');await p.keyboard.press('v');await p.keyboard.press('v')
   await step(8);await shot('cockpit')
   if(version==='R11'){
     const status=await p.evaluate(()=>{const a=raidTest.state.p[raidTest.flow.control];return [a.life,a.rockets]})
     assert.ok(status[0]>50&&status[1]>0)
   }
   assert.equal(await p.evaluate(()=>raidTest.flow.cam.cockpitView),'cockpit')
   await p.keyboard.press('p');await click('#leave')
 }
 await click('#pair')
 // In R11 2401 the lead has already fallen at the start of act III:
 // the receiver then takes the wing itself. Use 2402 to exercise an
 // independently running custom wing, and test the lone survivor below.
 if(version==='R11')await p.locator('#seed').fill('2402')
 const src=readFileSync('examples/raid/coop-pair.js','utf8')+'\nlet seq=0;const priorPilot=pilot;pilot=function(v){let c=priorPilot(v);seq++;if(c.radio)c.radio.data=[...(c.radio.data||[]),0,0,0].slice(0,3).concat([seq]);return c}'
 for(const i of [1,2]){
   await click('.arm-seat:nth-child('+i+') .pilot-open');await click('#pilotBench [data-mode=custom]')
   await p.locator('#pbCode').fill(src);await click('#pbSave');await p.waitForFunction(()=>!document.querySelector('#pilotBench'))
 }
 await click('#auto');await ready('sortie')
 const data=await p.evaluate(()=>{
  let phase3=0,counts={flank:0,module:0},count
  while(!raidTest.state.winner&&raidTest.state.tick<14400){
   raidTest.step(1);const s=raidTest.state
   for(const e of s.events)if(e.type in counts)counts[e.type]++
   if(!phase3&&s.phase.index===2)phase3=s.tick
   if(phase3&&s.tick===phase3+12)count=s.comms[2]?.data?.[3]
  }
  return {phase3,counts,count,tick:raidTest.state.tick}
 })
 console.log(data);await p.waitForFunction(()=>raidTest.flow.dialog==='result')
 const msg=await p.locator('#veil').innerText()
 assert.doesNotMatch(msg,/林岚|周衡|小梁|折锋/)
 assert.ok(msg.includes('侧翼压制 '+data.counts.flank+' 次 · 拆毁部件 '+data.counts.module+' 处'))
 await shot('report')
 if(version==='R10'){
   assert.equal(data.tick,3925);assert.equal(data.count,493)
 }
 assert.ok(data.count&&data.phase3)
 if(data.count&&data.phase3){
   await click('#retry3');await ready('sortie');await step(12)
   assert.equal(await p.evaluate(()=>raidTest.flow.control),1)
   const restored=await p.evaluate(()=>raidTest.state.comms[2].data[3])
   console.log('restored',restored);assert.equal(restored,data.count)
 }
 if(version==='R11'){
   await p.keyboard.press('p');await click('#leave')
   await p.locator('#seed').fill('2401')
   await click('#auto');await ready('sortie');await step(14400)
   await p.waitForFunction(()=>raidTest.flow.dialog==='result')
   await click('#retry3');await ready('sortie')
   assert.deepEqual(await p.evaluate(()=>[raidTest.state.p[1].life,raidTest.flow.control]),[0,2])
   const atBranch=await p.evaluate(()=>raidTest.state.comms[2]?.data[3])
   assert.ok(atBranch>0)
   await step(12)
   assert.equal(await p.evaluate(()=>raidTest.state.comms[2]?.data[3]),atBranch)
   console.log('2401 · surviving wing under human control')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
