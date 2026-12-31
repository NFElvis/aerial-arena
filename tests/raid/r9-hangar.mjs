// Use isolated storage and synthetic controls. Do not lock the OS pointer.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'

const dir=process.env.RAID_SHOTS??'.cache/arms9'
await mkdir(dir,{recursive:true})
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--mute-audio','--disable-background-networking','--no-first-run']})
try{
  const p=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  p.setDefaultTimeout(65000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,320))})
  p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,200));console.error(m.text().slice(0,200))}})
  const url=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r9/index.html')).href+'?test=1&stepped=1&silent=1&seed=7555'
  const click=sel=>p.locator(sel).evaluate(b=>b.click())
  const shot=async name=>{
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    await p.screenshot({path:join(dir,name+'.jpg'),quality:94,animations:'disabled'})
    console.log(name)
  }
  const config=()=>p.evaluate(()=>raidTest.state.config)
  await p.goto(url)
  await p.waitForFunction(()=>!!window.raidTest)
  await click('#size')
  await shot('整备')
  await p.locator('.arm-seat:nth-child(1) .arm-open:not(.paint-open)').click()
  await p.waitForSelector('#parkedJet.ready')
  await shot('机库')
  await click('#prepChoices [data-id=raven]')
  await click('#choosePaint')
  await p.waitForSelector('#paintList [data-paint="36"]')
  for(const id of [36,37,38,70,76])assert.equal(await p.locator('#paintList [data-paint="'+id+'"]').count(),1)
  await click('#paintList [data-paint="37"]')
  await p.waitForFunction(()=>document.getElementById('parkedJet').getAttribute('aria-label')?.includes('星轨夜航'))
  await shot('星轨夜航')
  await click('#chooseGun')
  await click('#prepChoices [data-id=laser]')
  await click('#chooseMissile')
  await click('.clearPack')
  await click('[data-part=L] .plus')
  await click('[data-part=D] .plus')
  await click('[data-part=D] .partInfo')
  await click('.packPages button:nth-child(2)')
  await click('[data-part=P] .plus')
  await shot('混合挂载')
  await click('#raidRead')
  await click('#armStore')
  await click('#filesDone')
  await click('#savePrep')
  const current=await config()
  assert.equal(current.rules,'R9')
  assert.equal(current.paints[0],37)
  assert.equal(current.team[0].jet,'raven')
  assert.equal(current.team[0].missile,'twin')
  assert.equal(current.team[0].gun,'laser')
  await click('.arm-seat:nth-child(2) .paint-open')
  await click('#paintList [data-paint="66"]')
  await click('#savePrep')
  await click('.arm-seat:nth-child(3) .paint-open')
  await click('#raidRead')
  await click('#armRead')
  await click('#paintList [data-paint="34"]')
  await click('#savePrep')
  const all=await config()
  assert.deepEqual(all.paints,[37,66,34])
  assert.deepEqual(all.team[0],all.team[2])
  await p.reload()
  await p.waitForFunction(()=>window.raidTest?.state.config.paints?.[0]===37)
  assert.deepEqual((await config()).paints,all.paints)
  await click('#pilot')
  const tape=await p.evaluate(()=>{raidTest.step(65);return raidTest.record()})
  assert.deepEqual(tape.config.paints,all.paints)
  await shot('驾驶')
  await p.evaluate(async t=>raidTest.review(t),tape)
  assert.equal(await p.evaluate(()=>raidTest.flow.phase),'film')
  assert.deepEqual((await config()).paints,all.paints)
  await click('#exit')
  await p.setViewportSize({width:412,height:890})
  await click('.arm-seat:nth-child(1) .paint-open')
  await p.waitForSelector('#parkedJet.ready')
  await shot('窄屏')
  // Import a synthetic local badge and verify that tapes carry no image payload.
  const badge=await p.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=c.height=64
    const g=c.getContext('2d');g.fillStyle='#acde28';g.fillRect(8,12,48,40)
    return c.toDataURL().split(',')[1]
  })
  await Promise.all([
    p.waitForEvent('filechooser').then(chooser=>chooser.setFiles({name:'R9-校验.png',mimeType:'image/png',buffer:Buffer.from(badge,'base64')})),
    click('#badgeLoad')
  ])
  await p.waitForFunction(()=>document.getElementById('prepTitle').textContent==='R9-校验')
  await click('#savePrep')
  const badgeId=(await config()).paints[0]
  assert.ok(badgeId>=256)
  await click('#auto')
  const custom=await p.evaluate(()=>{raidTest.step(30);return raidTest.record()})
  assert.equal(custom.config.paints[0],badgeId)
  assert.ok(!JSON.stringify(custom).includes('data:image/'))
  await click('#exit')
  await click('.arm-seat:nth-child(1) .paint-open')
  await click('#paintRemove')
  await click('#paintRemove')
  await p.waitForFunction(()=>document.getElementById('prepTitle').textContent==='原厂涂装')
  await click('#savePrep')
  assert.equal((await config()).paints[0],0)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
