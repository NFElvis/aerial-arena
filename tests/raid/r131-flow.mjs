import {session} from './r131-session.mjs'
import assert from 'node:assert/strict'
await session(async({p,l,one,click,key,cmd,tap,flush,shot,step,phase,free,music})=>{
 await click('freeBtn');await click('highFree')
 await p.waitForFunction(()=>window.classicFlightTest?.().plane?.orbit&&classicFlightTest().stamp>8)
 await key('p');await one('paused').waitFor();await shot('training')
 await p.locator('#paused .quit').click()
 await free();await cmd('pilot').waitFor();await tap('pilot');await phase('sortie');await step(425)
 await key('p');await cmd('resume').waitFor();await shot('pause')
 await tap('leave')
 await tap('size');await cmd('redTeam').locator('button').last().click()
 await tap('auto');await phase('sortie')
 let expected=7152
 if(process.argv.includes('--r14')){
   expected=await p.evaluate(()=>{raidTest.step(14400);return raidTest.state.tick})
   await tap('show13Skip');await tap('retry');await phase('sortie')
 }
 // Let frames present before measuring so the cost of simulating the whole match
 // cannot be mistaken for a stall at the transition.
 await step(expected-48)
 const baseline=process.argv.includes('--baseline')
 const before=baseline?null:await music()
 for(let i=0;i<6;i++)await step(7)
 await flush()
 const metrics=await p.evaluate(async()=>{
   const start=performance.now()
   raidTest.step(14400)
   const ended=performance.now(),ticks=raidTest.state.tick,winner=raidTest.state.winner
   const notes=[],host=document.querySelector('#missionLayer').shadowRoot
   let last='',prev=ended,worst=0,loading=0,begin=0,final=0
   const read=()=>{
     const t=performance.now(),flow=raidTest.flow,k=flow.phase+'/'+flow.dialog
     if(k!==last){
       notes.push([Math.round(t-ended),k,raidTest.state.tick]);last=k
       if(flow.dialog==='load')loading=t
       if(flow.phase==='film'&&!flow.dialog)begin=t
     }
     worst=Math.max(worst,t-prev);prev=t
     if(!host.getElementById('show13Skip')?.getBoundingClientRect()?.width)return false
     final=t;return true
   }
   const ob=new MutationObserver(()=>{if(raidTest.flow.dialog==='load'&&!loading)loading=performance.now()})
   ob.observe(host.getElementById('veil'),{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
   for(let i=0;i<1500;i++){await new Promise(r=>requestAnimationFrame(r));if(read())break}
   ob.disconnect()
   return {ticks,winner,sim:Math.round(ended-start),notes,show:Math.round(final-ended),load:loading?Math.round(final-loading):0,worst:Math.round(worst),fast:raidTest.lastReplay}
 })
 l('timing',JSON.stringify(metrics))
 const playing=baseline?null:await music()
 l('audio',before,playing)
 await shot('instant')
 await step(14400);await cmd('finish13').waitFor()
 const after=baseline?null:await music()
 l('at results',after)
 const timeline=await p.evaluate(async()=>{
    const h=document.querySelector('#missionLayer').shadowRoot,t=performance.now()
    h.getElementById('finish13').click()
    let load=raidTest.flow.dialog==='load'
    while(raidTest.flow.phase!=='film'&&performance.now()-t<15000)await new Promise(r=>requestAnimationFrame(r))
    return {load,wall:Math.round(performance.now()-t),tick:raidTest.state.tick}
 })
 l('reopen',timeline)
 if(!baseline){
   const reopened=await music()
   for(const m of [playing,after,reopened])assert.deepEqual([m.id,m.starts],[before.id,before.starts])
   assert.ok(after.t>playing.t&&playing.t>before.t)
   assert.equal(metrics.ticks,expected)
   assert.equal(metrics.load,0);assert.equal(timeline.load,false)
   assert.ok(metrics.show>0&&metrics.show<1700,JSON.stringify(metrics))
   assert.equal(metrics.fast?.source,'local')
 }
})
