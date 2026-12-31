// Isolated browser context. Only synthetic local saves are used. No desktop
// input or sound. Verify the player-visible controls and the deployed aircraft.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {rows,widthOf,maxGroups,slots} from '../../src/payload.ts'

const dir=process.env.RAID_SHOTS??'.cache/arms8'
await mkdir(dir,{recursive:true})
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--mute-audio','--disable-background-networking','--no-first-run']})
try{
  const p=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  p.setDefaultTimeout(90000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  const url=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r8/index.html')).href+'?test=1&stepped=1&silent=1&seed=7116'
  const click=sel=>p.locator(sel).evaluate(b=>b.click())
  const firstSeat=n=>'.arm-seat:nth-child('+n+')'
  const open=async n=>{
    await p.locator(firstSeat(n)+' .arm-open').click()
    await p.waitForSelector('#raidKit[open]')
    assert.equal(await p.locator('.arm-slots button').count(),8)
  }
  const part=(k,plus=true)=>'[data-part="'+k+'"] .'+(plus?'plus':'sub')
  const board=()=>p.locator('#armCode').inputValue()
  const shot=name=>p.screenshot({path:join(dir,name+'.jpg'),quality:92,animations:'disabled'})
  const launch=async (n,mode='auto')=>{
    const before=await p.evaluate(()=>raidTest.state.config.team)
    assert.equal(before.length,n)
    await click('#'+mode)
    assert.equal(await p.evaluate(()=>raidTest.flow.phase),'sortie')
    const after=await p.evaluate(()=>raidTest.state.p.slice(1).map(a=>({
      jet:a.jet,gun:a.gun,missile:a.missile,pack:a.stock
    })))
    assert.deepEqual(after,before)
    const rec=await p.evaluate(()=>{
      raidTest.step(3)
      const tape=raidTest.record()
      return {format:tape.format,team:tape.config.team}
    })
    assert.equal(rec.format,'AA-R8')
    assert.deepEqual(rec.team,before)
    console.log('出击与录像',mode,n,JSON.stringify(after))
    if(mode==='auto')await click('#exit')
  }
  await p.goto(url)
  await p.waitForFunction(()=>!!window.raidTest)
  await click('#solo')
  await open(1)
  for(const {key} of rows){
    await click('#armClear')
    const width=widthOf(key),limit=Math.min(maxGroups(key),slots/width)
    for(let i=0;i<limit;i++)await click(part(key))
    assert.equal(await board(),key.repeat(limit*width).padEnd(slots,'-'))
    assert.ok(await p.locator(part(key)).isDisabled())
    await click(part(key,false))
    assert.equal(await board(),key.repeat((limit-1)*width).padEnd(slots,'-'))
  }
  await click('#armClear')
  for(const c of 'PDRMB')await click(part(c))
  assert.equal(await board(),'PPDDRRMB')
  assert.equal(await p.locator('.arm-slots button b').allTextContents().then(v=>v.filter(x=>x==='占位').length),1)
  await p.selectOption('#armJet','raven')
  await p.selectOption('#armGun','laser')
  await p.selectOption('#armFirst','comet')
  await click('#armStore')
  await shot('自定义配装')
  await click('#armSave')
  assert.equal(await p.locator(firstSeat(1)).getAttribute('data-pack'),'PPDDRRMB')
  await launch(1)
  await open(1)
  await click('#armClear')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#raidKit',{state:'detached'})
  assert.equal(await p.locator(firstSeat(1)).getAttribute('data-pack'),'PPDDRRMB')
  await click('#pair')
  const legacy={blue:{jet:'falcon',gun:'classic',pack:'LLSSMMMM',missile:'horizon'}}
  await p.evaluate(v=>localStorage.setItem('aa1.setup31',JSON.stringify(v)),legacy)
  await open(2)
  await p.selectOption('#armFile',{index:4})
  await click('#armRead')
  assert.equal(await board(),'MMMMSSLL')
  assert.equal(await p.locator('#armFirst').inputValue(),'horizon')
  await p.selectOption('#armFile',{index:0})
  await click('#armRead')
  assert.equal(await board(),'PPDDRRMB')
  assert.equal(await p.locator('#armFirst').inputValue(),'comet')
  await click('#armDefault')
  assert.equal(await board(),'MMMMSSLB')
  await p.fill('#armCode','RLLSSFFB')
  await click('#armImport')
  assert.match(await p.locator('#armStatus').innerText(),/无效/)
  await p.fill('#armCode','MMMMSSSSB')
  await click('#armSave')
  assert.match(await p.locator('#armStatus').innerText(),/无效/)
  await p.fill('#armCode','fnnlssbf')
  await click('#armImport')
  assert.equal(await board(),'SSLNNFFB')
  await click('[data-part="N"] .arm-label')
  await click('#armSave')
  await launch(2)
  await click('#size')
  await p.locator(firstSeat(3)+' select').nth(2).selectOption({label:'远巡'})
  assert.equal(await p.locator(firstSeat(3)).getAttribute('data-pack'),'MMSSLLBB')
  await open(3)
  await p.selectOption('#armFile',{index:3})
  await click('#armRead')
  assert.equal(await board(),'PPDDRRMB')
  await click('.arm-presets button:last-child')
  assert.ok(await p.locator('#armFirst').isDisabled())
  assert.equal(await board(),'FFBB----')
  for(const [width,height] of [[390,844],[320,650],[780,360]]){
    await p.setViewportSize({width,height})
    assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('#raidKit,.arm-scroll,.arm-actions,.arm-part')).filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.className)),[])
    if(width===390)await shot('窄屏配装')
  }
  await p.locator('#armSave').click()
  await p.setViewportSize({width:1280,height:720})
  await p.reload()
  await p.waitForFunction(()=>!!window.raidTest)
  assert.equal(await p.locator('.arm-open').count(),3)
  assert.deepEqual(await p.evaluate(()=>raidTest.state.config.team.map(k=>[k.pack,k.missile])),[
    ['PPDDRRMB','comet'],['SSLNNFFB','nova'],['FFBB----','standard']])
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('aa1.setup31'))),legacy)
  await shot('三机整备')
  await launch(3,'pilot')
  // A broken saved seat must not prevent the challenge from booting.
  await p.evaluate(()=>localStorage.setItem('aa1.raid.loadouts.v1',JSON.stringify({
    count:9,kits:[{jet:'falcon',gun:'classic',pack:'DDMMNFFB',missile:{toString:0}}]
  })))
  await p.reload()
  await p.waitForFunction(()=>!!window.raidTest)
  assert.equal(await p.locator('.arm-open').count(),2)
  assert.equal(await p.locator(firstSeat(1)).getAttribute('data-pack'),'MMMMSSLB')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
