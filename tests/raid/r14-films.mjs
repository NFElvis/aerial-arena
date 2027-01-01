import {session} from './r131-session.mjs'
import {readdirSync,readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'

const dir=resolve(process.argv[2]??'.cache/r14-examples')
const clips=readdirSync(dir).filter(f=>f.endsWith('.raid.json')).sort()
assert.equal(clips.length,3)
await session(async({p,cmd,tap,free,step,phase,state,shot,l})=>{
 await free()
 for(const f of clips){
   await tap('library')
   const file=join(dir,f),tape=JSON.parse(readFileSync(file,'utf8'))
   await cmd('open').setInputFiles(file)
   await phase('film')
   const paired=f.startsWith('01')
   const pos=paired?2142:2900
   await p.evaluate(pos=>raidTest.frame(pos,pos===2142?1:3,'chase',false),pos)
   await step(1)
   const q=await p.evaluate(()=>raidTest.state.requests[2])
   if(paired)assert.equal(q?.kind,f.startsWith('01B')?'help':undefined)
   else assert.equal(await p.evaluate(()=>raidTest.state.p.filter((a,i)=>a.life&&raidTest.state.sides[i]).length),1)
   await shot(f.slice(0,3))
   await step(tape.ticks)
   assert.equal((await state()).tick,tape.ticks)
   assert.equal(await p.evaluate(()=>raidTest.state.winner),'team')
   l('verified',f,tape.ticks,tape.signature)
   await tap('exit')
   await cmd('pilot').waitFor()
 }
})
