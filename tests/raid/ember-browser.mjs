// Run the shipped page with system output muted. Do not set silent=1:
// the browser still has to decode and switch the three actual tracks.
import {createRequire} from 'node:module'
import {mkdir,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const output=process.env.RAID_SHOTS??'.cache/seat6'
await mkdir(output,{recursive:true})
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio',
    '--disable-background-networking','--no-first-run','--autoplay-policy=no-user-gesture-required']})
try{
  const p=await browser.newPage({viewport:{width:1160,height:690}})
  const errors=[]
  p.setDefaultTimeout(90000)
  p.on('pageerror',e=>{errors.push(e.message.slice(0,180));console.log('page error',e.message.slice(0,140))})
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,170))})
  const html=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r6/index.html')).href
  const click=id=>p.locator('#'+id).evaluate(b=>b.click())
  const ui=async()=>assert.doesNotMatch(await p.locator('body').innerText(),/林岚|小梁|签字|折锋|周衡|离群值|第七课/)
  await p.goto(html+'?test=1&stepped=1&seed='+(process.env.RAID_SEED??'7116'))
  await p.waitForFunction(()=>!!window.raidTest)
  await ui()
  await click('dossier');await ui();await click('done')
  await click('mix')
  await ui()
  for(const index of [0,1,2]){
    await click('song'+index)
    await p.waitForFunction(i=>raidTest.flow.song===i,index)
    console.log('试听',index+1)
  }
  await p.screenshot({path:output+'/mix.jpg',quality:93,animations:'disabled'})
  await click('score')
  assert.equal(await p.evaluate(()=>raidTest.flow.song),-1)
  await click('speech');await click('speech');await click('score')
  await click('done')
  assert.equal(await p.evaluate(()=>raidTest.flow.song),-1)
  await p.waitForFunction(()=>raidTest.flow.voices>=13)
  await click('solo');await click('auto')
  console.log('start',await p.evaluate(()=>raidTest.flow))
  let progression=[]
  for(let stage=0;stage<3;stage++){
    const step=await p.evaluate(i=>{
      for(let j=0;j<4000&&raidTest.state.phase.index<i&&!raidTest.state.winner;j++)raidTest.step(1)
      raidTest.step(1)
      return [raidTest.state.tick,raidTest.state.radio.cue]
    },stage)
    console.log('stage',stage,step,await p.evaluate(()=>raidTest.flow.song))
    await p.waitForFunction(i=>raidTest.flow.song===i,stage,{timeout:12000})
    progression.push(step)
  }
  console.log('实战切换',progression)
  await p.keyboard.press('p');await p.waitForFunction(()=>raidTest.flow.song===-1)
  assert.equal(await p.evaluate(()=>document.pointerLockElement),null)
  await p.goto(html+'?test=1&stepped=1&seed='+(process.env.RAID_SEED??'7116'))
  await p.waitForFunction(()=>!!window.raidTest)
  const reels=await p.evaluate(()=>JSON.parse(document.querySelector('#reels').textContent))
  for(const path of process.argv.slice(2))reels.push(JSON.parse(await readFile(path,'utf8')))
  for(const t of reels){
    const status=await p.evaluate(async x=>{
      await raidTest.review(x)
      const result=[raidTest.flow.phase,document.getElementById('toast').textContent]
      if(result[0]==='film')document.getElementById('exit').click()
      return result
    },t)
    console.log(t.format,t.config.seed,status[0])
    assert.equal(status[0],'film',status[1])
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
