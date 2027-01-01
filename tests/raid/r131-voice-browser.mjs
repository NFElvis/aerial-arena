// Run on a finished R13.1 single file. Chromium is muted at the device,
// never inside the game. Observe the actual decoded source and gain path.
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const url=pathToFileURL(resolve(process.env.RAID_HTML??'dist/arena-r131/index.html')).href
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,
  args:['--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
await page.context().setOffline(true)
page.setDefaultTimeout(18000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message.slice(0,170)))
page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('外部请求')})
const samples=Object.fromEntries(['zh','en','ru','yuuka-zh','yuuka-en','yuuka-ja'].map(id=>[
  readFileSync('assets/cockpit-voice/'+id.replace('-','/')+'/engine.mp3').toString('base64'),id]))
await page.addInitScript(samples=>{
  const tags=new WeakMap(),events=new WeakMap(),routes=new WeakMap()
  const probe=window.voiceProbe={preloaded:[],lines:[]}
  const decode=BaseAudioContext.prototype.decodeAudioData
  BaseAudioContext.prototype.decodeAudioData=function(bytes,...rest){
    const name=bytes.byteLength<=24576&&samples[btoa(String.fromCharCode(...new Uint8Array(bytes)))]
    const job=decode.call(this,bytes,...rest)
    if(name)job.then(buffer=>{tags.set(buffer,name);probe.preloaded.push(name)},()=>{})
    return job
  }
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(to,...args){
    if(to instanceof AudioNode)routes.set(this,to)
    return connect.call(this,to,...args)
  }
  const api=AudioBufferSourceNode.prototype,start=api.start,stop=api.stop
  api.start=function(at=0,...args){
    const language=tags.get(this.buffer)
    if(language){
      const ctx=this.context
      const item={language,at,peak:0,source:0,stopped:null,gain:0,output:false}
      const bus=routes.get(routes.get(this))
      const analyser=ctx.createAnalyser(),voice=ctx.createAnalyser()
      analyser.fftSize=voice.fftSize=2048
      connect.call(bus,analyser);connect.call(this,voice)
      const wave=new Float32Array(analyser.fftSize)
      const sample=()=>{
        analyser.getFloatTimeDomainData(wave)
        let gain=1,node=bus
        for(let i=0;node&&i<12;i++){
          if(node.gain)gain*=node.gain.value
          if(node===ctx.destination)item.output=true
          node=routes.get(node)
        }
        if(ctx.currentTime>=at+.12&&ctx.state==='running'&&item.output){
          item.gain=Math.max(item.gain,gain)
          for(const v of wave)item.peak=Math.max(item.peak,Math.abs(v))
          voice.getFloatTimeDomainData(wave)
          for(const v of wave)item.source=Math.max(item.source,Math.abs(v))
        }
      }
      const timer=setInterval(sample,16)
      this.addEventListener('ended',()=>{
        clearInterval(timer)
        bus.disconnect(analyser)
        item.ended=ctx.currentTime
      },{once:true})
      events.set(this,item);probe.lines.push(item)
    }
    return start.call(this,at,...args)
  }
  api.stop=function(at,...args){
    const item=events.get(this)
    if(item)item.stopped=at??this.context.currentTime
    return stop.apply(this,arguments)
  }
},samples)
const ui=id=>page.locator('#'+id).first(),click=id=>ui(id).click()
const mission=id=>page.locator('#missionLayer').locator('#'+id)
const tap=id=>mission(id).click()
const press=key=>page.keyboard.press(key)
const logs=()=>page.evaluate(()=>voiceProbe.lines)
const settings=async(language,volume=85)=>{
  await click('settingsButton');await click('audioTab')
  await ui('audio').check()
  await ui('alertPack').selectOption(language.startsWith('yuuka')?'yuuka':'standard')
  await ui('alertLanguage').selectOption(language)
  await ui('alertsLevel').evaluate((a,v)=>{a.value=String(v);a.dispatchEvent(new Event('input',{bubbles:true}))},volume)
  await click('closeBtn')
}
const enter=async(boss=false,red=false)=>{
  await click(boss?'emberBtn':'duelBtn')
  if(red)await mission('seat13').selectOption('3')
  await tap('pilot')
  await page.waitForFunction(()=>raidTest.flow.phase==='sortie'&&raidTest.flow.control>=0)
  await page.evaluate(()=>raidTest.step(1))
  return page.evaluate(()=>raidTest.flow.control)
}
// Stepped mode only injects the real engine-failure condition. Sound is
// reached through ordinary simulation and mixing, never a preview button.
const damage=()=>page.evaluate(()=>{
  const id=raidTest.flow.control>=0?raidTest.flow.control:raidTest.flow.cam.focus
  raidTest.state.p[id].engine=1
  raidTest.step(1)
})
const line=async language=>{
  const n=(await logs()).length
  await damage()
  await page.waitForFunction(i=>{
    const x=voiceProbe.lines[i]
    return x?.output&&x.gain>.001&&x.peak>.01&&x.source>.01
  },n,{timeout:6000})
  const item=(await logs())[n]
  assert.equal(item.language,language)
  return n
}
const quiet=async()=>{
  const n=(await logs()).length
  await damage()
  await page.waitForTimeout(450)
  assert.equal((await logs()).length,n)
}
const pause=async()=>{
  await press('p');await mission('resume').waitFor()
  assert.ok(await page.evaluate(()=>raidTest.flow.paused))
}
const home=async()=>{await pause();await tap('lobbyBack');await ui('settingsButton').waitFor()}
try{
  await page.goto(url+'?test&stepped&seed=139342',{timeout:95000,waitUntil:'domcontentloaded'})
  await settings('zh')
  assert.equal(await enter(),1)
  const cn=await line('zh')
  await pause()
  await page.waitForFunction(i=>voiceProbe.lines[i].ended!=null,cn,{timeout:2500})
  const first=(await logs())[cn]
  assert.ok(first.stopped!==null,'暂停没有停止告警')
  await tap('spectate')
  await quiet()
  await tap('take')
  await page.waitForFunction(()=>raidTest.flow.control>=0)
  await line('zh')
  await home()
  await settings('en')
  assert.equal(await enter(false,true),0)
  await line('en')
  await home()
  await settings('yuuka-ja')
  await enter(true)
  await line('yuuka-ja')
  await home()
  await settings('off')
  await enter()
  await quiet()
  await home()
  await settings('zh',0)
  await enter()
  await quiet()
  assert.deepEqual((await logs()).map(x=>x.language),['zh','zh','en','yuuka-ja'])
  assert.deepEqual(errors,[])
  console.log('通过 · 中文、接管、红队英语、余烬优香日语、暂停、观战、仅提示音、零音量',await logs())
}catch(e){
  console.log(await page.evaluate(()=>({flow:window.raidTest?.flow,probe:window.voiceProbe})).catch(()=>{}),errors)
  throw e
}finally{await browser.close()}
