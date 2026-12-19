import {Vector3} from 'three'
import type {Gun} from './catalog.ts'
import type {Plane} from './core.ts'
import type {Airframe} from './fleet.ts'
import {frameOf,outlet} from './projectiles.ts'

// Cosmetic stations in the model coordinate system. The delta and
// forward-swept aircraft place the port below the foreplane. Sign of Y
// also defines the direction in which the heat shield faces.
const ports:Record<Airframe,[number,number,number]>={
  falcon:[-1.52,.517,-3.05],wisp:[-1.18,-.803,-1.625],volt:[1.987,.406,-2.44],
  orca:[1.55,.79,-2.53],raven:[1.389,-.918,-1.826]
}
export function gunPort(jet:Airframe){
  return new Vector3(...ports[jet])
}

export function muzzle(a:Plane,lane=-1,gun=a.gun){
  if(gun==='pod')return outlet(a,lane,gun)
  return gunPort(a.jet).applyQuaternion(frameOf(a)).add(new Vector3(a.x,a.y,a.z))
}

// Only the first rendered stroke joins the moving lip to the filmed head.
// Subsequent strokes and all contacts retain their recorded coordinates.
// A pod's rail and the 0.35.1 simulation already use the same point.
export function clearBarrel(from:Vector3,to:Vector3,a:Plane,gun:Gun,launch?:Plane,length=0){
  if(gun==='pod')return true
  // Between flight ticks the simulation's fractional point stays linear.
  // Fade out the model offset over that one segment in temporary vectors.
  if(launch&&length>0){
    const left=1-to.distanceTo(from)/length
    if(left>1e-7)to.addScaledVector(muzzle(launch,-1,gun).sub(from),left)
  }
  from.copy(muzzle(a,-1,gun))
  const forward=new Vector3(0,0,-1).applyQuaternion(frameOf(a))
  return to.dot(forward)>from.dot(forward)
}
