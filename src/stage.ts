// Visual anchors for the fictional aircraft. The model, effects and timeline use the
// very same local coordinates. These functions never decide damage.
import {Euler,Vector3} from 'three'
import type {Plane} from './core.ts'
import {jetIds,type Airframe} from './fleet.ts'
import {sectionAt,spans} from './planform.ts'

export const racks = Array.from({length:8},(_,i)=>{
  const row=3-(i>>1),side=i%2?1:-1
  return {side, row, x:side*(3.12+.888*row),y:-.72+.102*row,z:1.05+.45*row}
})
const locations=new Map<Airframe,typeof racks>()
for(const id of jetIds){
  locations.set(id,id==='falcon'?racks:racks.map(({row,side})=>{
    const [x,start,end,y]=sectionAt(id,spans[id][row])
    return {row,side,x:x*side,y:y-.77,z:start+(end-start)*.48}
  }))
}
export const anchors=(id:Airframe)=>locations.get(id)??racks
export function podMount(id:Airframe,lane:number){
  const p=anchors(id)[lane===-2?1:0]
  return new Vector3(lane===0?0:p.x,p.y-.08,p.z)
}
export function socket(a:Plane,slot:number){
  const p=anchors(a.jet)[slot]
  return new Vector3(p.x,p.y,p.z).applyEuler(new Euler(a.pitch,a.yaw,a.bank+a.spin,'YXZ')).add(new Vector3(a.x,a.y,a.z))
}
