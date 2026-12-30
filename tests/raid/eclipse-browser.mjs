// Extra offline R2 acceptance, using an isolated headless window. The virtual
// sound mixer runs but the browser never sends audio or input to the desktop.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--use-angle=swiftshader','--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking','--no-first-run']})
try{
 const p=await browser.newPage({viewport:{width:1366,height:768}})
 const errors=[]
 const dir='.cache/eclipse'
 await mkdir(dir,{recursive:true})
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 await p.addInitScript(()=>{
   window.mixLog={peak:0,buffers:0,phones:0}
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
     if(this.buffer&&this.buffer.duration>1.1&&!this.loop)mixLog.phones++
     mixLog.buffers++
     return start.apply(this,args)
   }
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(dest,...args){
     if(dest instanceof AudioDestinationNode){
       const analyser=this.context.createAnalyser(),view=new Float32Array(analyser.fftSize)
       connect.call(this,analyser)
       setInterval(()=>{
         analyser.getFloatTimeDomainData(view)
         mixLog.peak=Math.max(mixLog.peak,...view)
       },60)
     }
     return connect.call(this,dest,...args)
   }
 })
 const base=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r2/index.html')).href
 const click=id=>p.locator('#'+id).evaluate(b=>b.click())
 const key=code=>p.evaluate(k=>window.dispatchEvent(new KeyboardEvent('keydown',{code:k})),code)
 const wait=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 const shot=async name=>{
   await wait();await p.screenshot({path:dir+'/'+name+'.jpg',quality:93})
 }
 await p.goto(base+'?test=1&intro=1&holdIntro=1&seed=4613')
 await p.waitForFunction(()=>!!window.raidTest)
 await shot('base')
 await click('mix');await click('score');await click('score');await click('done')
 await click('pilot')
 for(const t of [1.15,2.14,4.53]){
   await p.evaluate(t=>raidTest.pose(t),t)
   await shot('open'+t)
   assert.equal(await p.evaluate(()=>raidTest.state.tick),0)
 }
 console.log('开场',await p.evaluate(()=>[raidTest.flow,mixLog]))
 if(process.env.RAID_VOICES)assert.equal(await p.evaluate(()=>raidTest.flow.voices),20)
 await key('Space')
 await p.waitForFunction(()=>raidTest.state.tick>6)
 await shot('human')
 const opening=await p.evaluate(()=>[raidTest.flow.opening,raidTest.state.tick,document.pointerLockElement===null,raidTest.state.p[1].rockets,raidTest.state.radio?.cue,mixLog])
 console.log('驾驶',opening)
 assert.equal(opening[0],-1);assert.equal(opening[2],true);assert.ok(opening[5].peak>.01)
 if(process.env.RAID_VOICES)assert.ok(opening[5].phones>0)
 await key('KeyP');await click('mixPaused');await click('speech');await click('done')
 await click('leave')
 await click('library');await click('demo0')
 await p.waitForFunction(()=>raidTest.flow.phase==='film')
 const events=await p.evaluate(()=>[...document.querySelector('#chapters').options].slice(1).map(b=>[b.text,+b.value]))
 console.log('回放章节',events.filter(([e])=>/战术|霜刃|鹞击|失效|击落/.test(e)).slice(0,15))
 const seek=async t=>{await p.evaluate(t=>raidTest.jump(t),t);await wait()}
 const track=async()=>{await key('KeyC');await key('KeyC')}
 await seek(350);await track()
 await shot('caption')
 for(let i=0;i<3&&(await p.evaluate(()=>raidTest.flow.cam.focus))!==0;i++)await key('Tab')
 await key('KeyC');await key('KeyC');await key('KeyC')
 await shot('portrait')
 await key('KeyC');await track()
 for(const [id,term,offset] of [['phase2','双轨猎杀',57],['warning','霜刃锁定',10],['burst','鹞击',9],['phase3','决胜缠斗',82],['disable','失效',26]]){
   const hit=events.find(([s])=>s.includes(term))
   assert.ok(hit,id)
   await seek(hit[1]+offset)
   await shot(id)
 }
 const cue=events.find(([s])=>s.includes('决胜缠斗'))[1]+44
 await seek(cue)
 const snap=()=>p.evaluate(()=>JSON.stringify([raidTest.state.radio,raidTest.state.phase,raidTest.state.p[0].modules]))
 const first=await snap()
 await seek(72);await seek(cue);assert.equal(await snap(),first)
 await key('KeyH');await shot('clean');await key('KeyH')
 await seek(908);await key('KeyH');await shot('duel');await key('KeyH')
 await seek(820);await click('take');await key('Digit3')
 assert.equal(await p.evaluate(()=>raidTest.flow.control>0),true)
 await key('KeyP');await click('leave')
 if(process.env.RAID_OLD){
   const old=JSON.parse(await readFile(process.env.RAID_OLD,'utf8'))
   await p.evaluate(t=>raidTest.review(t),old)
   assert.equal(await p.evaluate(()=>raidTest.flow.phase),'film')
   await seek(old.ticks)
   assert.equal(await p.evaluate(()=>!!raidTest.state.phase),false)
   await click('exit')
 }
 await p.setViewportSize({width:390,height:844});await shot('mobile')
 assert.deepEqual(errors,[])
 console.log('R2 浏览器专项通过')
}finally{await browser.close()}
