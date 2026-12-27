// Run against the built offline game. Capture text actually painted on the
// HUD and use visible controls to enter, take over and leave the new tour.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const page=await browser.newPage({viewport:{width:1366,height:768}})
page.setDefaultTimeout(60000)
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
      if(this.canvas.id==='hud'&&/^(新版|首届)  /.test(label))window.comparison.push(label)
      return fillText.call(this,label,...a)
    }
  })
  await open('')
  assert.match(await page.innerText('#flightEdition'),/试飞 E1/)
  await photo('home')
  await open('hangar=jets&jet=orca')
  await page.waitForSelector('#energyTest')
  assert.match(await page.innerText('#prepTitle'),/苍鲸/)
  await photo('hangar')
  for(const [width,height] of [[844,390],[740,360],[640,360],[568,320],[524,320],[1024,768],[1366,768]]){
    await page.setViewportSize({width,height})
    await page.waitForFunction(()=>document.querySelector('#energyTest').getBoundingClientRect().width>0)
    const fits=await page.locator('.prepActions button:visible, .prepOptions button:visible').evaluateAll(items=>items.every(b=>{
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
  }
  await page.click('#energyTest')
  await page.waitForSelector('#chapters button')
  await ready()
  assert.equal(await page.innerText('#backLive'),'返回整备')
  await page.locator('#chapters button').last().click()
  await page.waitForFunction(()=>window.comparison?.filter(v=>v.includes('秒')).length===2)
  const lines=await page.evaluate(()=>window.comparison)
  assert.equal(await page.evaluate(()=>window.trackSeen),true)
  console.log('HUD',lines)
  const [[time,speed],[oldTime,oldSpeed]]=lines.map(line=>line.match(/[\d.]+/g).map(Number))
  assert.ok(time<oldTime&&speed<916&&oldSpeed>916)
  await photo('half')
  await page.click('#backLive')
  await page.waitForSelector('#energyTest')
  assert.match(await page.innerText('#prepTitle'),/苍鲸/)
  await open('tour=coast&route=energy&jet=wisp&frame=245')
  await page.waitForFunction(()=>window.comparison?.length===2)
  await photo('turn')
  await page.click('#take')
  await resumeAndInspect(/试飞 E1/)
  await photo('takeover')
  await open('hangar=sky')
  if(await page.isVisible('#skyLaunch')){
    await photo('cup')
    await page.click('#skyLaunch')
    await page.waitForSelector('#play')
    await resumeAndInspect(/首届规则/)
  }
  assert.deepEqual(errors,[])
  console.log('energy browser OK')
}catch(error){
  console.error(errors)
  await photo('issue')
  throw error
}finally{await browser.close()}
