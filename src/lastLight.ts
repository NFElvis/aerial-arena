import {position,type Plane} from './core.ts'
import {BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 as V} from 'three'

export type LightPart=0|3
export type SeamSource={local:V,tangent:V,part:LightPart}
export type SeamGlow={mesh:Mesh<BufferGeometry,MeshBasicMaterial>,source:SeamSource}
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const ease=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}

export function seamHeat(h:number, part:LightPart,quiet:boolean){
  if(!Number.isFinite(h)||h<=0||quiet)return 0
  // h is elapsed render time since split, not the director's slowed clock.
  // Rear loses the bright copper first. Belly holds a dim rust-red scar.
  return part===3?
    .78*ease(.033,.15,h)*(1-ease(.21,.89,h)):
    .54*ease(.103,.31,h)*(1-ease(.45,1.26,h))
}

// Feed only the generated cut mesh, in the fragment group's local space.
// Its non-indexed triangles are already wholly inside existing folds.
export function buildSeamGlow(rim:BufferGeometry, part:LightPart,size:number):SeamGlow|undefined{
  const attr=rim.getAttribute('position')
  if(rim.index||!attr||!Number.isFinite(size)||size<=0)return
  const points=[new V(),new V(),new V()],mid=new V(),ab=new V(),ac=new V()
  const best=[new V(),new V(),new V()]
  const candidates:{corners:V[],center:V,grade:number}[]=[]
  let high=0
  for(let i=0;i+2<attr.count;i+=3){
    for(let j=0;j<3;j++)points[j].fromBufferAttribute(attr,i+j)
    const [a,b,c]=points
    mid.copy(a).add(b).add(c).multiplyScalar(1/3)
    // Part zero also borders its wings. Reject those seams: keep the back
    // cut as the only warm area on the middle, and leave detached wings dim.
    if(part===0&&(mid.z<3.9*size||Math.abs(mid.x)>2.0*size))continue
    if(part===3&&Math.abs(mid.x)>1.6*size)continue
    const cross=ab.subVectors(b,a).cross(ac.subVectors(c,a))
    const area=cross.length()
    if(!Number.isFinite(area)||area<.016*size*size)continue
    // Favour a broad visible fold, mildly biased to opposite sides.
    const grade=area*(.65+.35*Math.abs(cross.y)/area)*(1+.16*clamp((part===3?mid.x:-mid.x)/size+.45))
    candidates.push({corners:points.map(v=>v.clone()),center:mid.clone(),grade})
    if(grade>high){high=grade;for(let j=0;j<3;j++)best[j].copy(points[j])}
  }
  if(high<=0)return
  const center=best[0].clone().add(best[1]).add(best[2]).multiplyScalar(1/3)
  // Gently shade from one brighter corner. All vertices stay barycentrically
  // inside the selected metal triangle, with one dim contrast vein.
  const amounts=part===3?[.82,.78,.52]:[.83,.51,.75]
  const inset=best.map((v,i)=>center.clone().lerp(v,amounts[i]))
  const tangent=new V(),edge=new V()
  for(let i=0;i<3;i++)if(edge.subVectors(inset[(i+1)%3],inset[i]).lengthSq()>tangent.lengthSq())tangent.copy(edge)
  tangent.normalize()
  const colors=(part===3?[0xc45e32,0x6b2116,0x9b321b]:[0xa65329,0x8a301d,0x602b21]).map(c=>new Color(c))
  const geometry=new BufferGeometry()
  const pos=inset.flatMap(v=>v.toArray()),rgb=colors.flatMap(c=>c.toArray())
  // Light can cross adjacent tooth facets, but never jump to another
  // disconnected edge. Pick only triangles geometrically touching the
  // primary triangle (edge or vertex), in a single batched mesh.
  const near=candidates.filter(v=>v.grade!==high&&v.center.distanceTo(center)<.66*size&&
    v.corners.some(p=>best.some(q=>p.distanceToSquared(q)<1e-10*size*size)))
  near.sort((a,b)=>b.grade-a.grade)
  for(const [j,face] of near.slice(0,3).entries()){
    const reach=.91-j*.11,f=.72-j*.11
    for(let i=0;i<3;i++){
      pos.push(...face.center.clone().lerp(face.corners[i],reach).toArray())
      rgb.push(...colors[(i+j)%3].clone().multiplyScalar(f).toArray())
    }
  }
  geometry.setAttribute('position',new Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new Float32BufferAttribute(rgb,3))
  geometry.computeBoundingSphere()
  const mesh=new Mesh(geometry,new MeshBasicMaterial({
    transparent:true,opacity:0,vertexColors:true,side:DoubleSide,depthWrite:false,depthTest:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }))
  mesh.visible=false
  return {mesh,source:{local:center,tangent,part}}
}

