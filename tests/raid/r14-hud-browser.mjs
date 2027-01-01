// Exercise the single-file R14 instruments on real, stepped sorties.
// Browser output is muted and offline. The only forced states are the
// simultaneous packet and leadership loss in the explicitly named frame.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,
  args:['--mute-audio','--disable-background-networking']})
const folder=resolve(process.env.RAID_SHOTS??'.cache/hud14')
mkdirSync(folder,{recursive:true})
const url=pathToFileURL(resolve(process.env.RAID_HTML??'dist/arena-r14/index.html')).href
const errors=[]
async function session(touch=false){
  const p=await browser.newPage({viewport:{width:1440,height:900},hasTouch:touch})
  p.setDefaultTimeout(17000)
  await p.context().setOffline(true)
  p.on('pageerror',e=>errors.push(e.message.slice(0,175)))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('外部请求')})
  await p.addInitScript(()=>{
    const api=CanvasRenderingContext2D.prototype,clear=api.clearRect,text=api.fillText
    window.ink14=[]
    api.clearRect=function(...args){
      if(this.canvas.id==='hud'&&this.canvas.getRootNode() instanceof ShadowRoot)window.ink14=[]
      return clear.apply(this,args)
    }
    api.fillText=function(...args){
      if(this.canvas.id==='hud'&&this.canvas.getRootNode() instanceof ShadowRoot)window.ink14.push(args[0])
      return text.apply(this,args)
    }
  })
  const root=p.locator('#missionLayer'),cmd=id=>root.locator('#'+id)
  const click=id=>p.locator('#'+id).first().click(),tap=id=>cmd(id).click(),key=k=>p.keyboard.press(k)
  const step=async(n=0)=>{
    await p.evaluate(n=>raidTest.step(n),n)
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(1)))))
    return p.evaluate(()=>ink14)
  }
  const shot=async name=>{
    const labels=await step()
    await p.screenshot({path:folder+'/'+name+'.jpg',quality:90})
    console.log(name,labels.filter(t=>typeof t==='string'&&/[蓝红求援接任集火余烬弹]/.test(t)).join(' / '))
    return labels
  }
  const home=async()=>{await key('p');await tap('lobbyBack');await p.locator('#duelBtn').first().waitFor()}
  const launch=async(seat,ace=false)=>{
    await click(ace?'emberBtn':'duelBtn');await cmd('pilot').waitFor()
    if(!ace){
      await cmd('team').locator('button').last().click()
      await cmd('redTeam').locator('button').last().click()
      await cmd('seat13').selectOption(String(seat))
    }
    await tap('pilot')
    await p.waitForFunction(()=>raidTest.flow.phase==='sortie'&&!raidTest.flow.dialog)
    await step(95)
    assert.equal(await p.evaluate(()=>raidTest.state.config.rules),'R14')
  }
  try{
    await p.goto(url+'?test&stepped&silent=1&seed='+(process.env.HUD_SEED??'3214106'),{timeout:90000,waitUntil:'domcontentloaded'})
    await launch(touch?3:0)
    const id=await p.evaluate(()=>raidTest.flow.control)
    assert.equal(id,touch?0:1)
    if(touch)await p.setViewportSize({width:844,height:390})
    await key('4');await step(16)
    const who=touch?'red':'blue'
    let lines=await shot(who+'-help')
    assert.ok(lines.includes('求援'))
    assert.ok(!lines.some(t=>String(t).includes('僚机收到')))
    await key('t');await step(10);await key('5');await step(16)
    lines=await shot(who+'-focus')
    assert.ok(lines.some(t=>t.includes(touch?'集火 蓝':'集火 红')))
    if(touch){
      await p.setViewportSize({width:667,height:375})
      await shot('touch-narrow')
    }
    await key('h')
    assert.equal((await step()).length,0)
    await key('h')
    assert.ok((await step()).length)
    await p.setViewportSize({width:1440,height:900})
    await home()
    if(!touch){
      await launch(4)
      assert.equal(await p.evaluate(()=>raidTest.flow.control),4)
      await p.evaluate(()=>{
        const s=raidTest.state
        s.p[0].y=-60;s.p[0].vy=-80
        raidTest.step(1)
        if(!s.events.some(e=>e.type==='command'&&e.actor===4))throw Error('红二未接任长机')
        s.comms[5]={intent:'cover',tag:'接应二号',tick:s.tick}
        s.comms[1]={intent:'flank',tag:'敌方短电文',tick:s.tick}
        s.requests[4]={kind:'help',tick:s.tick,targetId:0}
      })
      lines=await shot('forced-leadership')
      assert.ok(lines.includes('接应二号'))
      assert.ok(lines.some(t=>t.includes('新长机')))
      assert.ok(!lines.includes('敌方短电文'))
      await home()
      await launch(0,true);await key('4');await step(16)
      lines=await shot('ember')
      assert.ok(lines.includes('求援'))
      await step(395);await shot('ember-combat')
      await p.setViewportSize({width:844,height:390})
      await shot('ember-narrow')
    }
  }catch(e){
    console.log(await p.evaluate(()=>({flow:window.raidTest?.flow,ink:window.ink14})),errors)
    await p.screenshot({path:folder+'/error.jpg',quality:85}).catch(()=>{})
    throw e
  }finally{await p.close()}
}
try{
  await session()
  await session(true)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
