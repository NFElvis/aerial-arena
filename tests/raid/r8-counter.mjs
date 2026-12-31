// Film inserts are reconstructed from indexed events. The test also branches
// mid-shot to make sure control follows the pursuer, never the camera rig.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
const dir=process.env.RAID_SHOTS??'.cache/tail8'
await mkdir(dir,{recursive:true})
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--mute-audio','--disable-background-networking','--no-first-run']})
try{
  const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[]
  p.setDefaultTimeout(90000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
  const url=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r8/index.html')).href+'?test=1&stepped=1&silent=1'
  const click=id=>p.locator('#'+id).evaluate(b=>b.click())
  const film=()=>p.waitForFunction(()=>window.raidTest?.flow.phase==='film')
  const shot=async name=>{
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    await p.screenshot({path:join(dir,name+'.jpg'),quality:94,animations:'disabled'})
  }
  const read=()=>p.evaluate(()=>{
    const {flow:f,state:s}=raidTest
    return {tick:s.tick,seed:s.config.seed,phase:f.phase,control:f.control,mode:f.cam.mode,seat:f.cam.focus,
      shots:f.cam.counter?.map(({kind,tick,seat})=>({kind,tick,seat})),alpha:s.p[0].alpha,
      round:s.projectiles.some(x=>x.overShoulder),events:s.events.map(x=>[x.type,x.detail])}
  })
  const stepTo=async tick=>{
    await p.evaluate(t=>raidTest.step(t-raidTest.state.tick),tick)
    const at=await read()
    assert.equal(at.tick,tick)
    return at
  }
  await p.goto(url)
  await p.waitForFunction(()=>!!window.raidTest)
  await shot('整备与片段')
  await click('counter');await film()
  const first=await read(),cobra=first.shots[0],frost=first.shots[1]
  console.log('尾追反杀',first.seed,first.tick,first.shots)
  assert.equal(first.mode,'track')
  assert.equal(cobra.kind,'cobra')
  assert.equal(frost.kind,'shoulder')
  assert.equal(first.seat,cobra.seat)
  assert.equal(first.tick,cobra.tick-216)
  await shot('追击机')
  const cue=await stepTo(cobra.tick)
  assert.ok(cue.events.some(x=>x[1]==='眼镜蛇反咬'))
  await stepTo(cobra.tick+85);await shot('眼镜蛇')
  await stepTo(cobra.tick+120);await shot('过失速')
  const launch=await stepTo(frost.tick)
  assert.ok(launch.events.some(x=>x[0]==='launch'&&x[1]==='越肩霜刃'))
  assert.ok(launch.round)
  await stepTo(frost.tick+14);await shot('背舱弹射')
  await stepTo(frost.tick+42);await shot('越肩回转')
  await p.keyboard.press('Space')
  await p.keyboard.press('ArrowLeft')
  const scrub=await read()
  assert.equal(scrub.tick,frost.tick+41)
  assert.equal(scrub.shots[1].kind,'shoulder')
  await p.selectOption('#chapters','counter-'+frost.tick)
  const entry=await read()
  assert.equal(entry.tick,frost.tick-237)
  assert.equal(entry.seat,frost.seat)
  assert.equal(entry.shots[0].kind,'shoulder')
  await click('exit')
  await click('feature');await film()
  const pass=await read()
  assert.equal(pass.mode,'chase');assert.equal(pass.shots,undefined)
  assert.ok(pass.tick>0)
  console.log('迎头交锋',pass.seed,pass.tick,pass.seat)
  await click('exit')
  await click('library');await p.waitForSelector('#showShoulder')
  await click('showShoulder');await film()
  assert.equal((await read()).shots[0].kind,'shoulder')
  await click('exit')
  await click('library');await p.waitForSelector('#showCobra')
  await click('showCobra');await film()
  const item=(await read()).shots[0]
  await stepTo(item.tick+42)
  await p.keyboard.press('t')
  const branch=await read()
  assert.equal(branch.phase,'sortie')
  assert.equal(branch.control,item.seat)
  assert.equal(branch.mode,'chase')
  assert.equal(branch.shots,undefined)
  await stepTo(item.tick+102)
  assert.equal((await read()).mode,'chase')
  console.log('接管',branch.seed,branch.tick,branch.control)
  await p.keyboard.press('p');await click('leave')
  await click('pilot')
  const status=await p.evaluate(async()=>{
    raidTest.step(150)
    const t=raidTest.record()
    await raidTest.review(t)
    return [raidTest.flow.phase,document.querySelectorAll('#chapters option[value^="counter-"]').length]
  })
  assert.deepEqual(status,['film',0])
  if(first.seed===64542){
    await click('exit')
    await click('library')
    await click('flyCounter')
    await p.waitForFunction(()=>raidTest.flow.phase==='sortie')
    const fly=await read()
    assert.equal(fly.tick,cobra.tick)
    assert.equal(fly.control,cobra.seat)
    assert.equal(fly.mode,'chase')
    await stepTo(cobra.tick+61)
    await shot('实战接管')
    await p.keyboard.press('p');await click('leave')
    for(const index of [3,4]){
      await click('library')
      await click('demo'+index);await film()
      assert.equal(await p.evaluate(()=>raidTest.state.config.rules),index===3?'R8':'R9')
      assert.equal((await read()).seed,87191)
      await click('exit')
    }
  }
  assert.deepEqual(errors,[])
  console.log('无反咬的短录像可独立打开')
}finally{await browser.close()}
