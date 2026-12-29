import type {Match,Plane,Action} from '../core.ts'
import {recordSight} from '../sight.ts'
import {muzzle} from '../gunMount.ts'
import {Vector3} from 'three'
import {frameOf} from '../projectiles.ts'
import {isE6} from './revision.ts'

export type Drill='trail'|'cross'|'far'
export const drillName={trail:'近距跟射',cross:'侧向交会',far:'远距追击'}
export const parseDrill=(id:string|null):Drill|undefined=>id==='trail'||id==='cross'||id==='far'?id:undefined

// Training-only initial geometry. After setup the two aircraft use the
// very same controls and damage model as combat, with no target tracking
// or position correction. The drone breaks after the initial pass.
export function setRange(s:Match,drill:Drill,trim:(a:Plane)=>void){
  if(s.tick||s.court||s.free||s.p[0].map!=='coast'||!s.p.every(isE6))
    throw Error('武器靶场仅限 E6 云岬练习开局')
  const [a,b]=s.p
  for(const p of [a,b]){
    Object.assign(p,{x:0,y:1900,z:2400,yaw:0,speed:215,lever:.26,throttle:.26})
    trim(p)
  }
  const distance=drill==='far'?3550:drill==='cross'?960:520
  if(drill==='trail'){
    const origin=muzzle(a,-1,a.gun)
    const ray=new Vector3(0,0,-distance).applyQuaternion(frameOf(a))
    Object.assign(b,{x:origin.x,y:origin.y+ray.y,z:origin.z+ray.z})
  }else{
    Object.assign(b,{z:a.z-distance,x:drill==='cross'?-195:-74,yaw:drill==='cross'?-1.1:-.10})
  }
  trim(b)
  s.sight=null
  recordSight(s)
}
export function drone(drill:Drill,tick:number):Action{
  const wait=drill==='cross'?2:drill==='far'?7:8
  const t=tick/60-wait
  return t<0?{lever:.26}:{right:Math.floor(t/8)%2?-.45:.45,up:t<1?.1:0,lever:.55}
}
