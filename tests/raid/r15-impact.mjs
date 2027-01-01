import {session} from './r131-session.mjs'
import assert from 'node:assert/strict'
process.env.HOLD_FINISH='1'
await session(async({p,l,tap,phase,cmd,shot,free,music})=>{
  await free();await tap('size');await cmd('redTeam').locator('button').last().click()
  if(process.argv.includes('--red')){
    await cmd('loadouts').locator('.seat').first().locator('.pilot-open').click()
    await cmd('pilotList13').selectOption('evade')
    await cmd('pbAll').check()
    await tap('pbSave');await cmd('pilotBench').waitFor({state:'hidden'})
  }
  await tap('auto');await phase('sortie')
  const audio=await music()
  await p.evaluate(()=>raidTest.step(14400))
  const out=await p.evaluate(async()=>{
    const root=document.querySelector('#missionLayer').shadowRoot
    const start=performance.now(),ticks=raidTest.state.tick,win=raidTest.state.winner
    let hold=0,load=false,shots=0,built=false
    while(performance.now()-start<10000){
      const f=raidTest.flow
      if(f.phase==='film')break
      if(f.phase==='outro'){
        if(raidTest.state.tick!==ticks||raidTest.state.winner!==win)throw Error('score changed')
        hold=Math.max(hold,f.cam.outro||0)
        built||=raidTest.prepared15
        shots++
      }
      if(f.dialog==='load')load=true
      await new Promise(done=>requestAnimationFrame(done))
    }
    return {hold,shots,built,load,ticks,win,classic:!!raidTest.classic,first:raidTest.state.tick,
      hidden:root.getElementById('show13Replay').hidden,delay:Math.round(performance.now()-start)}
  })
  l('last hit',JSON.stringify(out))
  if(process.argv.includes('--red'))assert.equal(out.win,'boss')
  assert.ok(out.hold>1.15&&out.hold<=1.6&&out.shots>4&&out.built&&!out.load)
  assert.ok(out.first<out.ticks&&out.classic&&!out.hidden)
  const play=await music()
  assert.equal(play.starts,audio.starts)
  await tap('show13Skip');await cmd('tactics141').waitFor()
  await shot('report')
})
