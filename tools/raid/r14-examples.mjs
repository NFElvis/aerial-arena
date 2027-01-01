// Export complete local matches. The only intervention in the paired run is
// an opt-in help call at the sampled decision, supplied through normal input.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {buildEngine,loadEngine} from './train.mjs'
const dir=resolve(process.argv[2]??'.cache/r14-examples')
await mkdir(dir,{recursive:true})
const {createRaid,stepRaid,Recorder,Projection}=await loadEngine(await buildEngine())
async function fly(seed,n,file,at=0,help=false){
 const side=()=>Array.from({length:n},()=>({jet:'falcon',gun:'classic',missile:'standard',pack:'MMMMSSLB'}))
 const s=createRaid({rules:'R14',seed,team:side(),rivals:side(),boss:'spar',map:'canyon',limit:14400})
 const r=new Recorder(s.config)
 let hit=0,call=false
 const losses=[]
 while(!s.winner){
   if(at===s.tick&&help){
     const original=structuredClone(s)
     stepRaid(original)
     stepRaid(s,[undefined,undefined,{...original.actions[2],request:'help'}])
   }else stepRaid(s)
   for(const e of s.events){
     if(e.type==='request'&&e.actor===2&&e.detail==='help')call=true
     if(e.type==='hit'&&e.actor===1&&e.target===3&&e.tick>at&&e.tick<=at+360)hit+=e.value
     if(e.type==='kill'||e.type==='crash')losses.push([e.tick,e.actor,e.target])
   }
   r.append(s)
 }
 if(at)assert.equal(call,help)
 const tape=JSON.stringify(r.finish(s)),film=new Projection(JSON.parse(tape))
 assert.ok(film.index())
 assert.equal(film.state.winner,s.winner)
 await writeFile(join(dir,file+'.raid.json'),tape)
 console.log(file,s.winner,s.tick,hit,JSON.stringify(losses))
 return film
}
const ref=await fly(82203,2,'01A-赤砂峡谷-未呼叫',2106)
const assisted=await fly(82203,2,'01B-赤砂峡谷-蓝二求援',2106,true)
assert.deepEqual(ref.seek(2106),assisted.seek(2106))
await fly(51007,3,'02-赤砂峡谷-蓝三接任',0)
