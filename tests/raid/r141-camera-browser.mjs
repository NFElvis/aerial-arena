// Inspect a real automatic terminal sequence, or supply a verified tape as
// the first argument. No desktop, sound device or network interaction.
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve,basename} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const url=pathToFileURL(resolve(process.env.RAID_HTML??'dist/arena-r141/index.html')).href
const input=process.argv[2],folder=resolve(process.env.RAID_SHOTS??'.cache/camera141',input?basename(input,'.raid.json'):'automatic')
mkdirSync(folder,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,
  args:['--mute-audio','--disable-background-networking']})
const p=await browser.newPage({viewport:{width:1152,height:720}})
await p.context().setOffline(true)
p.setDefaultTimeout(40000)
const errors=[]
p.on('pageerror',e=>{console.log(e.stack?.slice(0,420));errors.push(e.message.slice(0,148))})
p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
const root=p.locator('#missionLayer'),cmd=id=>root.locator('#'+id)
const tap=id=>cmd(id).click()
const flush=()=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(1)))))
const snapshot=()=>p.evaluate(()=>({tick:raidTest.state.tick,flow:raidTest.flow,classic:raidTest.classic}))
try{
  await p.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window)
    window.paintCosts=[]
    window.requestAnimationFrame=fn=>raf(now=>{
      const t=performance.now()
      try{return fn(now)}
      finally{
        const dt=performance.now()-t
        if(dt>2)window.paintCosts.push([Math.round(dt),window.raidTest?.classic?.cut,
          Math.round((window.raidTest?.classic?.elapsed??0)*100)/100])
      }
    })
  })
  await p.goto(url+'?test&silent=1&stepped&holdFinish&seed=51001',{timeout:90000,waitUntil:'domcontentloaded'})
  await p.locator('#duelBtn').first().click()
  if(input){
    await tap('library');await cmd('open').setInputFiles(resolve(input))
    await p.waitForFunction(()=>raidTest.flow.phase==='film'&&!raidTest.flow.dialog)
    await tap('show13Ending')
  }else{
    await tap('auto')
    await p.waitForFunction(()=>raidTest.flow.phase==='sortie'&&!raidTest.flow.dialog)
    await p.evaluate(()=>raidTest.step(14400))
  }
  if(input)await p.waitForFunction(()=>!!raidTest.classic)
  else await cmd('show13Skip').waitFor()
  await flush()
  const start=(await snapshot()).classic
  console.log('opening',start)
  assert.ok(start?.duration>0)
  const times=[0,...(start.route?[start.pre*.5]:[]),start.pre-.10,start.pre,start.pre+.19,start.pre+.93,
    ...(Number.isFinite(start.hero)?[start.hero+.24]:[]),start.duration]
  let prev=-1
  for(const [k,time] of times.entries()){
    await p.evaluate(time=>raidTest.advanceEnd(Math.max(0,time-raidTest.classic.elapsed)),time)
    await flush()
    const {classic:r,tick}=await snapshot()
    assert.ok(r&&r.renderTick>=prev)
    prev=r.renderTick
    assert.equal(tick,Math.floor(r.renderTick))
    assert.ok(r.eye.every(Number.isFinite))
    console.log('sample',k,r.cut,'elapsed',r.elapsed,'frame',r.renderTick)
    await p.screenshot({path:folder+'/'+k+'-'+r.cut+'.jpg',quality:90})
  }
  console.log('slowest paints, ms and seconds',await p.evaluate(()=>paintCosts.filter(r=>r[1]).sort((a,b)=>b[0]-a[0]).slice(0,6)))
  const menu=cmd(input?'show13Angle':'show13EndView')
  if(await menu.isVisible()&&await menu.locator('option').count()>1){
    await menu.selectOption({index:1});await flush()
    assert.equal((await snapshot()).classic,undefined)
    await menu.selectOption('director');await flush()
    assert.ok((await snapshot()).classic)
  }
  assert.deepEqual(errors,[])
  console.log('PASS')
}catch(e){
  console.log(errors,await snapshot().catch(()=>{}))
  await p.screenshot({path:folder+'/error.jpg',quality:88}).catch(()=>{})
  throw e
}finally{await browser.close()}
