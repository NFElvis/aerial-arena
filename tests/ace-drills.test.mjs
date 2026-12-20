import test from 'node:test'
import assert from 'node:assert/strict'
import {builtinPilot} from '../tools/builtin-pilot.mjs'
import {BRAIN,create,sense,step} from '../src/core.ts'
import {compileAce} from '../src/aceRuntime.ts'
import {assigned} from '../src/challengers.ts'
import {FlightControls} from '../src/controls.ts'
import {pointerBank} from '../src/steering.ts'

const open=id=>compileAce(builtinPilot(id))

test('群岛 935 · 在长空离架后接管，用真实鼠标输入对照早切、迟切与只放诱饵',async()=>{
  // A single 0.2 s horizontal stroke in 1280×720 chase view. The other
  // pilot keeps flying and making decisions after the player takes over.
  async function tryBreak(delay,swipe,flare){
    const s=create(false,935,{physics:'realistic',map:'coast',blue:assigned('echo'),red:assigned('bell')})
    const pilots=await Promise.all([open('echo'),open('bell')])
    const controls=new FlightControls(),fork=630
    let actions,spent=false,hit=false
    try{
      while(s.tick<1032&&s.winner===null){
        if(s.tick%BRAIN===0)actions=pilots.map((pilot,i)=>i===0&&s.tick>=fork?{}:pilot.tick(sense(s,i)))
        if(s.tick>=fork){
          const a=s.p[0],v=sense(s,0),dt=s.tick-fork-delay
          if(s.tick===fork){
            assert.equal(v.incomingType,'horizon')
            controls.cursor.resume(a)
            controls.resumePower(a)
          }
          if(dt>=0&&dt<12)controls.pointer(a,swipe/12,0,720,1,pointerBank(a,0,false),false,true,1280)
          const drop=flare&&!spent&&v.incomingTime!=null&&v.incomingTime<=.47
          if(drop)spent=true
          actions[0]={...controls.steer(a,false,[0,0]),flaps:a.flaps,flare:drop}
        }
        step(s,actions)
        if(s.contacts.some(c=>c.owner===1&&c.part&&c.card==='horizon'))hit=true
      }
      assert.equal(spent,flare)
      return {hit,life:s.p[0].life}
    }finally{for(const p of pilots)p.dispose()}
  }
  const early=await tryBreak(36,560,false)
  assert.deepEqual(early,{hit:false,life:100})
  assert.equal((await tryBreak(84,560,false)).hit,true)
  assert.equal((await tryBreak(0,0,true)).hit,true)
  // The late break with a decoy beats the missile but enters Bell's beam.
  assert.deepEqual(await tryBreak(84,560,true),{hit:false,life:94})
})
