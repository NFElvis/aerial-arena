// Compare the built-in pilots against the same straight flight, with the
// same mass, initial speed and starting pose. Steering controls only.
import {create,HZ,BRAIN,sense,step,angle,toDeg} from '../src/core.ts'
import {fleetFlight} from '../src/fleetPilot.ts'
import {trimStart} from '../src/aero.ts'
import {jetIds} from '../src/fleet.ts'
import {difficulties} from '../src/exhibition.ts'
import {recordSight} from '../src/sight.ts'

export function sampleStyle(jet,level,scene){
  const s=create(false,3,{map:'coast',physics:'realistic',blue:{jet},red:{jet:'falcon'}})
  const [a,b]=s.p,side=scene==='turn'
  Object.assign(a,{x:0,y:1200,z:0,yaw:0,speed:195})
  Object.assign(b,{x:side?1200:0,y:1200,z:side?450:-3400,yaw:side?0:Math.PI,speed:175})
  for(const p of s.p)trimStart(p)
  s.sight=null
  recordSight(s)
  let input,climb=0,arc=0,flaps=0
  for(let k=0;k<4*HZ;k++){
    if(k%BRAIN===0){
      const view=sense(s,0)
      if(!view.visible)throw Error('Lost sight in '+scene)
      input=fleetFlight(view,level,false,0)
    }
    const before=Math.atan2(a.vx,-a.vz)
    step(s,[input,{}])
    if(s.winner!==null||a.lowAssist||a.returnTurn||a.returnDive)throw Error('Intervention in '+scene)
    climb=Math.max(climb,a.y-1200)
    arc+=angle(Math.atan2(a.vx,-a.vz)-before)*toDeg
    flaps+=a.flapPosition/HZ
  }
  const fmt=x=>+x.toFixed(2)
  return {climb:fmt(climb),turn:fmt(arc),kmh:fmt(a.speed*3.6),flapSeconds:fmt(flaps)}
}

export function styleTable(){
  return jetIds.flatMap(jet=>difficulties.map(level=>({jet,level,
    cross:sampleStyle(jet,level,'cross'),turn:sampleStyle(jet,level,'turn')})))
}
if(import.meta.main)console.log(JSON.stringify(styleTable(),null,2))
