import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BRAIN,HZ,clone,create,sense,step} from '../src/core.ts'
import {compileAce} from '../src/aceRuntime.ts'
import {assigned,assemble,crew,opponents} from '../src/challengers.ts'
import {decodeAction} from '../src/programAction.ts'
import {FlightControls} from '../src/controls.ts'
import {pointerBank} from '../src/steering.ts'

const body=readFileSync('examples/challenge/flight.template.js','utf8')
const open=id=>compileAce(assemble(id,body))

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

// Public controls only. Red tries one short evasive move without firing.
// The other pilot must keep deciding against the new trajectory. No original
// blue commands, waypoints or lucky damage rolls are played back after the fork.
const escape={
  gull:[1,.21],wick:[-.5,-.43,1.35],post:[-1,.27],bell:[-1,.21],shear:[1,.21],
  echo:[1,.21],forge:[-1,.5,3,true]
}
function evade(id,v,t){
  const [dir,pitch,duration=2.1,second]=escape[id],p=v.self
  const initial=t<duration,turn=second&&t<duration+4.3
  let right=initial?dir:turn ? .84*dir:0,up=initial?pitch:turn?-.87*pitch:-p.pitch
  let boost=second?p.speed<157||!turn:!initial
  if(Math.min(v.clearance,p.y-v.terrainAhead)<235+Math.max(0,-p.vy)*2||v.obstacleAhead){
    right=0;up=.9;boost=p.speed<175
  }
  if(p.y>2950){right=0;up=-.6}
  return decodeAction(JSON.stringify({pointer:{right,up},thrust:1,boost,flare:v.incomingTime!=null&&v.incomingTime<=.55}),v,false)
}
for(const id of opponents)test('破招练习 · '+crew[id].callsign+'的原击坠时刻可以靠机动与诱饵撑过',async()=>{
  const {seed,map,rival,at}=crew[id].showcase
  const [blue,red,practice]=await Promise.all([open(id),open(rival),open(id)])
  const s=create(false,seed,{physics:'realistic',map,blue:assigned(id),red:assigned(rival)})
  let actions
  try{
    // Preserve both pilots and their decision history until the exact cue.
    while(s.tick<at*HZ&&s.winner===null){
      if(s.tick%BRAIN===0){
        const view=sense(s,0)
        actions=[blue.tick(view),red.tick(sense(s,1))]
        practice.tick(view)
      }
      step(s,actions)
    }
    assert.equal(s.winner,null)
    assert.equal(s.tick%BRAIN,0)
    const flight=clone(s)
    while(s.winner===null){
      if(s.tick%BRAIN===0)actions=[blue.tick(sense(s,0)),red.tick(sense(s,1))]
      step(s,actions)
    }
    assert.equal(s.winner,0)
    assert.equal(s.p[1].life,0)
    assert.ok(s.tick>at*HZ+3*HZ)
    // Shear has lost both propulsion and the last missile. A real
    // left/down stroke with one decoy can break all three heavy shots.
    const controls=new FlightControls(),start=flight.tick
    controls.cursor.resume(flight.p[1])
    controls.resumePower(flight.p[1])
    let spent=false
    while(flight.winner===null&&flight.tick<s.tick){
      if(flight.tick%BRAIN===0)actions=[practice.tick(sense(flight,0)),id==='needle'?{}:evade(id,sense(flight,1),flight.tick/HZ-at)]
      if(id==='needle'){
        const a=flight.p[1],v=sense(flight,1)
        if(flight.tick-start<12)controls.pointer(a,-265/12,295/12,720,1,pointerBank(a,0,false),false,true,1280)
        const drop=!spent&&v.incomingTime!=null&&v.incomingTime<=.5
        if(drop)spent=true
        actions[1]={...controls.steer(a,false,[0,0]),flaps:a.flaps,flare:drop}
      }
      step(flight,actions)
    }
    assert.ok(flight.p[1].life>0&&!flight.p[1].crashed)
    if(id==='needle')assert.deepEqual([spent,flight.p[1].life],[true,38])
  }finally{blue.dispose();red.dispose();practice.dispose()}
})
