import {Vector3} from 'three'
import {orientation,position,type Plane} from './core.ts'
import type {Contact} from './projectiles.ts'

// A sweep records a sub-tick hit. The aircraft drawn at the end of this tick
// has already travelled on. Keep the direct hit glued to the photographed skin.
// A proximity burst, water, terrain and a building remain world-space events.
export function contactPoint(mark:Contact,plane:Plane,out=new Vector3()){
  if(!mark.part||mark.splash||mark.lx===undefined||mark.ly===undefined||mark.lz===undefined)
    return out.set(mark.x,mark.y,mark.z)
  return out.set(mark.lx,mark.ly,mark.lz).applyQuaternion(orientation(plane)).add(position(plane))
}

// The stored point is the moving collision sample. The mesh extends 1.62
// units forward of its origin. Ease its nose onto that sample on final approach.
// Keep a small overlap for the .33-unit contact envelope on direct touches.
export function placeRound(p:Vector3,unit:Vector3,length:number,plane:Plane){
  const range=Math.hypot(p.x-plane.x,p.y-plane.y,p.z-plane.z)
  const u=Math.min(1,Math.max(0,(57-range)/43))
  return p.addScaledVector(unit,-(1.62*length-.28)*u*u*(3-2*u))
}
