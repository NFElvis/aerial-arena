import {guns,missiles} from '../catalog.ts'
import type {Match,Plane,Slot} from '../core.ts'
import type {Emitter} from './laser.ts'
import {isE6} from './revision.ts'

export const hasBeam=(a:Plane)=>isE6(a)&&a.gun==='laser'
export function exposure(a:Emitter){
  const beamHits=a.beamHits??0
  return {on:a.shots-(a.podShots??0),hit:beamHits,podHits:a.hits-beamHits}
}
export const seconds=(n:number)=>(n/60).toFixed(2)+' 秒'
export function gunLine(a:Plane){
  if(!hasBeam(a))return '命中　主武器'+(a.podShots?'+双岚':'')+' '+(a.shots?a.hits+'/'+a.shots:'—')
  const t=exposure(a)
  return '星弦照中 '+seconds(t.hit)+(a.podShots?'　双岚 '+t.podHits+'/'+a.podShots:'')
}
export function impactLabel(s:Match,i:Slot,fallback:string){
  if(!isE6(s.p[i]))return fallback
  const names=new Set<string>()
  for(const c of s.contacts)if(c.owner===i&&c.part&&c.power){
    if(c.card)names.add(missiles[c.card].name)
    if(c.gun)names.add(guns[c.gun].name)
  }
  return names.size>1?'合击':[...names][0]??fallback
}
