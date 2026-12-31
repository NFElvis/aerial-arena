import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {lessons,lessonStart,lessonEnd} from '../../src/raid/lessons.ts'
const b=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking',
    '--autoplay-policy=no-user-gesture-required',...process.env.GPU?[]:['--use-angle=swiftshader','--enable-unsafe-swiftshader']]})
const out=resolve(process.env.RAID_SHOTS??'.cache/lead12/browser')
const main=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r12/index.html')).href
mkdirSync(out,{recursive:true})
const mobile=!!process.env.MOBILE
try{
  const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile})
  p.setDefaultTimeout(95000)
  await p.context().setOffline(true)
  const errors=[]
  p.on('pageerror',e=>{console.log('page error',e.message.slice(0,170),e.stack?.slice(0,290));errors.push(e.message.slice(0,195))})
  p.on('console',m=>{if(m.type()==='error'){console.log('error',m.text().slice(0,150));errors.push(m.text().slice(0,140))}})
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
  const click=name=>p.locator('#'+name).click(),key=k=>p.keyboard.press(k)
  const step=n=>p.evaluate(n=>raidTest.step(n),n)
  const shot=async name=>{
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(0)))))
    await p.screenshot({path:out+'/'+name+'.jpg',quality:94})
    console.log(name,await state())
  }
  const state=()=>p.evaluate(()=>{
    const {control,cam,phase,paused,dialog}=raidTest.flow,a=raidTest.state
    return [a.config.rules,a.config.seed,a.tick,phase,dialog,control,cam.focus,cam.mode,paused,a.p[0].tactics?.mode,Math.round(a.p[0].alpha*57.2958)]
  })
  const ready=mode=>p.waitForFunction(mode=>window.raidTest&&raidTest.flow.phase===mode&&!raidTest.flow.dialog,mode)
  await p.goto(main+'?test=1&stepped=1&silent=1&seed=3214106')
  await ready('base')
  await shot('hangar')
  const ids={surge:'Surge',hook:'Slice',talon:'Talon',salvo:'Salvo',shoulder:'Shoulder',pass:'Lance',cobra:'Cobra'}
  const times={hook:118,surge:53,pass:-45,talon:26,salvo:-54,cobra:58,shoulder:24}
  for(const k of (process.env.LESSONS||'hook surge talon pass salvo shoulder cobra').split(' ')){
    const item=lessons[k],start=lessonStart(k)
    await click('trial'+ids[k]);await ready('film')
    assert.equal((await state())[2],start)
    await p.locator('#exercise12').waitFor({state:'visible'})
    await step(item.at-start+times[k])
    await shot('cut-'+k)
    if(!mobile){
      await step(lessonEnd(k)-item.at-times[k]);assert.equal((await state())[8],true)
      await click('replay12');assert.equal((await state())[2],start)
    }
    await click('fly12');await ready('sortie')
    const a=await state()
    const handoff=item.at-({pass:98,salvo:114,shoulder:54}[k]??0)
    assert.equal(a[2],handoff);assert.equal(a[5],item.seat);assert.ok(a[8])
    if(k==='hook'||k==='pass')await shot('ready-'+k)
    if(mobile)await p.tap('#fly12')
    else await key('Space')
    assert.equal(await p.locator('#exercise12').isVisible(),false)
    await step(Math.max(1,item.at-handoff+times[k]))
    await shot('pilot-'+k)
    if(k==='hook'||k==='pass'||k==='talon'){
      await key('v');await key('v');await step(2)
      await shot('seat-'+k)
      await key('v')
      await step(lessonEnd(k)-(await state())[2])
      assert.equal((await state())[5],item.seat)
      await key('p')
      const score=p.locator('#lessonScore')
      assert.match(await score.innerText(),/自损.*对敌/)
      console.log('exercise',k,(await score.innerText()).split('\n')[0])
      await click('retryLesson')
      assert.equal((await state())[2],handoff)
      assert.equal((await state())[8],true);await key('s')
      assert.equal((await state())[8],false);await step(18)
      const tape=await p.evaluate(()=>raidTest.record())
      assert.equal(tape.format,'AA-R12')
      writeFileSync(out+'/take-'+k+'.raid.json',JSON.stringify(tape))
      await step(lessonEnd(k)-handoff-18)
      await key('p')
      assert.match(await score.innerText(),/上次/)
      if(k==='hook'||k==='pass')await shot('compare-'+k)
      await click('resume')
    }
    if((await state())[5]===-1)await click('exit')
    else {await key('p');await click('leave')}
    await ready('base')
  }
  await click('modeBattle');await shot('battle')
  console.log('errors',errors)
  assert.deepEqual(errors,[])
}finally{await b.close()}
