// Inspect the actual spectator overlay in an isolated, muted browser.
// Pass RAID_REEL for a different old recording (any R13/R14 three-on-three).
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const file=pathToFileURL(resolve(process.env.RAID_HTML??'dist/arena-r15/index.html')).href
const out=resolve(process.env.RAID_SHOTS??'.cache/hud15')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,
  args:['--mute-audio','--disable-background-networking',...(process.env.GPU?[]:['--use-angle=swiftshader','--enable-unsafe-swiftshader'])]})
try{
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.setDefaultTimeout(75000);await p.context().setOffline(true)
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,240))})
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected network')})
 await p.addInitScript(()=>{
   const c=CanvasRenderingContext2D.prototype
   const clear=c.clearRect,draw=c.fillText,arc=c.arc
   const active=ctx=>ctx.canvas.id==='hud'&&ctx.canvas.getRootNode() instanceof ShadowRoot
   const point=(ctx,x,y)=>{const {x:u,y:v}=ctx.getTransform().transformPoint({x,y});return [u/devicePixelRatio,v/devicePixelRatio]}
   c.clearRect=function(...a){if(active(this))window.overlay15={texts:[],rings:[]};return clear.apply(this,a)}
   c.fillText=function(t,x,y,...a){
     if(active(this))window.overlay15.texts.push([String(t),...point(this,x,y)])
     return draw.call(this,t,x,y,...a)
   }
   c.arc=function(x,y,r,...a){
     if(active(this)&&!x&&!y&&r>24)window.overlay15.rings.push([r,...point(this,x,y)])
     return arc.call(this,x,y,r,...a)
   }
 })
 const root=p.locator('#missionLayer'),get=id=>root.locator('#'+id)
 const render=async()=>{
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{raidTest.step(0);requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))})))
 }
 const shot=async(name,radar=true)=>{
   await render()
   const {texts,rings,cam,tick}=await p.evaluate(()=>({...overlay15,cam:raidTest.flow.cam,tick:raidTest.state.tick}))
   const deck=await get('deck').boundingBox()
   const ring=rings.sort((a,b)=>b[0]-a[0])[0]
   const seat=texts.find(([t])=>/^(红|蓝) [123]$/.test(t))
   const view=texts.find(([t])=>/(追尾|跟拍|全景|特写|座舱)视角|随弹 →|·  (追尾|跟拍|全景|特写|随弹|座舱)/.test(t))
   await p.screenshot({path:out+'/'+name+'.jpg',quality:91})
   console.log(name,JSON.stringify({tick,focus:cam.focus,seat,view,ring,deck}))
   if(radar){
     assert.ok(ring&&seat&&view,name)
     const [r,x,y]=ring
     assert.ok(x>=r&&x<p.viewportSize().width/3,name)
     if(deck)assert.ok(y+r<deck.y||x+r<deck.x,name+' radar overlap')
     if(deck)assert.ok(view[2]<deck.y||view[1]+130<deck.x,name+' card overlap')
   }
   return {texts,cam,seat,view}
 }
 await p.goto(file+'?test&stepped&silent=1',{waitUntil:'domcontentloaded',timeout:90000})
 await p.locator('#duelBtn').first().click()
 await get('pilot').waitFor()
 await get('team').locator('button').last().click()
 await get('redTeam').locator('button').last().click()
 await get('auto').click()
 await p.waitForFunction(()=>raidTest.flow.phase==='sortie'&&!raidTest.flow.dialog)
 await p.evaluate(()=>raidTest.step(48))
 const live=await shot('live-opening')
 assert.ok(live.texts.some(([t])=>t.includes('内置标杆')||t.includes('初训')))
 await get('exit').click()
 const tape=process.env.RAID_REEL?JSON.parse(readFileSync(process.env.RAID_REEL,'utf8')):
   await get('reels').evaluate(el=>JSON.parse(el.textContent).find(r=>r.config.seed===51007&&r.config.rules==='R14'&&r.config.map==='canyon'))
 assert.ok(tape)
 await p.evaluate(t=>raidTest.review(t),tape)
 await p.waitForFunction(()=>raidTest.flow.phase==='film'&&!raidTest.flow.dialog)
 const frame=(tick,id,mode,clean=false)=>p.evaluate(a=>raidTest.frame(...a),[tick,id,mode,clean])
 const frames=[[1440,900,0,'chase'],[1280,720,4,'track'],[1024,600,2,'wide'],[854,480,3,'portrait'],[667,375,5,'chase'],[568,320,1,'chase']]
 for(const [width,height,id,mode] of frames){
   await p.setViewportSize({width,height})
   await frame(920,id,mode)
   const info=await shot('film-'+width)
   const expected=['红 1','蓝 1','蓝 2','蓝 3','红 2','红 3'][id]
   assert.equal(info.seat[0],expected)
   if(tape.config.seed===51007&&!tape.config.roster&&!tape.config.redRoster)assert.ok(info.texts.some(([t])=>t==='A-01 隼影'))
 }
 await p.setViewportSize({width:1440,height:900})
 if(tape.config.seed===51007){
    await frame(1680,1,'missile')
    const missile=await shot('round')
    assert.equal(missile.cam.renderedProjectile,209733)
    assert.equal(missile.seat[0],'红 2')
    assert.match(missile.view[0],/随弹 → 蓝 1/)
    await frame(1922,1,'chase')
    await p.evaluate(()=>raidTest.step(12))
    const impact=await shot('loss')
    assert.equal(impact.cam.focus,1)
    assert.ok(impact.view[0].includes('出局'))
    assert.ok(impact.texts.some(([t])=>t.includes('击落')&&t.includes('蓝 1')))
    await frame(2300,1,'track')
    const switched=await shot('next')
    assert.notEqual(switched.cam.focus,1)
 }
 await frame(1250,1,'track',true)
 const {texts}=await shot('clean',false)
 assert.equal(texts.length,0)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
