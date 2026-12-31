import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
 headless:true,executablePath:process.env.CHROME,args:['--mute-audio',...process.env.GPU?[]:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],'--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
const r12=process.argv.includes('--r12')
const path=resolve(process.env.RAID_HTML??(r12?'dist/raid-r12/index.html':'dist/raid-r11/index.html'))
const out=process.env.RAID_SHOTS??(r12?'.cache/lead12/formation':'.cache/lead11/R11')
mkdirSync(out,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:1366,height:768}}),errors=[]
 await p.context().setOffline(true)
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
 p.setDefaultTimeout(95000)
 p.on('pageerror',e=>{console.log('error',e.message.slice(0,220),e.stack?.slice(0,280));errors.push(e.message.slice(0,200))})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 const click=q=>p.locator(q).first().evaluate(b=>b.click())
 const key=k=>p.keyboard.press(k)
 const step=n=>p.evaluate(n=>raidTest.step(n),n)
 const shot=async k=>{await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await p.screenshot({path:out+'/'+k+'.jpg',quality:94});console.log(k)}
 const ready=st=>p.waitForFunction(v=>raidTest.flow.phase===v&&!raidTest.flow.dialog,st)
 const boot=async seed=>{await p.goto(pathToFileURL(path).href+'?test=1&stepped=1&seed='+seed);await p.waitForFunction(()=>!!window.raidTest)}
 await boot(41077)
 await shot('raid')
 await click('#modeBattle');await click('#size');await click('#redTeam button:nth-child(3)')
 await shot('six')
 assert.deepEqual(await p.evaluate(()=>raidTest.state.sides),[0,1,1,1,0,0])
 await click('#pilot');await ready('sortie');await step(140)
 const target=()=>p.evaluate(()=>raidTest.state.target[1])
 const orig=await target();await key('y');await step(1);assert.notEqual(orig,await target())
 const pin=await target()
 await key('6');await step(7)
 assert.equal(await p.evaluate(()=>raidTest.state.comms[1]?.intent),'engage')
 await key('3');await step(205)
 assert.equal(await target(),pin)
 await key('5');await step(7)
 assert.equal(await p.evaluate(()=>raidTest.state.comms[1]?.intent),'evade')
 await key('u');await step(8)
 assert.equal(await p.evaluate(()=>raidTest.state.order),'split')
 await shot('manual');await key('p');await click('#leave')
 const code=readFileSync('examples/raid/flight.js','utf8')
 for(const side of ['loadouts','redLoadouts'])for(const n of [1]){
   await click('#'+side+' .arm-seat:nth-child('+n+') .pilot-open')
   await click('#pilotBench [data-mode=custom]')
   assert.equal((await p.locator('#pbCode').inputValue()).trim(),code.trim())
   await p.locator('#pbCode').fill(code)
   await click('#pbAll')
   if(side==='loadouts')await shot('bench')
   await click('#pbSave');await p.waitForFunction(()=>!document.querySelector('#pilotBench'))
 }
 for(const side of ['loadouts','redLoadouts']){
   assert.equal(await p.locator('#'+side+' .pilot-open').filter({hasText:'自编'}).count(),3)
 }
 await click('#loadouts .arm-seat:nth-child(2) .pilot-open')
 await p.locator('#pbCode').fill('function pilot(){throw Error("discarded draft")}')
 await click('#pbCancel');await p.waitForFunction(()=>!document.querySelector('#pilotBench'))
 await click('#loadouts .arm-seat:nth-child(1) .pilot-open')
 assert.equal((await p.locator('#pbCode').inputValue()).trim(),code.trim())
 await click('#pbCancel');await p.waitForFunction(()=>!document.querySelector('#pilotBench'))
 await click('#auto');await ready('sortie');await step(570)
 assert.ok(await p.evaluate(()=>raidTest.state.comms.every(c=>!!c)))
 await shot('observer')
 await step(14400);await p.waitForFunction(()=>raidTest.flow.dialog==='result')
 const tape=await p.evaluate(()=>raidTest.record())
 assert.equal(tape.format,r12?'AA-R12':'AA-R11')
 writeFileSync(out+'/six.raid.json',JSON.stringify(tape))
 console.log('6 pilots',tape.ticks,tape.signature)
 await shot('six-end')
 await click('#replay');await ready('film')
 await p.evaluate(()=>raidTest.frame(655,2,'wide',false));await shot('wide')
 await p.evaluate(()=>raidTest.frame(850,4,'chase',false))
 await key('t');await step(1);assert.ok(await p.evaluate(()=>raidTest.flow.control>0&&raidTest.flow.control<=3))
 await key('p');await click('#leave')
 // Exercise the third pair of draw buffers on a real simultaneous
 // gun flash and laser frame. Editing red pilots must leave blue intact.
 await p.locator('#redLoadouts .arm-seat:nth-child(2) select').nth(1).selectOption('classic')
 await p.locator('#redLoadouts .arm-seat:nth-child(3) select').nth(1).selectOption('laser')
 await click('#redLoadouts .arm-seat:nth-child(3) .pilot-open')
 await p.locator('#pbCode').fill('function pilot(){return {thrust:.8,fire:true}}')
 await click('#pbAll');await click('#pbSave');await p.waitForFunction(()=>!document.querySelector('#pilotBench'))
 await click('#loadouts .arm-seat:nth-child(1) .pilot-open')
 assert.equal((await p.locator('#pbCode').inputValue()).trim(),code.trim())
 await click('#pbCancel');await p.waitForFunction(()=>!document.querySelector('#pilotBench'))
 await click('#auto');await ready('sortie');await step(1)
 assert.ok(await p.evaluate(()=>raidTest.state.p[4].shots&&raidTest.state.p[5].shots))
 await shot('gun-buffers');await click('#exit')
 await click('#solo');await click('#redTeam button:nth-child(2)');await shot('one-two')
 await click('#auto');await ready('sortie');await step(400);await shot('asymmetric');await click('#exit')
 await click('#modeRaid');await click('#pair');await shot('back')
 await p.setViewportSize({width:390,height:844});await click('#modeBattle');await click('#size');await click('#redTeam button:nth-child(3)');await shot('phone')
 await p.setViewportSize({width:1440,height:810})
 await boot(64513);await click('#pair');await click('#pilot');await ready('sortie');await step(260);await shot('battle')
 const data=await p.evaluate(()=>[raidTest.flow.voices,raidTest.flow.song])
 console.log('music',data)
 await key('p');await click('#leave')
 // Look for a genuine salvo and take the threatened seat just before release.
 const clip=await p.evaluate(async format=>{
   const tapes=JSON.parse(document.querySelector('#reels').textContent)
   for(const t of tapes.filter(t=>t.format===format)){
    await raidTest.review(t)
    const s=raidTest.state
    for(let j=0;j<t.ticks-1;j++){
      raidTest.step(1)
      const q=raidTest.state.p[0].arsenal
      if(q?.kind==='salvo'&&q.age===16){
        const start=raidTest.state.tick
        raidTest.frame(start,q.target,'chase',false)
        return [start,t.config.seed,q.charge]
      }
    }
   }
 },r12?'AA-R12':'AA-R11')
 console.log('salvo',clip);assert.ok(clip)
 await key('t');await step(4);await shot('warning')
 await step(clip[2]-13);await shot('eject')
 await step(30);await shot('ignite')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
