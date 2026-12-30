import {Matrix4,Quaternion,Vector3 as V,type Object3D} from 'three'
import {applyModule,box,compile,type ModuleSpec,type ModuleState} from './volumes.ts'

type Triple=[number,number,number]
export type Zone<P extends string>={id:P,center:Triple,size:Triple,rotation:[number,number,number,number]}
type Layout<P extends string>={root:Object3D,boxes:{id:P,node:Object3D,size:Triple}[]}

// Offline bridge for a partner's posed model. Export once per articulation,
// never update the physical model from the renderer or save a scene to a tape.
export function sampleZones<P extends string>({root,boxes}:Layout<P>):Zone<P>[]{
  root.updateWorldMatrix(true,true)
  const inv=root.matrixWorld.clone().invert()
  return boxes.map(({id,node,size})=>{
    const local=new Matrix4().multiplyMatrices(inv,node.matrixWorld)
    const p=new V(),q=new Quaternion(),scale=new V()
    local.decompose(p,q,scale)
    const back=new Matrix4().compose(p,q,scale)
    if(!id||local.elements.some((v,i)=>!Number.isFinite(v)||Math.abs(v-back.elements[i])>1e-5))
      throw Error('分区坐标无效，检查嵌套缩放 '+id)
    return {id,center:p.toArray(),rotation:q.toArray(),size:new V(...size).multiply(scale).toArray().map(Math.abs) as Triple}
  })
}
export function zoneShape<P extends string>(rows:Zone<P>[]){
  return compile(rows.map(row=>{
    const q=new Quaternion(...row.rotation)
    if(!Number.isFinite(q.lengthSq())||q.lengthSq()<1e-8)throw Error('无效分区旋转 '+row.id)
    return box(row.id,row.center,row.size,q.normalize())
  }))
}
export type ZoneSpecs<P extends string>=Record<P,ModuleSpec>
export type ZoneHealth<P extends string>=Record<P,ModuleState>
export function freshZones<P extends string>(spec:ZoneSpecs<P>):ZoneHealth<P>{
  const out={} as ZoneHealth<P>
  for(const key in spec){
    const m=spec[key]
    if(!(m.capacity>0)||!Number.isFinite(m.capacity)||!Number.isFinite(m.armor??0)||(m.armor??0)<0)
      throw Error('无效分区耐久 '+key)
    out[key]={disabled:false,damage:0}
  }
  return out
}
// Damage to an optional turret can remove its fire even if it does not count
// towards mission progress. Multiple volumes can share one component id.
export function strikeZone<P extends string>(spec:ZoneSpecs<P>,state:ZoneHealth<P>,key:P,amount:number){
  const m=spec[key],status=state[key]
  if(!m||!status||!Number.isFinite(amount))throw Error('无效分区命中 '+key)
  const damage=applyModule(m,status,amount)
  return {damage,disabledNow:damage>0&&status.disabled,objectiveDamage:m.critical?damage:0}
}
export function remainingObjective<P extends string>(spec:ZoneSpecs<P>,health:ZoneHealth<P>){
  let remaining=0
  for(const key in spec)if(spec[key].critical)remaining+=spec[key].capacity-health[key].damage
  return remaining
}
