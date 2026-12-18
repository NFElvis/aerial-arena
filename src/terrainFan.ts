import type {Plane} from './core.ts'
import {aboveSkyline,ground,obstacle,skyline} from './terrain.ts'
import {roof} from './regions.ts'

// A terrain scan, not an autopilot or a promise that this aircraft can clear
// a turn. It depends only on the observer and the public, static map. The
// original short nose probes remain useful when the nose and velocity differ.
export function terrainFan(a:Plane){
  if(!a.realistic||!a.pack)return null
  const map=a.map,cells=skyline(map)
  const speed=Math.hypot(a.vx,a.vz)
  const yaw=speed>18?Math.atan2(a.vx,-a.vz):-a.yaw
  const turn=Math.min(.30,49/Math.max(65,speed))
  const drift=Math.max(-.42,Math.min(.42,-9.80665*a.normalG*Math.sin(a.bank)/Math.max(65,speed)))
  const dt=(map==='city'||map==='coast') ? .125 : .25
  function scan(side:number){
    let x=a.x,z=a.z,heading=yaw,near=0,crest=0,eta=0
    for(let j=1;j<=5/dt;j++){
      const t=j*dt
      // Roll-in takes time. Include the old trend on all three paths, then
      // project a moderate turn rather than teleporting the nose sideways.
      const f=Math.min(1,(t-dt/2)/.94)
      heading+=dt*(drift*(1-f)+side*turn*f)
      x+=speed*dt*Math.sin(heading)
      z-=speed*dt*Math.cos(heading)
      let h=0
      if(map==='city'||!aboveSkyline(cells,x,.5,z)){
        h=ground(x,z,map)
        if(map==='city')h=Math.max(h,roof(x,z,10))
        if(map==='coast'&&obstacle(x,a.y,z,map))h=Math.max(h,a.y)
      }
      crest=Math.max(crest,h)
      if(t<=2.5)near=Math.max(near,h)
      if(!eta&&a.y+Math.min(1.45,t)*a.vy<h+100)eta=t
    }
    return {near:Math.ceil(near),crest:Math.ceil(crest),eta:eta||null}
  }
  return {left:scan(-1),center:scan(0),right:scan(1)}
}
