import * as T from 'three'
import type {Airframe} from './fleet.ts'
import type {Builder,Pt} from './sculpt.ts'

// The physical atlas stores height, roughness and metal exposure in RGB.
// A recess traps light below the paint while a bare edge is burnished.
// Keep this before the wear pass so a hit can soot the exposed alloy.
export const metalwork=`
  #ifdef USE_ROUGHNESSMAP
    float jointDepth=1.-smoothstep(.26,.515,texelRoughness.r);
    float rolledEdge=smoothstep(.58,.78,texelRoughness.r);
    float exposed=smoothstep(.35,.79,texelRoughness.b);
    diffuseColor.rgb*=1.-.48*jointDepth+.16*rolledEdge;
    roughnessFactor=clamp(roughnessFactor+.064+.09*jointDepth-.12*exposed,.26,.94);
  #endif
`

// Local coordinates on each engine cover. Wisp has two narrow shoulders
// around a single fin. The shallow V on Raven faces the other direction.
// [half-span station, forward station, width, length, skew, louvre count]
export const coolers:Record<Airframe,readonly number[]>={
  falcon:[1.11,3.59,.59,.89,.21,5],
  wisp:[.49,2.03,.306,1.18,.28,6],
  volt:[1.19,3.22,.54,1.69,.66,8],
  orca:[1.10,3.2,.79,1.21,.045,5],
  raven:[1.26,2.63,.59,1.09,-.71,6]
}
export function engineCover(id:Airframe,side:number,b:Builder,top:(x:number,z:number)=>number){
  const [x,z,width,length,skew,count]=coolers[id]
  const at=(u:number,v:number,h:number):Pt=>{
    const span=x+(u-.5)*width,station=z+v*length+(span-x)*skew
    return [side*span,top(span,station)+h,station]
  }
  // Each slot has a deep reveal and a folded lip with a real trailing
  // face. Split at the crown so the whole bank follows the curved deck.
  for(let i=0;i<count;i++){
    const u0=i===0?.14:.035,u1=i===count-1?.85:.965
    const v=i/count,a=v+.07/count,c=v+.77/count,d=v+.88/count
    for(const [l,r] of [[u0,.5],[.5,u1]]){
      b.surface([at(l,v,.023),at(r,v,.023),at(r,d,.024),at(l,d,.024)],b.black)
      b.surface([at(l,a,.029),at(r,a,.029),at(r,c,.089),at(l,c,.089)],i%3?b.edge:b.titanium)
      b.surface([at(l,c,.089),at(r,c,.089),at(r,d,.027),at(l,d,.027)],b.coal)
      if(b.display)b.surface([at(l,c-.012,.09),at(r,c-.012,.09),at(r,c,.092),at(l,c,.092)],b.silver)
    }
    for(const l of [u0,u1])b.surface([at(l,a,.025),at(l,c,.089),at(l,d,.025)],b.black)
  }
  for(const u of [0,1]){
    const inset=u?-.035:.035
    b.surface([at(u,0,.028),at(u+inset,0,.028),at(u+inset,1,.028),at(u,1,.028)],b.titanium)
    if(b.display)for(const v of [.085,.49,.92]){
      const pin=new T.CylinderGeometry(.013,.016,.014,6).translate(...at(u+inset*.5,v,.033))
      b.add(pin,b.silver)
    }
  }
}

// Hinge drive fairings end ahead of the moving panel. The joint itself
// is still the original cut-out. Each aft face steps down into the gap.
export function hingeDrive(b:Builder,foil:(x:number,u:number,f:number)=>Pt,x:number,hinge:number){
  const at=(span:number,u:number,h:number):Pt=>{
    const p=foil(x+span,u,1)
    p[1]+=h
    return p
  }
  const nose=at(0,.55,.002)
  const crown=at(0,.673,.081),end=at(0,hinge-.017,.067)
  for(const side of [-1,1]){
    const shoulder=at(side*.077,.671,.001),lip=at(side*.071,hinge-.016,.004)
    b.surface([nose,crown,shoulder],b.paint)
    b.surface([crown,end,lip,shoulder],b.paint)
    b.surface([end,lip,at(0,hinge-.008,.005)],b.edge)
    if(b.display){
      const a=at(side*.021,.688,.069),c=at(side*.021,.71,.064)
      b.surface([a,c,at(0,.71,.079),at(0,.688,.082)],b.titanium)
    }
  }
}
