// Check the built page in windowed mode. The only input is a DOM event
// on the flight canvas. No native mouse motion, pointer lock or audio.
import assert from 'node:assert/strict'
import {windowedPage} from './windowed.mjs'
import {pathToFileURL} from 'node:url'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
const errors=[]
const url=process.argv[2]?pathToFileURL(process.argv[2]):new URL('../../dist/index.html',import.meta.url)
url.search='silent=1&quality=0&fly=free&view=cockpit&map=coast&physics=realistic&start=entry&jet=falcon&pack=MMMMSSLB'
try{
  const page=await windowedPage(browser,{viewport:{width:1280,height:720}})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('aa1.quality','0')
    localStorage.setItem('aa1.controlMode','mouse')
    const context=CanvasRenderingContext2D.prototype
    const {moveTo,fillText,clearRect}=context
    // Observe the glass in combinerHud.ts. The triangle at (0,96) is
    // the bank pointer, whose physical scale stops at ±60 degrees.
    let painted={ticks:[]}
    context.clearRect=function(...args){
      if(this.canvas.id==='hud')painted={ticks:[]}
      return clearRect.apply(this,args)
    }
    context.moveTo=function(x,y){
      if(this.canvas.id==='hud'){
        if(y===-68&&x>25)painted.ticks.push(x)
        if(x===0&&y===96){
          const {a,b}=this.getTransform()
          painted.bank=-Math.atan2(b,a)*180/Math.PI
        }
      }
      return moveTo.call(this,x,y)
    }
    context.fillText=function(text,...args){
      if(this.canvas.id==='hud'&&/^\d{3}°$/.test(text)){
        painted.heading=parseInt(text)
        if(!window.sample){
          // Advance the live fixed-step loop only at requested times.
          let now=performance.now()
          Object.defineProperty(performance,'now',{value:()=>now})
          window.sample=async ms=>{
            const last=painted
            now+=ms
            await new Promise(requestAnimationFrame)
            if(last===painted)throw Error('仪表没有重绘')
            const {heading,bank,ticks:[x,next]}=painted
            if(![heading,bank,x,next].every(Number.isFinite)||next<=x)
              throw Error('未检测到座舱坡度指针或航向刻度 '+JSON.stringify(painted))
            // Interpolate between 5° graduations. The rounded readout
            // alone cannot distinguish a small correction from no input.
            const offset=5*x/(next-x)
            const yaw=5*Math.round((heading+offset)/5)-offset
            if(Math.abs(yaw-heading)>.501)throw Error('航向刻度与读数不符')
            return {yaw,bank}
          }
        }
      }
      return fillText.call(this,text,...args)
    }
  })
  // A slow sweep and a single movement with the same travel must
  // both work. They follow different input histories at 60 Hz.
  const cases=[
    // entry km/h, pixels per event, consecutive frames, maximum bank
    [550,10,1,1],[550,20,1,1],[550,50,1,5],[550,240,1,null],
    [916,4,5,1],[666,1,20,1],[916,1,20,1]
  ]
  const results=[]
  for(const [kmh,step,count,limit] of cases)for(const sign of [1,-1]){
    url.searchParams.set('kmh',String(kmh))
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>document.getElementById('loading')?.hidden&&!!window.sample)
    assert.match(await page.innerText('#flightEdition'),/试飞 E8/)
    const samples=await page.evaluate(async ({dx,count})=>{
      if(document.pointerLockElement||Element.prototype.requestPointerLock)throw Error('锁鼠未禁用')
      // Start 1 ms inside a simulation step to avoid rounding a frame
      // boundary down and coalescing the first two one-pixel inputs.
      const readings=[await window.sample(51)]
      const hud=document.getElementById('hud')
      for(let i=1;i<=count;i++){
        hud.dispatchEvent(new MouseEvent('mousemove',{
          movementX:dx,clientX:innerWidth/2+i*dx,clientY:innerHeight/2,bubbles:true
        }))
        readings.push(await window.sample(1000/60))
      }
      // Include the first ten frames after release. In the original
      // regression the aircraft kept rolling after the mouse stopped.
      for(let i=0;i<10;i++)readings.push(await window.sample(1000/60))
      for(let i=count+10;i<90;i+=6)readings.push(await window.sample(Math.min(6,90-i)*1000/60))
      return readings
    },{dx:sign*step,count})
    const start=samples[0]
    assert.ok(Math.abs(start.bank)<.1&&Math.abs(start.yaw)<.1,'初始状态未平飞')
    const peak=Math.max(...samples.map(s=>Math.abs(s.bank)))
    const turn=Math.max(...samples.map(s=>sign*s.bank))
    const final=sign*((samples.at(-1).yaw-start.yaw+540)%360-180)
    const label=kmh+' km/h  '+sign*step+' px × '+count
    results.push({label,peak,turn,final,limit,travel:step*count})
    console.log(label,'采样最大坡度',peak.toFixed(3)+'°','航向变化',(sign*final).toFixed(2)+'°')
  }
  assert.deepEqual(errors,[])
  for(const {label,peak,turn,final,limit,travel} of results){
    if(limit!==null){
      assert.ok(peak<=limit,label+' 微调造成过大滚转 '+peak)
      assert.ok(final>.07*travel&&final<.14*travel,label+' 微调航向响应异常 '+final)
    }else{
      assert.ok(turn>=30&&final>=6,label+' 大幅输入未能压坡转向')
    }
  }
  console.log('E8 离线鼠标微调与大幅转弯检查通过')
}finally{await browser.close()}
