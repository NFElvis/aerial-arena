import type {Plane} from './core.ts'

// The switch is an absolute request, independent of the actual actuator.
// Airflow progressively limits travel. Holding F does not generate pulses.
export function flapTravel(speed:number){
  const u=Math.max(0,Math.min(1,(speed*3.6-560)/260))
  return 1-u*u*(3-2*u)
}
export function moveFlaps(a:Plane,requested:boolean,dt:number){
  a.flaps=requested
  const target=requested?flapTravel(a.speed):0
  a.flapPosition=target>a.flapPosition?Math.min(target,a.flapPosition+dt/.46):
    Math.max(target,a.flapPosition-dt/.32)
}

export function flapLabel(a:Plane){
  if(!a.realistic)return ''
  if(!a.flaps)return a.flapPosition>.01?'襟翼收回中':''
  if(a.flapPosition<.005&&flapTravel(a.speed)<.005)return '襟翼待放'
  return '襟翼 '+Math.round(100*a.flapPosition)+'%'
}
