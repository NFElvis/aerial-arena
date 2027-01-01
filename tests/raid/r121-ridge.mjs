// Fly an actual coast opening with live opponents, in both shipped modes.
// Use only player controls and the browser's normal animation loop. Compare
// the exported *displayed* ring, including mouse input and rendering changes.
// Send fixed relative increments on the canvas away from window edges.
// Pointer lock is tested separately in r121-browser; this run needs no OS input.
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {jetIds} from '../../src/fleet.ts'
import {isolateMotion} from './r121-lock.mjs'
const spikes=process.argv.includes('--inject')
const reference=process.env.RAID_REFERENCE
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME,args:['--mute-audio','--disable-background-networking']})
const folder=resolve(process.env.RAID_SHOTS??'.cache/lead121/cloud-pass')
const url=pathToFileURL(resolve(process.env.RAID_HTML??'.cache/lead121/pkg/苍穹竞技场.html')).href+'?test&stepped&silent=1&seed=3214106'+(spikes?'&capture=1':'')
mkdirSync(folder,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:1920,height:1080}})
 p.setDefaultTimeout(65000)
 await p.context().setOffline(true)
 if(spikes)await isolateMotion(p,true)
 const errors=[],out=[]
 p.on('pageerror',e=>errors.push(e.message.slice(0,158)))
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('http')})
 const click=x=>p.locator('#'+x).click()
 await p.goto(url);await p.waitForFunction(()=>window.raidTest?.flow?.phase==='base')
 for(const jet of jetIds)for(const mode of ['Raid','Battle']){
   const id=jet+'-'+mode
   await click('mode'+mode)
   await click('solo')
   if(mode==='Battle')await p.locator('#redTeam button').first().click()
   assert.equal(await p.locator('#aid121').getAttribute('aria-pressed'),'false')
   const seat=p.locator('#loadouts .seat').first()
   await seat.locator('select').first().selectOption(jet)
   await seat.getByRole('button',{name:'长机整备',exact:true}).click()
   await click('chooseMissile');await click('raidRead')
   await p.locator('#armCode').fill('PPDDSSFF');await click('armImport');await click('savePrep')
   await click('pilot')
   await p.waitForFunction(()=>raidTest.flow.control===1&&raidTest.flow.phase==='sortie')
   const lead=await p.evaluate(async()=>{
     const {state:s}=raidTest,a=s.p[1],scene=document.getElementById('scene')
     let clock=window.lastCapture121
     window.pan121=(mx,my)=>{
       const e=new MouseEvent('mousemove',{bubbles:true,clientX:960,clientY:540,movementX:mx,movementY:my})
       if(clock!==undefined){
         Object.defineProperty(e,'timeStamp',{value:clock})
         clock+=s.tick<440?5:s.tick<560?16:s.tick<680?83:100
       }
       scene.dispatchEvent(e)
     }
     if(clock!==undefined)pan121(-996,37)
     for(let k=0;k<12;k++){
       const d=v=>Math.round(v*(k+1)/12)-Math.round(v*k/12)
       pan121(d(-460),d(170));raidTest.step(1)
     }
     raidTest.step(428)
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))
     return [s.config.seed,s.tick,a.jet,s.config.team[0].pack,!!s.network,raidTest.sight.assist]
   })
   assert.deepEqual(lead,[3214106,440,jet,'PPDDSSFF',mode==='Battle',false])
   for(const end of [690,800]){
     const status=await p.evaluate(async end=>{
       while(raidTest.state.tick<end){
         const k=raidTest.state.tick
         if(window.lastCapture121!==undefined&&[490,590,658,694,765].includes(k))pan121(k%4?-480:640,22)
         pan121(k<530||k>=710?2:-2,0)
         raidTest.step(1)
         if(raidTest.state.tick!==k+1||raidTest.flow.control!==1)break
         await new Promise(r=>requestAnimationFrame(()=>r(0)))
       }
       await new Promise(r=>requestAnimationFrame(()=>r(0)))
       const s=raidTest.state
       return [s.tick,s.p[1].life,s.winner,raidTest.flow.control,raidTest.sight?.lock]
     },end)
     if(end===690||status[0]!==end)await p.screenshot({path:folder+'/'+id+'.jpg',quality:90})
     assert.ok(status[0]===end&&status[1]>0&&status[3]===1&&(status[4]==='locked')===spikes,id+' '+JSON.stringify(status))
   }
   if(spikes)assert.equal(await p.evaluate(()=>raidTest.sight.rejected),6)
   await p.keyboard.press('p')
   const save=p.waitForEvent('download')
   await click('trace121')
   const path=folder+'/'+id+'.json'
   await (await save).saveAs(path)
   const frames=JSON.parse(readFileSync(path,'utf8')).frames.filter(r=>r.tick>=440)
   assert.equal(frames.length,361,id+' records')
   if(spikes){
     assert.ok(frames[0].largest>990)
     assert.equal(frames[0].dx,-460)
     assert.equal(frames[0].dy,170)
     assert.equal(frames.filter(r=>r.largest>400).length,6)
   }
   if(reference){
     const base=JSON.parse(readFileSync(resolve(reference,id+'.json'),'utf8')).frames.filter(r=>r.tick>=440)
     assert.equal(base.length,frames.length)
     for(const [i,r] of frames.entries()){
       for(const key of ['ring','tick','dx','dy','clearance','destination','speed','yaw','pitch','bank'])
         assert.deepEqual(r[key],base[i][key],id+' '+i+' '+key)
     }
   }
   let max=0,horizontal=0,over=0
   for(const [i,r] of frames.entries()){
     assert.ok(!r.assistActive&&!r.assistEnabled&&!r.returnTurn&&!r.returnDive&&r.locked===spikes&&r.orbit&&r.ring,id+' '+i)
     assert.equal(r.tick,440+i)
     if(!i)continue
     assert.equal(Math.abs(r.dx),2);assert.equal(r.dy,0)
     const prev=frames[i-1].ring,x=Math.abs(r.ring[0]-prev[0]),d=Math.hypot(x,r.ring[1]-prev[1])
     horizontal=Math.max(horizontal,x);max=Math.max(max,d)
     if(d>60)over++
   }
   const stat={id,min:Math.min(...frames.map(t=>t.clearance)),near:frames.filter(r=>r.clearance<=100).length,horizontal,max,over}
   console.log(JSON.stringify(stat));out.push(stat)
   assert.ok(stat.min>0&&stat.min<100&&max<30)
   await click('leave')
 }
 writeFileSync(folder+'/summary.json',JSON.stringify(out,null,2))
 assert.deepEqual(errors,[])
 console.log('10 sorties, 3600 on-screen movements',spikes?'60 synthetic anomalies':'no injected anomalies')
}finally{await browser.close()}