// Even if a stale cached group is visible unexpectedly, an inactive
// endpoint does not leave a transparent draw in the scene.
export function updateSeamGlow(glow:SeamGlow|undefined,h:number,sculpt:boolean){
  if(!glow)return
  const alpha=sculpt?seamHeat(h,glow.source.part,false):0
  glow.mesh.visible=alpha>.008
  glow.mesh.material.opacity=alpha
}

type Brush=(p:V,d:number,r:number,g:number,b:number,a:number,form:number,theta:number)=>void
type Sample=(source:SeamSource,time:number,out:V,tangent:V)=>void
type Width=(p:V,d:number,limit:number)=>number
type Angle=(p:V,tip:V)=>number

// Historical points are drawn entirely from the recorded transform, no
// frame-to-frame accumulator. Current-root attachment is only smoke, never
// emissive. Two slightly overlapped brush silhouettes at most per source.
export function paintSeamSmoke(
  sources:readonly SeamSource[],end:number,split:number,size:number,quiet:boolean,
  sample:Sample,smoke:Brush,width:Width,angle:Angle
){
  const h=end-split
  if(quiet||!Number.isFinite(h)||h<.035||h>1.63||sources.length===0)return
  const p=new V(),tip=new V(),tangent=new V(),now=new V(),axis=new V(),next=new V()
  for(const source of sources){
    const rear=source.part===3
    sample(source,end,now,tangent)
    if(rear)sample(source,Math.max(split,end-.094),next,axis)
    else sample(source,Math.max(split,end-.057),next,axis)
    axis.subVectors(next,now)
    if(axis.lengthSq()<1e-7)axis.copy(tangent)
    if(axis.lengthSq()<1e-7)continue
    axis.normalize()
    for(let i=0;i<(rear?2:1);i++){
      const lag=rear?(i?.147:.044):.052
      const birth=end-lag
      if(birth<=split)continue
      const older=birth-split
      const power=rear?ease(.035,.21,older)*(1-ease(.71,1.39,older)):
        ease(.15,.31,older)*(1-ease(.75,1.57,older))
      if(power<=.006)continue
      sample(source,birth,p,tangent)
      p.addScaledVector(tangent,(rear?-.16:.14)*size)
      p.y+=(rear?(i?.64:.19):.14)*size
      tip.copy(p).add(axis);tip.y+=rear?.24:.18
      const d=width(p,(rear?(i?2.9:2.06):1.68)*size,rear?.045:.029)
      if(d<=0)continue
      const c=rear?(i?.092:.054):.074
      smoke(p,d,c,c*.86,c*.81,power*(rear?(i?.26:.39):.24),rear?(i?5.62:5.43):5.25,angle(p,tip))
    }
  }
}

// Smoke lingers where separation began; unlike the four tumbling panels,
// it need not follow the subject down. The lens uses this same reference.
export function ashCentre(a:Plane,t:number){
  const p=position(a),u=Math.max(0,t-.16)
  p.y+=1.1+u*(4.3+1.8*u)
  return p
}
