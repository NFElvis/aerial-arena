// Fast-forward only the uneventful part of setup. Let the regular browser
// animation clock and the game's sound engine run the transition and playlist.
import {session} from './r131-session.mjs'
import assert from 'node:assert/strict'
await session(async({p,l,cmd,tap,free,phase,music,state,shot})=>{
 await free();await tap('size');await cmd('redTeam').locator('button').last().click()
 await tap('auto');await phase('sortie')
 const audio=await music()
 const watch=()=>p.evaluate(async()=>{
   const h=document.querySelector('#missionLayer').shadowRoot
   raidTest.step(Math.max(0,(raidTest.state.config.rules==='R15'?3270:3370)-raidTest.state.tick))
   const frames=[],seen=new Set(),gaps=[],spikes=[]
   let t0=0,prior=0,first=0,worst=0,n=0,load=false
   const deadline=performance.now()+55000
   while(performance.now()<deadline){
     await new Promise(done=>requestAnimationFrame(done))
     const t=performance.now(),{flow,classic,state}=raidTest
     if(flow.dialog==='result')break
     if(flow.dialog==='load')load=true
     if(!classic){prior=t;continue}
     if(!t0){t0=t;first=prior?t-prior:0}
     else{gaps.push(t-prior);worst=Math.max(worst,t-prior)}
     if(t-prior>50)spikes.push([classic.cut,Math.round(classic.elapsed*1000),Math.round(t-prior)])
     prior=t;n++
     if(!seen.has(classic.cut)){
       seen.add(classic.cut)
       frames.push([classic.cut,state.tick,Math.round(t-t0),h.getElementById('show13Replay').hidden])
     }
   }
   gaps.sort((a,b)=>a-b)
   return {first,worst,p99:gaps[Math.floor(.99*gaps.length)],spikes:spikes.slice(0,12),n,frames,load,elapsed:Math.round(performance.now()-t0)}
 })
 const film=await watch()
 l('continuous',JSON.stringify(film))
 assert.ok(!film.load&&film.n>10&&film.frames.length>=3&&film.frames.every(x=>!x[3]))
 await cmd('tactics141').waitFor()
 const now=await music()
 assert.equal(now.starts,audio.starts);assert.equal(now.id,audio.id)
 await shot('live-report')
 if(process.argv.includes('--repeat')){
   await tap('retry');await phase('sortie')
   const repeated=await watch()
   l('repeated',JSON.stringify(repeated))
   assert.deepEqual(repeated.frames.map(x=>x[0]),film.frames.map(x=>x[0]))
   assert.ok(!repeated.load)
   await cmd('tactics141').waitFor()
   return
 }
 const times=await p.locator('#missionLayer [data-beat]').allTextContents()
 assert.ok(times.length>=2)
 await tap('tactics141');await phase('film')
 const result=await p.evaluate(async()=>{
   const h=document.querySelector('#missionLayer').shadowRoot
   const names=new Set(),until=performance.now()+100000
   let stopped=false,load=false
   while(performance.now()<until){
     await new Promise(done=>requestAnimationFrame(done))
     const r=raidTest.flow
     if(r.dialog==='load')load=true
     if(r.paused){stopped=true;break}
     names.add(h.querySelector('#show13Desk .show13meta b').textContent)
   }
   return {names:[...names],stopped,load}
 })
 l('continuous playlist',result)
 assert.ok(result.stopped&&!result.load)
 assert.equal(result.names.length,times.length)
 assert.equal((await state()).tick,(await state()).config.rules==='R15'?3391:3489)
 await tap('exit');await cmd('tactics141').waitFor()
 assert.deepEqual(await p.locator('#missionLayer [data-beat]').allTextContents(),times)
},true)
