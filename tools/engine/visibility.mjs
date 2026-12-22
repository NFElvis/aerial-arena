import {openView as original} from '../../src/core.ts'
import {terrainFan as scan} from '../../src/terrainFan.ts'
import {course} from './terrain.mjs'
import {kernel} from './runtime.mjs'
export {HZ} from '../../src/core.ts'

// Low coast rays can intersect the bridge or lighthouse. The harbour
// uses its original volume queries at all altitudes.
export function openView(a,b){
  if(a.clouded||b.clouded)return false
  const low=a.map==='pillars'||Math.min(a.y,b.y)<310
  if(low&&a.map==='coast')return original(a,b)
  const id=course(a.map)
  if(id<0)return original(a,b)
  const count=Math.max(15,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/(low?15:32)))
  if(count>65536)return original(a,b)
  const p=kernel.pad
  p[0]=5;p[1]=id
  p[2]=a.x;p[3]=a.y;p[4]=a.z
  p[5]=b.x;p[6]=b.y;p[7]=b.z;p[8]=count
  kernel.run(p)
  return !!p[9]
}

const lane=(p,i)=>({near:p[i],crest:p[i+1],eta:p[i+2]||null})
export function terrainFan(a){
  if(!a.realistic||!a.pack)return null
  if(a.map==='coast'&&a.y<310)return scan(a)
  const id=course(a.map)
  if(id<0)return scan(a)
  const speed=Math.hypot(a.vx,a.vz)
  const p=kernel.pad
  p[0]=6;p[1]=id;p[2]=a.x;p[3]=a.y;p[4]=a.z;p[5]=a.vy;p[6]=speed
  p[7]=speed>18?Math.atan2(a.vx,-a.vz):-a.yaw
  p[8]=Math.min(.30,49/Math.max(65,speed))
  p[9]=Math.max(-.42,Math.min(.42,-9.80665*a.normalG*Math.sin(a.bank)/Math.max(65,speed)))
  p[10]=a.map==='coast'?.125:.25
  kernel.run(p)
  return {left:lane(p,11),center:lane(p,14),right:lane(p,17)}
}
