import {windowedPage} from './windowed.mjs'
// Offline acceptance after npm run build. Observe the actual compass,
// variometer and flap labels. No game state or flight model is imported.
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const errors=[]
async function open(kmh,touch=false){
  const page=await windowedPage(browser,{viewport:touch?{width:844,height:390}:{width:1280,height:720},
    hasTouch:touch,isMobile:touch})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('aa1.quality','0')
    localStorage.setItem('aa1.controlMode','mouse')
    // Software rendering can take longer than a pedal tap. Freeze only
    // performance.now at the first painted flight screen. Each sample
    // advances the ordinary game loop by a known number of milliseconds.
    const context=CanvasRenderingContext2D.prototype
    const {fillText,clearRect}=context
    context.clearRect=function(...args){
      if(this.canvas.id==='hud')window.painted={}
      return clearRect.apply(this,args)
    }
    context.fillText=function(text,...args){
      if(this.canvas.id==='hud'){
        const seen=window.painted??={}
        if(/^\d{3}°$/.test(text)){
          seen.heading=parseInt(text)
          if(!window.sample){
            let now=performance.now()
            Object.defineProperty(performance,'now',{configurable:true,value:()=>now})
            window.sample=async ms=>{
              const last=window.painted
              now+=ms
              await new Promise(requestAnimationFrame)
              if(window.painted===last)throw Error('仪表没有重绘')
              return window.painted
            }
          }
        }
        if(/^襟翼(?: \d+%|待放|收回中)$/.test(text))seen.flap=text
        if(/^(?:↑ |↓ )?\d+ m\/s$/.test(text))seen.climb=Number(text.match(/\d+/)[0])*(text.startsWith('↓')?-1:1)
      }
      return fillText.call(this,text,...args)
    }
  })
  const url=new URL('../../dist/index.html',import.meta.url)
  url.search='silent=1&quality=0&fly=free&map=coast&physics=realistic&start=entry&jet=falcon&pack=MMMMSSLB&kmh='+kmh
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.getElementById('loading')?.hidden&&!!window.sample)
  assert.match(await page.textContent('#flightEdition'),/试飞 E8/)
  return {page,sample:ms=>page.evaluate(ms=>window.sample(ms),ms)}
}

const delta=(from,to)=>(to-from+540)%360-180
try{
  const {page,sample}=await open(550)
  let reading=await sample(50)
  assert.equal(reading.heading,0)
  for(const [key,sign] of [['q',-1],['e',1]]){
    const start=reading.heading
    await page.keyboard.down(key)
    const held=await sample(500)
    await page.keyboard.up(key)
    assert.ok(sign*delta(start,held.heading)>=4,key+' 偏航方向或幅度错误')
    const after=[]
    for(const ms of [100,200,300,500,600]){
      reading=await sample(ms)
      after.push(reading.heading)
      // Compass text is rounded to the nearest degree.
      assert.ok(Math.abs(delta(held.heading,reading.heading))<=1,key+' 松舵后回摆 '+held.heading+' → '+after)
    }
    console.log(key,start,held.heading,after)
  }
  const before=reading.climb
  assert.ok(!reading.flap)
  await page.keyboard.press('f')
  const travel=await sample(200)
  assert.match(travel.flap,/^襟翼 [34]\d%$/)
  const extended=await sample(400)
  assert.match(extended.flap,/^襟翼 (?:[89]\d|100)%$/)
  const lifted=await sample(650)
  assert.ok(lifted.climb>=before+3,'展开后升速不足 '+before+' → '+lifted.climb)
  console.log('F',travel.flap,extended.flap,before,'→',lifted.climb,'m/s')
  await page.keyboard.press('f')
  assert.equal((await sample(100)).flap,'襟翼收回中')
  assert.equal((await sample(400)).flap,undefined)
  await page.close()

  for(const kmh of [916,1300]){
    const {page,sample}=await open(kmh,true)
    const button=page.locator('#tflaps')
    await button.tap()
    await sample(500)
    assert.equal(await button.getAttribute('aria-pressed'),'true')
    const value=await page.textContent('#flapRead')
    console.log('触屏',kmh,value)
    if(kmh===916)assert.ok(parseInt(value)>0&&parseInt(value)<25)
    else assert.equal(await button.getAttribute('data-state'),'wait')
    await button.tap()
    await sample(500)
    assert.equal(await button.getAttribute('data-state'),'idle')
    await page.close()
  }
  assert.deepEqual(errors,[])
  console.log('E8 离线键盘松舵、襟翼升速与触屏高速保护检查通过')
}finally{await browser.close()}
