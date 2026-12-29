import {windowedPage} from './windowed.mjs'
// Run against the built offline game. Capture text actually painted on the
// HUD and use visible controls to enter, take over and leave the new tour.
import assert from 'node:assert/strict'
import calibrated from '../../docs/reports/energy-e7.json' with {type:'json'}
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const page=await windowedPage(browser,{viewport:{width:1366,height:768}})
page.setDefaultTimeout(100000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const out=process.env.ENERGY_CHECK_DIR
if(out)mkdirSync(out,{recursive:true})
async function photo(label){
  if(out)await page.screenshot({path:join(out,label+'.jpg'),quality:92})
}
const ready=()=>page.waitForFunction(()=>document.getElementById('loading')?.hidden)
async function open(query){
  const url=new URL('../../dist/index.html',import.meta.url)
  url.search='silent=1&quality=0&'+query
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await ready()
}
async function resumeAndInspect(expect){
  await page.waitForSelector('#take',{state:'hidden'})
  await ready()
  if(!await page.isVisible('#paused'))await page.keyboard.press('Escape')
  await page.waitForSelector('#pauseZone')
  assert.match(await page.innerText('#pauseZone'),expect)
  console.log(await page.innerText('#pauseZone'))
}

try{
  await page.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype
    const {fillText,clearRect}=proto
    proto.clearRect=function(...a){
      if(this.canvas.id==='hud')window.comparison=[]
      return clearRect.apply(this,a)
    }
    proto.fillText=function(label,...a){
      if(this.canvas.id==='hud'&&label==='半圈航迹')window.trackSeen=true
      if(this.canvas.id==='hud'&&/^E[68]  /.test(label))window.comparison.push(label)
      return fillText.call(this,label,...a)
    }
  })
  await open('')
  assert.match(await page.innerText('#flightEdition'),/试飞 E8/)
  await photo('home')
  await open('hangar=jets&jet=orca&pack='+calibrated.pack)
  await page.waitForSelector('#energyTest')
  assert.match(await page.innerText('#prepTitle'),/苍鲸/)
  await photo('hangar')
  const profile=calibrated.samples.find(a=>a.jet==='orca')
  for(const [width,height] of [[844,390],[740,360],[640,360],[568,320],[524,320],[1024,768],[1366,768]]){
    await page.setViewportSize({width,height})
    await page.waitForFunction(()=>document.querySelector('#energyTest').getBoundingClientRect().width>0)
    const fits=await page.locator('.prepActions button:visible, .prepOptions button:visible, #curveOpen:visible').evaluateAll(items=>items.every(b=>{
      const r=b.getBoundingClientRect()
      return r.x>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
        b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&
        !items.some(other=>{
          if(other===b)return false
          const t=other.getBoundingClientRect()
          return Math.min(t.right,r.right)>Math.max(t.x,r.x)+1&&Math.min(t.bottom,r.bottom)>Math.max(t.y,r.y)+1
        })
    }))
    await page.waitForFunction(()=>{
      const list=document.querySelector('#prepChoices')
      const a=list.getBoundingClientRect(),b=list.querySelector('[aria-pressed=true]').getBoundingClientRect()
      return b.bottom<=a.bottom+1&&b.top>=a.top-1
    })
    await photo('menu-'+width)
    assert.ok(fits,'整备按钮越界或重叠 '+width)
    if(width!==1366&&width!==844&&width!==524)continue
    await page.click('#curveOpen')
    await page.waitForSelector('#envelope[open]')
    assert.match(await page.innerText('#curveJet'),/苍鲸/)
    assert.equal(await page.innerText('#curveTop'),profile.levelTopKmh+' km/h')
    assert.equal(await page.inputValue('#curveSpeed'),String(profile.burstKmh))
    assert.equal(await page.innerText('#curveBurst'),profile.burstRate.toFixed(1)+'°/秒')
    await photo('curve-'+width)
    assert.ok(await page.locator('#envelope').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'曲线横向越界 '+width)
    await page.click('#seekSteady')
    assert.equal(await page.innerText('#curveKmh'),String(profile.sustainKmh))
    assert.equal(await page.innerText('#curveHold'),profile.sustainRate.toFixed(1)+'°/秒')
    await page.click('#envelope [data-alt="3000"]')
    assert.notEqual(await page.innerText('#instantPeak'),String(profile.burstKmh))
    await page.locator('#curveSpeed').press('End')
    assert.equal(await page.innerText('#curveHold'),'无法保速')
    await page.click('#curvePlot',{position:{x:125,y:58}})
    assert.ok(Number(await page.inputValue('#curveSpeed'))<900)
    await page.keyboard.press('Escape')
    await page.waitForSelector('#envelope',{state:'hidden'})
    assert.ok(await page.isVisible('#energyTest'))
  }
  await page.click('#curveOpen')
  await page.click('#curveDemo')
  await page.waitForSelector('#chapters button')
  await ready()
  assert.equal(await page.innerText('#backLive'),'返回整备')
  assert.equal(await page.locator('#chapters button').count(),5)
  await page.locator('#chapters button').filter({hasText:'首秒抢角'}).click()
  await page.waitForFunction(()=>window.comparison?.filter(v=>v.includes('首秒')).length===2)
  const first=await page.evaluate(()=>window.comparison)
  const mark=profile.entry.marks[calibrated.hz]
  assert.equal(first[0],'E8  首秒  机头 '+mark.nose.toFixed(1)+'°  ·  航迹 '+mark.course.toFixed(1)+'°')
  assert.match(first[1],/^E6  首秒 .*机头 .*航迹 /)
  await photo('entry')
  await page.locator('#chapters button').filter({hasText:'转过 90°'}).click()
  await page.waitForFunction(()=>window.comparison?.filter(v=>v.includes('90° ')&&v.includes('秒')).length===2)
  const quarter=await page.evaluate(()=>window.comparison)
  const current=profile.turns.find(v=>v.kmh===916)
  for(const [i,r]of [current,profile.e6].entries()){
    assert.ok(quarter[i].startsWith((i?'E6':'E8')+'  90° '+r.quarter.toFixed(2)+' 秒'))
  }
  await photo('quarter')
  await page.locator('#chapters button').last().click()
  await page.waitForFunction(()=>window.comparison?.filter(v=>v.includes('出弯')).length===2)
  const lines=await page.evaluate(()=>window.comparison)
  assert.equal(await page.evaluate(()=>window.trackSeen),true)
  console.log('HUD',lines)
  assert.match(lines[0],/^E8  出弯/)
  assert.match(lines[1],/^E6  出弯/)
  const results=lines.map(line=>line.slice(2).match(/[\d.]+/g).map(Number))
  const target=profile.turns.find(r=>r.kmh===916)
  for(const [i,r] of [target,profile.e6].entries()){
    const height=Math.round(r.deltaHeight)
    const delta=height===0?'等高':(height>0?'升':'降')+Math.abs(height)+' 米'
    assert.ok(lines[i].endsWith(delta))
    assert.deepEqual(results[i].slice(0,2),[+r.sec.toFixed(2),Math.round(r.exit)])
  }
  assert.ok(results[0][0]>results[1][0]&&results[0][1]>results[1][1]) // Longer arc, more speed retained.
  await photo('half')
  await page.click('#backLive')
  await page.waitForSelector('#energyTest')
  assert.match(await page.innerText('#prepTitle'),/苍鲸/)
  await page.click('#energyTest')
  await page.waitForSelector('#chapters button')
  await ready()
  await page.click('#backLive')
  for(const jet of ['falcon','volt','wisp','raven']){
    const data=calibrated.samples.find(s=>s.jet===jet)
    const turn=data.turns.find(r=>r.kmh===916)
    await open('tour=coast&route=energy&jet='+jet+'&pack='+calibrated.pack)
    await page.waitForSelector('#chapters button')
    await page.locator('#chapters button').filter({hasText:'转过 90°'}).click()
    await page.waitForFunction(()=>window.comparison?.filter(s=>s.includes('90° ')&&s.includes('秒')).length===2)
    const quarter=await page.evaluate(()=>window.comparison)
    for(const [i,r]of [turn,data.e6].entries()){
      assert.ok(quarter[i].startsWith((i?'E6':'E8')+'  90° '+r.quarter.toFixed(2)+' 秒'))
    }
    assert.ok(quarter.every(s=>s.includes("km/h")))
    await photo(jet+'-90')
    await page.locator('#chapters button').last().click()
    await page.waitForFunction(()=>window.comparison?.filter(s=>s.includes('出弯')).length===2)
    const finish=await page.evaluate(()=>window.comparison)
    for(const [i,r]of [turn,data.e6].entries()){
      const mark=(i?'E6':'E8')+'  出弯 '+r.sec.toFixed(2)+' 秒  ·  '+Math.round(r.exit)+' km/h'
      assert.ok(finish[i].startsWith(mark),finish[i])
    }
    assert.ok(turn.sec!==data.e6.sec||turn.exit!==data.e6.exit)
    await photo(jet+'-180')
  }
  await open('hangar=jets&jet=falcon&pack=PPMMSSSS&curve=1')
  await page.waitForSelector('#envelope[open]')
  assert.match(await page.innerText('#curveJet'),/隼影/)
  assert.notEqual(await page.innerText('#curveTop'),calibrated.samples[0].levelTopKmh+' km/h')
  await page.click('#curveExit')
  await page.click('#curveOpen')
  await page.click('#envelope [data-alt="3000"]')
  await page.click('#seekSteady')
  const selectedSpeed=Number(await page.inputValue('#curveSpeed'))
  assert.ok((await page.innerText('#curveFly')).includes(String(selectedSpeed)))
  await photo('custom-speed')
  await page.click('#curveFly')
  await page.waitForSelector('#play')
  async function inspectPoint(){
    await resumeAndInspect(/自由飞行.*试飞 E8/)
    const flight=await page.locator('#inspectData b').allTextContents()
    assert.ok(Math.abs(parseInt(flight[0])-selectedSpeed)<90,flight.join(' '))
    assert.ok(Math.abs(parseInt(flight[1])-3000)<20)
    assert.equal(parseInt(flight[2]),100)
    assert.match(await page.innerText('#inspectName'),/隼影/)
  }
  await inspectPoint()
  await photo('custom-flight')
  await page.click('#restartMatch')
  await page.waitForSelector('#paused',{state:'hidden'})
  await inspectPoint()
  await page.click('#resumePrep')
  await page.waitForSelector('#curveOpen')
  await open('fly=free&map=coast&start=entry&jet=volt&pack='+calibrated.pack)
  await page.waitForSelector('#play')
  for(let i=0;i<2;i++){
    await resumeAndInspect(/自由飞行.*试飞 E8/)
    const point=await page.locator('#inspectData b').allTextContents()
    assert.ok(Math.abs(parseInt(point[0])-916)<55,point.join(' '))
    assert.ok(Math.abs(parseInt(point[1])-1500)<10)
    assert.equal(parseInt(point[2]),100)
    assert.match(await page.innerText('#inspectName'),/逐电/)
    if(!i){
      await page.click('#restartMatch')
      await page.waitForSelector('#paused',{state:'hidden'})
    }
  }
  await open('fly=free&map=coast&start=entry&jet=falcon&kmh=1200&pack='+calibrated.pack)
  await page.waitForSelector('#play')
  for(let i=0;i<2;i++){
    await resumeAndInspect(/自由飞行.*试飞 E8/)
    const point=await page.locator('#inspectData b').allTextContents()
    assert.ok(Math.abs(parseInt(point[0])-1200)<55,point.join(' '))
    assert.ok(Math.abs(parseInt(point[1])-1500)<10)
    if(!i){
      await page.click('#restartMatch')
      await page.waitForSelector('#paused',{state:'hidden'})
    }
  }
  await open('tour=coast&route=energy&jet=wisp&frame=245')
  await page.waitForFunction(()=>window.comparison?.length===2)
  await photo('turn')
  await page.click('#take')
  await resumeAndInspect(/试飞 E8/)
  await photo('takeover')
  await open('hangar=sky')
  if(await page.isVisible('#skyLaunch')){
    await photo('cup')
    await page.click('#skyPlayer')
    await page.click('#chooseGun')
    await page.click('#prepChoices [data-id=heavy]')
    assert.match(await page.innerText('#prepNote'),/0\.75/)
    assert.match(await page.innerText('#gearStats'),/14/)
    await page.click('#leavePrep')
    await page.click('#skyLaunch')
    await page.waitForSelector('#play')
    await resumeAndInspect(/首届规则/)
  }
  await open('hangar=arms&gun=heavy')
  await page.waitForSelector('#prepNote')
  assert.match(await page.innerText('#prepNote'),/E8.*0\.73/)
  assert.match(await page.innerText('#gearStats'),/16/)
  await open('watch=duel&bump=wing&frame=20')
  await page.waitForSelector('#take')
  await page.click('#take')
  await resumeAndInspect(/对战/)
  assert.doesNotMatch(await page.innerText('#pauseZone'),/试飞 E8/)
  assert.deepEqual(errors,[])
  console.log('energy browser OK')
}catch(error){
  console.error(errors)
  await photo('issue')
  throw error
}finally{await browser.close()}
