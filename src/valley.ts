import {ground} from './terrain.ts'
import {EASE_LIMIT,turningPower} from './flight.ts'
import {fleet} from './fleet.ts'
import {loadEnvelope,maxRollRate,stallSpeed} from './aero.ts'
import type {Plane} from './core.ts'

// The classic predictor assumes the old short turn radius. A realistic pilot
// needs room for both roll-in and roll-out. Project a few traversable arcs in
// velocity space, testing the wings as well as the centre of the corridor.
function valleyRoute(a:Plane,right:number,up:number){
  const speed=Math.max(40,Math.hypot(a.vx,a.vz))
  const heading=Math.atan2(a.vx,-a.vz)
  const gravity=9.80665
  // A damaged airframe may no longer fit through the turn chosen by a
  // healthy one. Account for the load available now and the part already
  // needed for the climb. Never grant extra authority to the planner.
  const limit=Math.min(loadEnvelope(a).limit,(a.speed/stallSpeed(a))**2)
  const lateral=limit/Math.sqrt(1+Math.max(0,up)**2)
  const rate=Math.min(8.4,lateral)*gravity/speed*fleet[a.jet].yaw
  const current=-Math.sin(a.bank)*a.normalG*gravity/speed
  const lag=1.56/maxRollRate(a)
  let best=Infinity,choice=right,climb=up
  for(const turn of [right,a.turn,0,.18,-.18,.43,-.43,.72,-.72,1,-1]){
    let x=a.x,z=a.z,angle=heading,penalty=0,rise=0,blocked=false
    const bias=.39*Math.abs(turn-right)+.34*Math.abs(turn-a.turn)
    if(bias>=best)continue
    const riseRate=Math.min(30,.5*gravity*Math.max(.5,limit-1)/Math.sqrt(1+turn*turn))
    for(let j=1;j<=32;j++){
      const t=.17*j
      angle+=.17*(current+(rate*turn-current)*unit((t-.11)/(lag+.14)))
      const vx=Math.sin(angle),vz=-Math.cos(angle)
      x+=vx*speed*.17;z+=vz*speed*.17
      const w=10+Math.min(72,t*14)
      const h=Math.max(ground(x,z,a.map),ground(x+w*vz,z-w*vx,a.map),ground(x-w*vz,z+w*vx,a.map))
      const alt=a.y+t*a.vy
      const clearance=alt-h
      const effort=(115-clearance)/Math.max(12,riseRate*Math.max(t-.55,0)**2)
      const risk=Math.max(0,125-clearance)
      penalty=Math.max(penalty,Math.min(9,risk/80)*(6.1-t))
      rise=Math.max(rise,effort)
      if(penalty+bias>=best){blocked=true;break}
    }
    if(!blocked&&penalty+bias<best){
      best=penalty+bias;choice=turn
      climb=rise>0?Math.max(up,Math.min(1,rise+.15)):up
    }
  }
  // Do not initiate a dive towards a blind bend. Allow it again in clear air.
  if(a.y<400&&a.vy<0)climb=Math.max(climb,.34)
  return {right:choice,up:climb}
}

const unit=(v:number)=>Math.max(-1,Math.min(1,v))
// Test a small fan of curved flight paths. Nearby stone takes priority;
// distant obstacles have less influence since the pilot can steer again.
// No position, attitude or altitude is overwritten by this planner.
export function valleyPilot(a:Plane,right:number,up:number){
  if(a.map==='pillars'&&a.y>2280&&a.vy>=0)return {right,up}
  if(a.realistic)return valleyRoute(a,right,up)
  const speed=Math.max(108,Math.hypot(a.vx,a.vz))
  const heading=Math.hypot(a.vx,a.vz)>20?Math.atan2(a.vx,-a.vz):-a.yaw
  const step=.18
  const spec=fleet[a.jet]
  let best=Infinity,choice=right,safe=0
  const margin=180
  for(const turn of [right,0,.28,-.28,.63,-.63,EASE_LIMIT,-EASE_LIMIT,1,-1]){
    let x=a.x,z=a.z,angle=heading,level=0,danger=0
    const cost=Math.abs(turn-right)*.57+.19*Math.abs(turn-a.turn)
    if(cost>best)continue
    // Include the airframe and simultaneous climb in the turning radius.
    const rate=1.26*spec.yaw*turningPower(a,turn,up)
    for(let j=1;j<=20;j++){
      const t=step*j,lag=Math.max(0,1-t*1.48*spec.response)
      angle+=step*rate*(turn*(1-lag)+a.turn*lag)
      const dx=Math.sin(angle),dz=-Math.cos(angle)
      x+=dx*speed*step;z+=dz*speed*step
      const w=Math.min(90,13+t*27)
      const h=Math.max(ground(x,z,'pillars'),ground(x+w*dz,z-w*dx,'pillars'),ground(x-w*dz,z+w*dx,'pillars'))
      const projected=a.y+a.vy*Math.min(1.34,t)+Math.min(0,up)*speed*.39*Math.max(0,t-.55)
      const gap=projected-h
      const risk=Math.max(0,(margin-gap)/148)
      danger=Math.max(danger,Math.min(4,risk)*(4.3-t))
      if(risk>.01)level=Math.max(level,unit((h+margin-a.y)/(speed*t)-a.pitch*.95))
      if(cost+danger>best)break
    }
    if(cost+danger<best){choice=turn;best=cost+danger;safe=level}
    if(best<.01)break
  }
  const floor=ground(a.x,a.z,'pillars')
  if(safe>0)up=Math.max(up,safe)
  if(a.y-floor<130+Math.max(0,-a.vy)*1.35)up=1
  if(a.y<325)up=Math.max(up,unit((350-a.y)*.012-1.7*a.pitch))
  return {right:choice,up}
}
