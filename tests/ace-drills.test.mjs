import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BRAIN,HZ,clone,create,sense,step} from '../src/core.ts'
import {compile} from '../src/brain.ts'
import {budget} from '../src/contestRules.ts'
import {assigned,assemble,crew,opponents} from '../src/challengers.ts'
import {decodeAction} from '../src/programAction.ts'

const body=readFileSync('examples/challenge/flight.template.js','utf8')
const open=id=>compile(id==='yaozi'?readFileSync('examples/challengers/yaozi.pilot.js','utf8'):assemble(id,body),
  {competition:budget})

// Public controls only. Red tries one short evasive move without firing.
// The other pilot must keep deciding against the new trajectory. No original
// blue commands, waypoints or lucky damage rolls are played back after the fork.
const escape={
  gull:[1,.21],wick:[-.5,-.43,1.35],post:[1,.21],bell:[-1,.21],shear:[1,.21],
  needle:[-1,.21],echo:[1,.21],forge:[-1,.5,3,true],yaozi:[1,-.55,1.5,true]
}
function evade(id,v,t){
  const [dir,pitch,duration=2.1,second]=escape[id],p=v.self
  const initial=t<duration,turn=second&&t<duration+4.3
  let right=initial?dir:turn ? .84*dir:0,up=initial?pitch:turn?-.87*pitch:-p.pitch
  let boost=second?p.speed<157||!turn:!initial
  if(id==='yaozi'&&t>duration+4.3&&v.visible&&Math.abs(v.target.right)>1.25){
    right=Math.sign(v.target.right);up=-p.pitch-.12;boost=p.speed<150
  }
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
    while(flight.winner===null&&flight.tick<s.tick){
      if(flight.tick%BRAIN===0)actions=[practice.tick(sense(flight,0)),evade(id,sense(flight,1),flight.tick/HZ-at)]
      step(flight,actions)
    }
    assert.ok(flight.p[1].life>0&&!flight.p[1].crashed)
  }finally{blue.dispose();red.dispose();practice.dispose()}
})
