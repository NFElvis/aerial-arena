import {windowedPage} from './windowed.mjs'
// Offline UI acceptance. Read the real hangar, the touch controls, the HUD
// text painted on screen and the colour of the rendered beam. No game API.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import sharp from 'sharp'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const out=fileURLToPath(new URL('../../.cache/browser-e6/',import.meta.url))
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const errors=[]
const shot=(page,id)=>page.screenshot({path:join(out,id+'.png')})
const duel='fly=duel&drill=trail&jet=falcon&gun=laser&pack=MMSSNNFF'
async function open(query,touch=false){
  const viewport=touch?{width:844,height:390}:{width:1366,height:768}
  const page=await windowedPage(browser,{viewport,isMobile:touch,hasTouch:touch})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/shader|webgl/i.test(m.text()))errors.push(m.text())})
  await page.addInitScript(()=>{
    localStorage.setItem('aa1.quality','0')
    localStorage.setItem('aa1.controlMode','mouse')
    if(!location.search.includes('drill='))return
    const canvas=CanvasRenderingContext2D.prototype,{clearRect,fillText}=canvas
    canvas.clearRect=function(...args){
      if(this.canvas.id==='hud'){
        window.lines=[]
        window.hudBoxes=[]
      }
      return clearRect.apply(this,args)
    }
    canvas.fillText=function(text,...args){
      if(this.canvas.id==='hud'){
        window.lines??=[]
        window.lines.push(String(text))
        if(/^(?:命中|重创|重击|动力舱.*|目标已锁定|5\d\d m)$/.test(text)){
          const [x,y,maxWidth]=args,transform=this.getTransform()
          const p=new DOMPoint(x,y).matrixTransform(transform)
          const scale=innerWidth/this.canvas.width
          const width=Math.min(maxWidth??Infinity,this.measureText(text).width)*transform.a*scale
          const left=p.x*scale-(this.textAlign==='right'?width:this.textAlign==='center'?width/2:0)
          window.hudBoxes.push({text,left,right:left+width,y:p.y*scale})
        }
        // Freeze wall time after the first painted compass. Slow software
        // rendering must not consume a full heat cycle between screenshots.
        if(!window.sample&&/^\d{3}°$/.test(text)){
          let now=performance.now()
          Object.defineProperty(performance,'now',{configurable:true,value:()=>now})
          window.sample=async ms=>{
            const last=window.lines
            now+=ms
            await new Promise(requestAnimationFrame)
            if(window.lines===last)throw Error('飞行仪表没有重绘')
            return window.lines.join('|')
          }
        }
      }
      return fillText.call(this,text,...args)
    }
  })
  if(!touch)await page.mouse.move(24,40)
  const url=new URL('../../dist/index.html',import.meta.url)
  url.search='silent=1&quality=0&'+query
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.getElementById('loading')?.hidden)
  assert.match(await page.textContent('#flightEdition'),/试飞 E6/)
  if(query===duel)await page.waitForFunction(()=>!!window.sample)
  return page
}
const sample=(page,ms)=>page.evaluate(ms=>window.sample(ms),ms)
const info=async page=>[await page.innerText('#prepType'),await page.innerText('#prepNote')].join(' ')
async function card(page,part){
  await page.click('.packRow[data-part='+part+'] .partInfo')
  const text=await info(page)
  console.log(await page.innerText('#prepTitle'),text)
  return text
}
async function hangar(){
  const page=await open('hangar=arms&gun=laser')
  await page.waitForSelector('#gearStats')
  assert.match(await info(page),/持续激光/)
  const stats=await page.innerText('#gearStats')
  assert.match(stats,/40 点[\s\S]*1050 m[\s\S]*2\.5 秒[\s\S]*2 秒/)
  assert.doesNotMatch(stats,/回充|装填|容量/)
  await shot(page,'laser-card')
  for(const [gun,damage] of [['classic',2],['stream',2],['heavy',16]]){
    await page.click('#prepChoices [data-id='+gun+']')
    assert.equal(await page.innerText('#gearStats div:first-child b'),String(damage))
  }
  await page.click('#chooseMissile')
  const far=await card(page,'L')
  assert.match(far,/无预热和最低射程.*4800 米.*0\.6 秒.*峰速/)
  await shot(page,'horizon')
  const swift=await card(page,'S')
  assert.match(swift,/急转耗速快.*2180 米.*0\.6 秒/)
  assert.doesNotMatch(swift,/补射|补发/)
  await shot(page,'swift')
  const twin=await card(page,'D')
  assert.match(twin,/双轨齐射.*同时离架/)
  assert.doesNotMatch(twin,/错拍|两拍|第二枚/)
  assert.match(await page.innerText('.packRow[data-part=D] small'),/双轨齐射/)
  await shot(page,'twin')
  for(const part of ['M','N','R']){
    const note=await card(page,part)
    assert.match(note,/锁定 0\.6 秒，峰速 \d+ 米\/秒/)
    if(part==='N')assert.match(note,/正中 \d+ \/ 擦伤 \d+/)
  }
  await page.locator('.packPages button').filter({hasText:'吊舱与储备'}).click()
  assert.match(await card(page,'P'),/每对 4 点.*430 米交汇.*每轮结束后等待/)
  await page.click('#chooseGun')
  await page.click('#prepChoices [data-id=laser]')
  assert.equal(await page.innerText('#energyTest'),'靶场试射')
  await page.click('#energyTest')
  for(let round=0;round<2;round++){
    await page.waitForSelector('#play')
    await page.waitForFunction(()=>document.getElementById('loading')?.hidden)
    if(!await page.isVisible('#paused'))await page.keyboard.press('Escape')
    await page.waitForSelector('#pauseZone')
    assert.match(await page.innerText('#pauseZone'),/近距跟射.*试飞 E6/)
    if(!round){
      await page.click('#restartMatch')
      await page.waitForSelector('#paused',{state:'hidden'})
    }
  }
  await page.click('#resumePrep')
  await page.waitForSelector('#energyTest')
  assert.match(await info(page),/持续激光/)
  await page.close()
}
async function firstCup(){
  const page=await open('hangar=sky')
  await page.waitForSelector('#skyPlayer')
  await page.click('#skyPlayer')
  await page.click('#chooseGun')
  await page.click('#prepChoices [data-id=laser]')
  assert.ok(await page.isHidden('#energyTest'))
  assert.match(await info(page),/近距脉冲.*回充/)
  assert.match(await page.innerText('#gearStats'),/容量[\s\S]*48/)
  await shot(page,'cup-laser')
  await page.click('#prepChoices [data-id=heavy]')
  assert.equal(await page.innerText('#gearStats div:first-child b'),'14')
  assert.match(await info(page),/0\.75/)
  await page.click('#chooseMissile')
  assert.match(await card(page,'L'),/预热 9 秒.*1500 至 4800 米/)
  await shot(page,'cup-horizon')
  assert.match(await card(page,'S'),/补射/)
  assert.match(await card(page,'D'),/错拍双发/)
  await page.close()
}

