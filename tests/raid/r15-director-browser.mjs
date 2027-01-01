// Deterministic, muted coverage of a verified R14.1 selection on the R15
// page. Pass the path to one of the three original .raid.json selections.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const input=resolve(process.argv[2])
const tape=JSON.parse(readFileSync(input,'utf8').replace(/^\uFEFF/,''))
const seed=tape.config.seed
const out=resolve(process.env.RAID_SHOTS??'.cache/dir15',String(seed))
mkdirSync(out,{recursive:true})
const url=pathToFileURL(resolve(process.env.RAID_HTML??'dist/arena-r15/index.html')).href
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,
  args:['--mute-audio','--disable-background-networking']})
const p=await browser.newPage({viewport:{width:1220,height:760}})
p.setDefaultTimeout(40000)
await p.context().setOffline(true)
const errors=[]
p.on('pageerror',e=>{errors.push(e.message.slice(0,190))})
p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
const item=k=>p.locator('#missionLayer').locator('#'+k)
const flush=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))
const shot=async file=>{await flush();await p.screenshot({path:out+'/'+file+'.jpg',quality:88})}
const frame=()=>p.evaluate(()=>({tick:raidTest.state.tick,...raidTest.flow.cam}))
const run=async n=>{await p.evaluate(n=>raidTest.step(n),n);await flush();return frame()}
const tag=c=>[c.mode,c.focus,c.partner,c.projectile].join('/')
try{
  await p.goto(url+'?test&stepped&silent=1&holdFinish',{timeout:90000,waitUntil:'domcontentloaded'})
  await p.locator('#duelBtn').first().click()
  await item('library').click()
  await item('open').setInputFiles(input)
  await p.waitForFunction(()=>raidTest.flow.phase==='film'&&!raidTest.flow.dialog)
  assert.equal(await p.evaluate(()=>raidTest.state.config.seed),seed)
  const result=await p.evaluate(()=>{
    const shots=[],drops=[],hits=[],missing=[]
    let prior=''
    const length=raidTest.state.config.limit
    for(let n=0;n<length&&!raidTest.state.winner&&raidTest.state.tick<length;n++){
      raidTest.step(1)
      const s=raidTest.state,c=raidTest.flow.cam
      const sig=[c.focus,c.mode,c.partner,c.projectile].join('/')
      if(sig!==prior)shots.push({tick:s.tick,sig,round:c.projectile})
      prior=sig
      if(c.mode==='missile'&&!s.projectiles.some(q=>q.id===c.projectile&&!q.passed))missing.push(s.tick)
      for(const h of s.contacts)if(h.kind==='chaser'&&h.part&&h.power>0&&!h.splash&&h.target>=0)hits.push(h.id)
      for(const e of s.events)if((e.type==='kill'||e.type==='crash')&&!s.winner)drops.push({tick:s.tick,victim:e.target,shown:(c.focus===e.target||c.partner===e.target)&&c.mode!=='missile',sig})
    }
    for(const d of drops)d.hold=(shots.find(s=>s.tick>d.tick)?.tick??raidTest.state.tick)-d.tick
    const rides=shots.filter(s=>s.round!==undefined)
    return {cuts:shots.length-1,short:shots.filter((s,i)=>i&&s.tick-shots[i-1].tick<60),missing,drops,
      rides:rides.length,direct:rides.filter(s=>hits.includes(s.round)).length}
  })
  console.log('全局',seed,result)
  assert.deepEqual(result.missing,[])
  assert.deepEqual(result.short,[])
  assert.equal(result.rides,result.direct)
  assert.ok(result.drops.length&&result.drops.every(d=>d.shown&&d.hold>=78))
  await flush()
  const picks=item('show13Picks')
  const first=result.drops[0]
  const index=await picks.evaluate((menu,when)=>{
    const gap=o=>{
      const [m,s]=o.textContent.slice(0,5).split(':').map(Number)
      return Math.abs(60*m+s-when)
    }
    return [...menu.options].filter(o=>o.value.startsWith('beat-')).sort((a,b)=>gap(a)-gap(b))[0].value
  },Math.floor(first.tick/60))
  await picks.selectOption(index);await flush()
  const opening=await frame()
  assert.ok(opening.tick<first.tick)
  await run(first.tick-opening.tick-1)
  const before=await frame()
  assert.doesNotMatch(await item('show13Caption').textContent(),/击落|出局|获胜/)
  if(before.mode==='missile')assert.equal(before.renderedProjectile,before.projectile)
  await shot('approach')
  const contact=await run(1)
  await shot('impact')
  const fire=await run(17)
  await shot('fire')
  const tail=await run(20)
  await shot('hold')
  console.log('战术首架出局',index,opening,before,contact,fire,tail)
  assert.equal(contact.tick,first.tick)
  assert.equal(tail.tick,first.tick+37)
  assert.ok(contact.focus===first.victim||contact.partner===first.victim)
  assert.equal(tag(contact),tag(fire));assert.equal(tag(fire),tag(tail))
  if(before.mode!=='missile'&&(before.focus===first.victim||before.partner===first.victim))assert.equal(tag(before),tag(contact))
  await item('show13Angle').selectOption('wide');await flush()
  assert.equal((await run(10)).mode,'wide')
  // The R15 automatic highlight ends after 40 ticks of slow-motion
  // breakup, while recutting the same pick manually restores its old tail.
  const pick=await picks.evaluate(menu=>[...menu.options].find(o=>
    /^\d+$/.test(o.value)&&/击落|坠毁|误击/.test(o.textContent))?.value)
  assert.ok(pick)
  await picks.selectOption(pick);await flush()
  const start=await frame()
  assert.equal(start.tick,first.tick-150)
  const last=result.drops.filter(d=>d.tick<=first.tick+92).at(-1).tick+40
  const stop=await run(last-start.tick)
  assert.equal(stop.tick,last)
  assert.equal(await p.evaluate(()=>raidTest.flow.paused),true)
  await shot('highlight')
  await item('show13Angle').selectOption('wide');await flush()
  const manual=await run(last-start.tick)
  assert.equal(manual.mode,'wide')
  assert.equal(await p.evaluate(()=>raidTest.flow.paused),false)
  console.log('集锦导播停留至',last,'手动全景继续播放')
  assert.deepEqual(errors,[])
  console.log('PASS')
}catch(e){
  console.log(await frame().catch(()=>{}),errors)
  await shot('error').catch(()=>{})
  throw e
}finally{await browser.close()}
