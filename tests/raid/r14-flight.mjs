import assert from 'node:assert/strict'
import {session} from './r131-session.mjs'
import {readFileSync} from 'node:fs'
const revision=process.argv.includes('--r15')?'R15':'R14'
await session(async({p,l,one,cmd,tap,key,step,state,phase,shot,free,click} )=>{
 const status=()=>p.evaluate(()=>{
   const s=raidTest.state,i=raidTest.flow.control
   return {tick:s.tick,seat:i,order:s.network?.orders[s.sides[i]]??s.order,aim:s.target[i],
     pod:s.p[i]?.podLinked,requests:s.requests,radio:s.comms.map(m=>m?.tag),errors:raidTest.issues}
 })
 const pause=async()=>{await key('p');await cmd('resume').waitFor()}
 const start=async()=>{await tap('pilot');await phase('sortie');await step(18);assert.equal((await state()).config.rules,revision)}
 const quit=async id=>{await pause();await tap(id);await (id==='leave'?cmd('pilot'):one('duelBtn')).waitFor()}
 const team=async()=>{await tap('size');await cmd('redTeam').locator('button').last().click()}
 await free();await cmd('pilot').waitFor();await team()
 const cockpit=cmd('loadouts').locator('.seat').first()
 await cockpit.locator('select').nth(2).selectOption({label:'炮战'})
 await start()
 assert.equal((await status()).pod,true)
 await key('4');await step(24)
 let s=await status()
 assert.equal(s.requests[1].kind,'help')
 assert.equal(s.pod,true)
 l('call',s)
 await key('o');await step(6);assert.equal((await status()).pod,false)
 await key('o');await step(6);assert.equal((await status()).pod,true)
 for(const [i,order] of ['cover','split','attack'].entries()){
   await key(['2','3','1'][i]);await step(6);assert.equal((await status()).order,order)
 }
 await key('t');await step(6)
 const id=(await status()).aim
 await key('5');await step(30)
 s=await status();l('focus',s)
 assert.equal(s.requests[1].kind,'focus')
 assert.equal(s.requests[1].targetId,id)
 await shot('blue')
 await pause();await tap('controls')
 assert.match(await cmd('panel').innerText(),/4 求援.*5 集火/)
 assert.match(await cmd('panel').innerText(),/O 双岚联动/)
 await shot('keys');await tap('done')
 const download=p.waitForEvent('download')
 await tap('partial')
 const file=await download
 const tape=JSON.parse(readFileSync(await file.path(),'utf8'))
 assert.equal(tape.format,'AA-'+revision)
 assert.ok(tape.inputs.some(([t,i,a])=>i===1&&a.request==='focus'))
 await tap('leave');await tap('library');await cmd('open').setInputFiles(await file.path())
 await phase('film');await step(s.tick-1)
 assert.equal((await status()).requests[1].kind,'focus')
 await tap('exit');await cmd('pilot').waitFor()
 await cmd('seat13').selectOption('3')
 await start();assert.equal((await status()).seat,0)
 await tap('help14');await step(12);assert.equal((await status()).requests[0].kind,'help')
 await tap('focus14');await step(12);assert.equal((await status()).requests[0].kind,'focus')
 await shot('red');await quit('leave')
 await cmd('seat13').selectOption('1');await start()
 assert.equal((await status()).seat,2)
 assert.equal(await cmd('commands').locator('[data-order]:visible').count(),0)
 await key('4');await step(9);assert.equal((await status()).requests[2].kind,'help')
 await quit('leave')
 await cmd('seat13').selectOption('0')
 await cmd('loadouts').locator('.pilot-open').nth(1).click()
 await cmd('pilotList13').selectOption('wing14')
 await shot('pilot');await tap('pbSave')
 await start();await key('4');await step(246)
 const ai=await status();l('wing',ai)
 assert.equal(ai.errors.length,0)
 assert.equal((await state()).config.roster[1].name,'雁阵')
 await shot('sortie');await quit('lobbyBack')
 await click('emberBtn');await cmd('pilot').waitFor();await tap('pair');await start()
 await key('5');await step(16)
 s=await status()
 assert.equal(s.requests[1].targetId,0)
 await key('4');await step(16)
 assert.equal((await status()).requests[1].kind,'help')
 assert.deepEqual((await status()).errors,[])
 await shot('ace')
 await quit('lobbyBack')
})
