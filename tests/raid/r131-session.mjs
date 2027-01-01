import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
export async function session(test,continuous=false){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking','--autoplay-policy=no-user-gesture-required']})
  const folder=resolve(process.env.RAID_SHOTS??'.cache/lead131/browser')
  const url=pathToFileURL(resolve(process.env.RAID_HTML??'dist/arena-r131/index.html')).href
  mkdirSync(folder,{recursive:true})
  const errors=[],l=console.log
  const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
  p.setDefaultTimeout(23500)
  await p.context().setOffline(true)
  p.on('pageerror',e=>{l(e.message.slice(0,180),e.stack?.slice(0,275));errors.push(e.message.slice(0,150))})
  p.on('console',m=>{if(m.type()==='error')l('console',m.text().slice(0,180))})
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
  const root=p.locator('#missionLayer'),one=x=>p.locator('#'+x),click=x=>one(x).first().click(),key=x=>p.keyboard.press(x)
  const cmd=x=>root.locator('#'+x),tap=x=>cmd(x).click()
  const flush=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))
  const shot=async name=>{await flush();await p.screenshot({path:folder+'/'+name+'.jpg',quality:89});l('shot '+name)}
  const step=async(n=1)=>{await p.evaluate(n=>raidTest.step(n),n);await flush()}
  const state=()=>p.evaluate(()=>({flow:raidTest.flow,tick:raidTest.state.tick,config:raidTest.state.config,teams:raidTest.state.sides}))
  const phase=name=>p.waitForFunction(name=>raidTest.flow.phase===name&&!raidTest.flow.dialog,name)
  const free=()=>click('duelBtn')
  const open='?test&seed='+(Number(process.env.RAID_SEED)||3214106)+(continuous?'':'&stepped')+(process.env.HOLD_FINISH?'&holdFinish':'')
  let visits=0
  p.on('framenavigated',f=>{if(f===p.mainFrame())visits++})
  await p.addInitScript(()=>{
   const old=AudioContext.prototype.createMediaElementSource
   const streams=[]
   window.streams131=streams
   AudioContext.prototype.createMediaElementSource=function(el){
     const src=old.call(this,el),meter=this.createAnalyser()
     meter.fftSize=1024;src.connect(meter)
     const log={el,starts:0,meter}
     streams.push(log);el.addEventListener('play',()=>log.starts++)
     return src
   }
  })
  const stream=()=>p.evaluate(()=>streams131.map(({el,starts,meter},id)=>{
   const data=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(data)
   return {id,starts,t:el.currentTime,on:!!el.src&&!el.paused,peak:Math.max(...data)}
  }))
  const music=async()=>{
   await p.waitForFunction(()=>streams131.some(({el,meter})=>{
     const d=new Float32Array(1024);meter.getFloatTimeDomainData(d)
     return !el.paused&&el.currentTime>.19&&Math.max(...d)>.0001
   }))
   const active=(await stream()).filter(a=>a.on)
   assert.equal(active.length,1,JSON.stringify(active));return active[0]
  }
  const quiet=async()=>{await p.waitForTimeout(130);assert.deepEqual((await stream()).filter(a=>a.on),[])}
  try{
   await p.goto(url+open,{timeout:80000,waitUntil:'domcontentloaded'})
   await one('duelBtn').waitFor()
   await test({p,l,root,one,click,key,cmd,tap,flush,shot,step,state,phase,free,stream,music,quiet})
   assert.deepEqual(errors,[])
   assert.equal(visits,1)
   l('PASS')
  }catch(e){
   await shot('failure').catch(()=>{})
   l(await state().catch(()=>{}))
   throw e
  }finally{await browser.close()}
}
