// Exercise the real low-frame-rate resolution change in the stepped player.
// Capture the scene canvas before presentation — reading it after a screenshot
// is ambiguous because WebGL is allowed to discard the presented buffer.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const require=createRequire(import.meta.url)
const browser=await require(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio','--disable-background-networking','--no-first-run']
})
try{
  const page=await browser.newPage({viewport:{width:664,height:374}})
  page.setDefaultTimeout(90000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))})
  await page.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window)
    const probe=document.createElement('canvas')
    probe.width=12;probe.height=10
    const c=probe.getContext('2d',{willReadFrequently:true})
    window.raidResizeSamples=[]
    window.requestAnimationFrame=fn=>raf(t=>{
      const canvas=document.getElementById('scene'),before=canvas?.width
      fn(t)
      if(!before||canvas.width===before||window.raidTest?.flow.phase!=='sortie')return
      c.drawImage(canvas,0,0,12,10)
      const rgba=c.getImageData(0,0,12,10).data
      const peak=Math.max(...rgba.filter((v,i)=>i%4!==3))
      window.raidResizeSamples.push({before,after:canvas.width,peak})
    })
  })
  const html=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r7/index.html')).href
  await page.goto(html+'?test=1&stepped=1&silent=1&seed=7116')
  await page.waitForFunction(()=>!!window.raidTest)
  const samples=await page.evaluate(async()=>{
    document.getElementById('solo').click()
    document.getElementById('auto').click()
    // Two sustained windows under 45 fps trigger a real scale change.
    for(let n=0;n<32&&!window.raidResizeSamples.length;n++){
      window.raidTest.step(4)
      await new Promise(resolve=>requestAnimationFrame(resolve))
      await new Promise(resolve=>setTimeout(resolve,104))
    }
    return window.raidResizeSamples
  })
  assert.deepEqual(errors,[])
  assert.ok(samples.length,'没有触发动态分辨率调整')
  for(const {before,after,peak} of samples){
    assert.ok(before>after&&after>0)
    assert.ok(peak>10,'降分辨率的当帧，主画布在绘制后被清空')
    console.log('动态分辨率',before,'→',after,'当帧颜色峰值',peak)
  }
}finally{await browser.close()}
