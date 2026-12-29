// Deterministic windowed shots. Dispatch only DOM events to the game
// canvas. Do not send desktop input, enter pointer lock or play audio.
import {windowedPage} from './windowed.mjs'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const dir=process.env.TRACE_DIR?process.env.TRACE_DIR+'/':fileURLToPath(new URL('../../.cache/e8-tracers/',import.meta.url))
await mkdir(dir,{recursive:true})
const errors=[]
try{
  const page=await windowedPage(browser,{viewport:{width:1440,height:810}})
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
  for(const [name,jet,gun,map,roll] of [
    ['straight','falcon','stream','coast',false],
    ['aurora','volt','stream','fjord',true],
    ['day','raven','classic','coast',true],
    ['linked','wisp','stream','fjord',true],
    ['heavy','orca','heavy','coast',false]
  ]){
    if(process.env.CASES&&!process.env.CASES.split(',').includes(name))continue
    const pack=name==='linked'?'PPFF----':'MMMMSSLB'
    await open('fly=free&seed=382&start=entry&kmh=780&map='+map+'&jet='+jet+'&gun='+gun+'&pack='+pack)
    await page.waitForFunction(()=>!!window.advance)
    await advance(40)
    await page.evaluate(()=>{
      const hud=document.querySelector('#hud')
      if(!document.getElementById('windowStart').hidden)
        hud.dispatchEvent(new MouseEvent('mousemove',{movementX:-60,clientX:720,clientY:405,bubbles:true}))
      hud.dispatchEvent(new MouseEvent('mousedown',{button:0,clientX:720,clientY:405,bubbles:true}))
    })
    if(roll)await page.keyboard.down('a')
    let log=''
    for(const ms of [200,200,100,100,80,100,100,100]){
      log=await advance(ms)
      if(ms===80){
        await shot(name+'-hud')
        await page.addStyleTag({content:'#hud,.flightBar,#windowStart{opacity:0!important}'})
      }
      if(ms===100&&log.includes('过热'))break
    }
    const weapon=gun==='stream'?'流光':gun==='heavy'?'雷鸣':'猎隼'
    assert.ok(log.includes(weapon))
    assert.match(log,gun==='stream'?/全速|过热/:gun==='heavy'?/待发/:/猎隼 机炮/)
    if(name==='linked')assert.match(log,/双岚 联动/)
    console.log(name,log.slice(-160))
    await shot(name)
    await page.evaluate(()=>window.dispatchEvent(new MouseEvent('mouseup',{button:0})))
    if(roll)await page.keyboard.up('a')
    assert.ok(await page.evaluate(()=>!document.pointerLockElement&&!Element.prototype.requestPointerLock))
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
