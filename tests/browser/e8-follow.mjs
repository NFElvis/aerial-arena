// Deterministic windowed shots. Dispatch only DOM events to the game
// canvas. Do not send desktop input, enter pointer lock or play audio.
import {windowedPage} from './windowed.mjs'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--use-angle=swiftshader','--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const dir=process.env.TRACE_DIR?process.env.TRACE_DIR+'/':fileURLToPath(new URL('../../.cache/e8-follow/',import.meta.url))
await mkdir(dir,{recursive:true})
const errors=[]
try{
  const page=await windowedPage(browser,{viewport:{width:1280,height:720}})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/shader|webgl/i.test(m.text()))errors.push(m.text())})
  await page.addInitScript(()=>{
    localStorage.setItem('aa1.quality','2')
    localStorage.setItem('aa1.controlMode','mouse')
    const proto=CanvasRenderingContext2D.prototype,{fillText,clearRect}=proto
    proto.clearRect=function(...args){
      if(this.canvas.id==='hud')window.lines=[]
      return clearRect.apply(this,args)
    }
    proto.fillText=function(text,...args){
      if(this.canvas.id==='hud'){
        ;(window.lines??=[]).push(String(text))
        if(!window.advance&&/^\d{3}°$/.test(text)){
          let t=performance.now()
          Object.defineProperty(performance,'now',{value:()=>t})
          window.advance=async ms=>{
            t+=ms
            await new Promise(requestAnimationFrame)
            return window.lines.join('|')
          }
        }
      }
      return fillText.call(this,text,...args)
    }
  })
  async function open(query){
    const url=new URL(process.env.TRACE_PAGE??'../../dist/index.html',import.meta.url)
    url.search='silent=1&quality=2&'+query
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>document.getElementById('loading')?.hidden)
    assert.match(await page.innerText('#flightEdition'),/试飞 E8/)
    assert.ok(await page.evaluate(()=>!document.pointerLockElement&&!Element.prototype.requestPointerLock))
  }
  const shot=name=>page.screenshot({path:dir+name+'.png'})
  const advance=ms=>page.evaluate(n=>window.advance(n),ms)

  const enter=async query=>{
    await open(query)
    await page.waitForFunction(()=>!!window.advance)
    await advance(51)
    await page.evaluate(()=>{
      const h=document.querySelector('#hud')
      if(!document.getElementById('windowStart').hidden)
        h.dispatchEvent(new MouseEvent('mousemove',{movementX:-60,clientX:640,clientY:360,bubbles:true}))
    })
  }
  const fire=down=>page.evaluate(on=>{
    const h=document.querySelector('#hud')
    const type=on?'mousedown':'mouseup'
    ;(on?h:window).dispatchEvent(new MouseEvent(type,{button:0,clientX:640,clientY:360,bubbles:true}))
  },down)
  for(const [name,jet,map] of [['light','falcon','coast'],['dark','volt','fjord']]){
    await enter('fly=free&map='+map+'&start=entry&jet='+jet+'&gun=laser&kmh=780&pack=MMMMSSLB')
    if(name==='light')await page.keyboard.down('s')
    for(let i=0;i<4;i++)await advance(190)
    await fire(true)
    const live=await advance(210)
    assert.match(live,/照射中/)
    await shot(name+'-hud')
    await page.addStyleTag({content:'#hud{opacity:0!important}'})
    await shot(name)
    await fire(false)
    assert.doesNotMatch(await advance(60),/照射中/)
    if(name==='light')await page.keyboard.up('s')
  }
  await enter('fly=duel&map=coast&drill=trail&jet=falcon&gun=laser&pack=MMMMSSLB')
  await fire(true)
  let log=''
  for(let i=0;i<4;i++)log=await advance(180)
  assert.match(log,/命中|重击|重创/)
  await shot('on-target')
  await fire(false)
  await page.keyboard.press('Space')
  const ready=await advance(80)
  console.log(ready)
  assert.match(ready,/挂架 2[.]9s/)
  await shot('rack')
  for(let i=0;i<15;i++)await advance(200)
  const lock=await advance(100)
  console.log(lock)
  assert.match(lock,/锁定 0[.]/)
  await shot('lock')
  assert.match(await advance(220).then(()=>advance(220)),/已锁定/)
  await page.keyboard.press('Space')
  assert.match(await advance(100),/挂架 2[.]9s/)
  assert.deepEqual(errors,[])
  console.log('明暗背景、跟瞄照射、挂架与重新锁定通过')
}finally{await browser.close()}
