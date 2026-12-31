// Use the actual release with WebGL, audio muted at the browser boundary.
// All key events stay inside this headless tab. No OS input is generated.
import {createRequire} from 'node:module'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const out=process.env.RAID_SHOTS??'.cache/cinema7'
await mkdir(out,{recursive:true})
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required','--no-first-run']})
try{
  const p=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  p.setDefaultTimeout(100000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,170))})
  await p.goto(pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r7/index.html')).href+'?test=1&stepped=1')
  await p.waitForFunction(()=>!!window.raidTest)
  const click=async id=>p.locator('#'+id).evaluate(b=>b.click())
  const view=()=>p.evaluate(()=>({focus:raidTest.flow.cam.focus,mode:raidTest.flow.cam.mode,
    phase:raidTest.flow.phase,team:raidTest.state.config.team.length,control:raidTest.flow.control,
    seed:raidTest.state.config.seed,paused:raidTest.flow.paused,tick:raidTest.state.tick,
    cinema:document.getElementById('cinema').getAttribute('aria-pressed')==='true'}))
  const shot=async label=>{
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    await p.screenshot({path:out+'/'+label+'.jpg',quality:94,animations:'disabled'})
  }
  await shot('brief')
  assert.equal((await view()).team,2)
  for(const id of ['feature','pass0','pass2']){
    if(id!=='feature'){await click('library');await p.waitForSelector('#'+id)}
    await click(id)
    await p.waitForFunction(()=>raidTest.flow.phase==='film')
    const entry=await view()
    console.log(id,entry)
    assert.ok(entry.tick>0&&entry.cinema&&entry.mode==='chase'&&entry.focus>0&&!entry.paused)
    const step=n=>p.evaluate(n=>raidTest.step(n),n)
    await step(221)
    const charge=await p.evaluate(()=>raidTest.state.p[0].arsenal)
    assert.equal(charge?.kind,'lance')
    assert.equal(charge.target,entry.focus)
    await shot(id+'-charge')
    await step(25)
    assert.ok(await p.evaluate(()=>raidTest.state.events.some(e=>e.type==='launch'&&e.weapon==='lance')))
    const flight=await p.evaluate(()=>{
      const b=raidTest.state.p[0],a=raidTest.state.p[raidTest.flow.cam.focus]
      return Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
    })
    const delay=Math.max(3,Math.round(flight/142)+10)
    await step(delay);await shot(id+'-pass')
    await step(40)
    await shot(id+'-reply')
    if(id==='pass0'){
      await p.evaluate(()=>raidTest.frame(raidTest.state.tick,0,'portrait',true))
      await shot('panel')
    }
    if(id==='feature'){
      await p.keyboard.press('b');assert.equal((await view()).cinema,false)
      await p.keyboard.press('Space');assert.equal((await view()).paused,true)
      await p.keyboard.press('b')
      await p.evaluate(()=>{const el=document.querySelector('#chapters');el.value=el.options[1].value;el.dispatchEvent(new Event('change'))})
      const branch=await view()
      assert.ok(branch.cinema&&!branch.paused&&branch.tick>0)
      await p.keyboard.press('t')
      const taken=await view()
      assert.equal(taken.phase,'sortie');assert.equal(taken.control,branch.focus);assert.ok(!taken.cinema)
      assert.equal(taken.tick,branch.tick)
      await step(6)
      await shot('takeover')
      await p.keyboard.press('p');await click('leave')
    }else await click('exit')
  }
  for(const [width,height] of [[1536,864],[390,844],[840,390]]){
    await p.setViewportSize({width,height})
    await shot('menu-'+width)
    const ok=await p.evaluate(()=>{
      const a=document.querySelector('#auto').getBoundingClientRect()
      const b=document.querySelector('#feature').getBoundingClientRect()
      return a.bottom<b.top+1&&b.left>=0&&b.right<=innerWidth
    })
    assert.ok(ok,'启动按钮重叠 '+width)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