// Count rows crossed by the turquoise beam in the space between the sight
// and the gun port. Compare the same part of the screen with trigger up.
async function cyanRows(buffer){
  const {data,info:{width:w,height:h}}=await sharp(buffer).removeAlpha().raw().toBuffer({resolveWithObject:true})
  let count=0
  for(let y=Math.floor(h*.43);y<h*.65;y++)for(let x=Math.floor(w*.42);x<w*.52;x++){
    const i=3*(w*y+x),r=data[i],g=data[i+1],b=data[i+2]
    if(g>156&&b>145&&g-r>30&&b-r>23&&g>b-18){count++;break}
  }
  return count
}
async function desktop(){
  const page=await open(duel)
  await sample(page,60)
  // Approach the centre from the menu in windowed mode. Requesting a
  // pointer lock can recenter the host cursor during a screenshot and
  // steer the plane away from this fixed 520 m reference shot.
  await page.mouse.move(683,384,{steps:4})
  await page.waitForSelector('#windowStart',{state:'hidden'})
  assert.ok(await page.evaluate(()=>!document.pointerLockElement))
  const idle=await cyanRows(await shot(page,'before'))
  await page.mouse.down()
  const first=await sample(page,300)
  assert.match(first,/照射中/)
  assert.doesNotMatch(first,/回充|装填|聚焦/)
  const early=await cyanRows(await shot(page,'laser-early'))
  const later=await sample(page,600)
  assert.match(later,/照射中/)
  assert.match(later,/000°/)
  assert.match(later,/命中/)
  const held=await cyanRows(await shot(page,'laser-held'))
  await page.mouse.up()
  const cooling=await sample(page,150)
  assert.match(cooling,/散热中/)
  const released=await cyanRows(await shot(page,'released'))
  console.log('星弦光束穿过的像素行',{idle,early,held,released})
  assert.ok(Math.min(early,held)>Math.max(idle,released)+24)
  await page.close()
}
async function clearSight(page){
  const boxes=await page.evaluate(()=>window.hudBoxes)
  const caption=boxes.filter(b=>/^(命中|重创|重击|动力舱)/.test(b.text))
  assert.ok(caption.length>=2,JSON.stringify(boxes))
  const x=Math.min(...caption.map(b=>b.left))-24,right=Math.max(...caption.map(b=>b.right))+24
  const y=caption[0].y
  // The centred trail drill puts the sight near (422,160) at 844 × 390.
  const avoid=[{left:386,right:458,y:160,half:36}]
  for(const box of boxes){
    if(box.text==='目标已锁定')avoid.push({...box,half:10})
    if(/^5\d\d m$/.test(box.text))avoid.push({...box,right:box.left+70,half:13})
  }
  assert.ok(avoid.length>1,JSON.stringify(boxes))
  for(const item of avoid)assert.ok(right<item.left||x>item.right||Math.abs(y-item.y)>16+item.half,
    '命中条与瞄准信息重叠 '+JSON.stringify(boxes))
  console.log('触控命中条',Math.round(x),Math.round(right),Math.round(y))
}
async function mobile(){
  const page=await open(duel,true)
  await sample(page,100)
  assert.ok(await page.isHidden('#treload'))
  assert.equal(await page.textContent('#roundsRead'),'0%')
  const r=await page.locator('#tf').boundingBox()
  const session=await page.context().newCDPSession(page)
  const finger={x:r.x+r.width/2,y:r.y+r.height/2,id:1}
  const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  await touch('touchStart',finger)
  await sample(page,500)
  const heat=await page.textContent('#roundsRead')
  assert.match(heat,/^\d+%$/)
  assert.ok(parseInt(heat)>=18&&parseInt(heat)<=22,heat)
  await shot(page,'touch-laser')
  await clearSight(page)
  for(const ms of [600,600,500,400])await sample(page,ms)
  assert.equal(await page.textContent('#roundsRead'),'过热')
  await shot(page,'touch-hot')
  await clearSight(page)
  await touch('touchEnd')
  for(const ms of [600,600,600,300])await sample(page,ms)
  assert.equal(await page.textContent('#roundsRead'),'0%')
  console.log('触控星弦',heat,'→ 过热 → 0%')
  await page.close()
}
try{
  await desktop()
  await mobile()
  await hangar()
  await firstCup()
  assert.deepEqual(errors,[])
  console.log('E6 离线武器与首届对照检查通过',out)
}catch(error){
  console.error(errors)
  for(const context of browser.contexts())for(const page of context.pages())await shot(page,'issue').catch(()=>{})
  throw error
}finally{await browser.close()}
