// Deterministic windowed shots. Dispatch only DOM events to the game
// canvas. Do not send desktop input, enter pointer lock or play audio.
import {windowedPage} from './windowed.mjs'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const dir=fileURLToPath(new URL('../../.cache/e7-shots/',import.meta.url))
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
    const url=new URL('../../dist/index.html',import.meta.url)
    url.search='silent=1&quality=2&'+query
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>document.getElementById('loading')?.hidden)
    assert.match(await page.innerText('#flightEdition'),/试飞 E8/)
    assert.ok(await page.evaluate(()=>!document.pointerLockElement&&!Element.prototype.requestPointerLock))
  }
  const shot=name=>page.screenshot({path:dir+name+'.jpg',quality:96})
  const advance=ms=>page.evaluate(n=>window.advance(n),ms)
  for(const jet of ['falcon','volt','raven','orca','wisp']){
    await open('fly=duel&drill=trail&jet='+jet+'&gun=stream&pack=MMSSNNFF')
    await page.waitForFunction(()=>!!window.advance)
    await advance(40)
    await page.evaluate(()=>{
      const hud=document.querySelector('#hud')
      const emit=type=>hud.dispatchEvent(new MouseEvent(type,{button:0,clientX:720,clientY:405,bubbles:true}))
      if(!document.getElementById('windowStart').hidden)
        hud.dispatchEvent(new MouseEvent('mousemove',{movementX:-60,clientX:720,clientY:405,bubbles:true}))
      emit('mousedown')
    })
    let hit=false
    for(const ms of [250,200,150,100,100,100,100,100,100]){
      const log=await advance(ms)
      const seen=log.match(/−\d+/g)
      if(seen&&/命中|重击|重创/.test(log))hit=true
      console.log(ms,seen,log.match(/\d+°/g)?.[0])
      const index=await page.evaluate(()=>window.shot=(window.shot??0)+1)
      if(index===4||index===6)await shot('stream-'+jet+'-'+index)
    }
    await page.evaluate(()=>window.dispatchEvent(new MouseEvent('mouseup',{button:0})))
    assert.ok(hit,jet+' 未检测到实弹伤害读数')
  }
  for(const jet of ['raven','falcon','volt','orca','wisp']){
    await open('hangar=jets&jet='+jet+'&pose=detail&gun=stream')
    await page.waitForSelector('#modelViewer')
    await page.evaluate(()=>new Promise(ok=>{
      let n=6
      const next=()=>--n?requestAnimationFrame(next):ok()
      requestAnimationFrame(next)
    }))
    await shot(jet)
    // Save the rendered airframe without the turntable toolbar for the
    // optional standalone flight selector. Keep the normal UI shot above.
    await page.addStyleTag({content:'.turntable > :not(canvas){visibility:hidden!important}'})
    const viewer=page.locator('#modelViewer')
    await viewer.screenshot({path:dir+'portrait-'+jet+'.jpg',quality:94})
    await page.locator('#poseRear').evaluate(button=>button.click())
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
    await viewer.screenshot({path:dir+'tail-'+jet+'.jpg',quality:93})
  }
  assert.deepEqual(errors,[])
  console.log('五机特写和流光命中通过')
}finally{await browser.close()}
