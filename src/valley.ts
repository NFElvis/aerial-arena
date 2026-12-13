import {ground} from './terrain.ts'
import type {Plane} from './core.ts'

const unit=(v:number)=>Math.max(-1,Math.min(1,v))
// Test a small fan of curved flight paths. Nearby stone takes priority;
// distant obstacles have less influence since the pilot can steer again.
// No position, attitude or altitude is overwritten by this planner.
export function valleyPilot(a:Plane,right:number,up:number){
  if(a.y>2280&&a.vy>=0)return {right,up}
  const speed=Math.max(108,Math.hypot(a.vx,a.vz))
  const heading=Math.hypot(a.vx,a.vz)>20?Math.atan2(a.vx,-a.vz):-a.yaw
  const rate=Math.min(1.22,1.11-(speed-180)*.0026)
  const step=.18
  let best=Infinity,choice=right,safe=0
  for(const turn of [right,0,.28,-.28,.63,-.63,1,-1]){
    let x=a.x,z=a.z,angle=heading,level=0,danger=0
    const cost=Math.abs(turn-right)*.57+.19*Math.abs(turn-a.turn)
    if(cost>best)continue
    for(let j=1;j<=20;j++){
      const t=step*j,lag=Math.max(0,1-t*1.48)
      angle+=step*rate*(turn*(1-lag)+a.turn*lag)
      const dx=Math.sin(angle),dz=-Math.cos(angle)
      x+=dx*speed*step;z+=dz*speed*step
      const w=Math.min(65,13+t*20)
      const h=Math.max(ground(x,z,'pillars'),ground(x+w*dz,z-w*dx,'pillars'),ground(x-w*dz,z+w*dx,'pillars'))
      const projected=a.y+a.vy*Math.min(1.34,t)+Math.min(0,up)*speed*.39*Math.max(0,t-.55)
      const gap=projected-h
      const risk=Math.max(0,(137-gap)/148)
      danger=Math.max(danger,Math.min(4,risk)*(4.3-t))
      if(risk>.01)level=Math.max(level,unit((h+125-a.y)/(speed*t)-a.pitch*.95))
      if(cost+danger>best)break
    }
    if(cost+danger<best){choice=turn;best=cost+danger;safe=level}
    if(best<.01)break
  }
  const floor=ground(a.x,a.z,'pillars')
  if(safe>0)up=Math.max(up,safe)
  if(a.y-floor<105+Math.max(0,-a.vy)*1.15)up=1
  if(a.y<325)up=Math.max(up,unit((350-a.y)*.012-1.7*a.pitch))
  return {right:choice,up}
}
