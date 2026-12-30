import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
fs.mkdirSync('.cache',{recursive:true})
const {chromium}=require(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking','--no-first-run']})
try{
const p=await browser.newPage({viewport:{width:1280,height:768},acceptDownloads:true})
p.setDefaultTimeout(30000)
const errors=[]
p.on('pageerror',e=>{errors.push(String(e).slice(0,170));console.log('error',String(e).slice(0,170),String(e.stack).slice(0,430))})
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
const get=()=>p.evaluate(()=>window.raidTest?.flow)
const shot=async n=>{await p.screenshot({path:'.cache/'+n+'.jpg',quality:88,timeout:30000})}
await p.goto(pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid/index.html')).href+'?test=1&silent=1&seed=2404')
await p.waitForFunction(()=>!!window.raidTest)
await p.waitForTimeout(450)
await shot('raid-ready')
console.log('ready',await get())
const click=async id=>p.locator('#'+id).evaluate(b=>b.click())
await click('size')
await p.locator('.seat select').nth(1).selectOption({label:'星弦'})
await click('pilot')
await p.evaluate(()=>{let el=document.querySelector('canvas');el.dispatchEvent(new MouseEvent('mousemove',{movementX:15,movementY:7,bubbles:true}));el.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit3'}));raidTest.step(36)})
await shot('raid-flight')
console.log('human',await p.evaluate(()=>[raidTest.flow,raidTest.state.tick,raidTest.state.order,raidTest.state.p[1].shots,raidTest.state.p[1].mouseAim,document.pointerLockElement===null]))
assert.equal(await p.evaluate(()=>raidTest.state.order==='split'&&raidTest.state.p[1].shots>0&&raidTest.state.p[1].mouseAim&&document.pointerLockElement===null),true)
await p.evaluate(()=>{window.dispatchEvent(new MouseEvent('mouseup',{button:0}));window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))})
await p.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP',repeat:true})))
assert.equal((await get()).paused,true)
await click('spectate')
await p.evaluate(()=>raidTest.step(9100))
await p.waitForFunction(()=>raidTest.flow.phase==='result')
await shot('raid-score')
console.log('score',await get())
await click('replay')
await p.waitForFunction(()=>raidTest.flow.phase==='film'||!raidTest.flow.dialog&&raidTest.flow.phase==='base')
console.log('projection',await get(),await p.locator('#toast').textContent())
assert.equal((await get()).phase,'film')
await p.evaluate(()=>raidTest.jump(800))
await click('cam');await click('focus');await p.waitForTimeout(300)
await shot('raid-replay')
const dl=p.waitForEvent('download')
await click('save')
const file=await dl;await file.saveAs('.cache/test-play.raid.json')
await p.locator('#speed').focus()
await p.selectOption('#speed','4')
await p.keyboard.press('t')
assert.equal((await get()).phase,'sortie')
assert.equal(await p.inputValue('#speed'),'1')
await click('pause');await click('leave')
await click('library')
await p.locator('#open').waitFor({state:'attached'})
console.log('stored',await p.locator('#panel .row').count())
await p.setInputFiles('#open','.cache/test-play.raid.json')
await p.waitForFunction(()=>raidTest.flow.phase==='film')
console.log('imported ok')
await click('exit')
for(const i of [0,1,2]){
  await click('library');await p.waitForSelector('#demo'+i);await click('demo'+i)
  await p.waitForFunction(()=>raidTest.flow.phase==='film')
  const status=await p.evaluate(()=>{
    const {state:g}=raidTest
    const sel=document.getElementById('chapters'),n=sel.options.length
    sel.selectedIndex=1;sel.dispatchEvent(new Event('change'))
    return {seed:g.config.seed,players:g.p.length-1,events:n,paused:raidTest.flow.paused}
  })
  console.log('demo',status)
  assert.equal(status.paused,true);assert.ok(status.events>1)
  if(i===1){
    await p.evaluate(()=>raidTest.jump(1500))
    await click('cam');await click('cam');await click('cam')
    await p.waitForTimeout(350);await shot('raid-wide')
  }
  await click('exit')
}
if(process.env.RAID_TAPE){
  await click('library')
  await p.waitForSelector('#import')
  await p.setInputFiles('#open',process.env.RAID_TAPE)
  await p.waitForFunction(()=>raidTest.flow.phase==='film'||!raidTest.flow.dialog&&raidTest.flow.phase==='base')
  assert.equal((await get()).phase,'film')
  console.log('training tape imported')
  await click('exit')
}
await p.setViewportSize({width:390,height:844})
await p.waitForTimeout(300);await shot('raid-mobile')
assert.deepEqual(errors,[])
}finally{await browser.close()}
