import {BufferGeometry,Group,Mesh,MeshBasicMaterial,Quaternion,Vector3 as V} from 'three'
import {orientation,type Plane} from './core.ts'
import {fleet} from './fleet.ts'
import type {Jet} from './jet.ts'
import {tornPosition,type FlightPath} from './aftermath.ts'
import {tornSkin} from './tornSkin.ts'
import {applyFragmentRotation,splitAt} from './fragmentRotation.ts'
import {buildSeamGlow,updateSeamGlow,type SeamGlow,type SeamSource} from './lastLight.ts'
export {splitAt}

// Replay-only poses, sampled analytically. No force, fragment or detached
// surface is added to the match, so a seek back restores the complete model.
const pieces=[
  {anchor:new V(0,0,-.5),drift:new V(.7,-1,-7)},
  {anchor:new V(-4.1,0,1.6),drift:new V(-16,4,-3)},
  {anchor:new V(4.1,0,1.6),drift:new V(14,-3,-1)},
  {anchor:new V(0,.5,5.8),drift:new V(3,7,13)}
]

// Anchor the coloured streaks and smoke to the same tumbling panels.
export function fragmentPosition(out:V,a:Plane,q:Quaternion,id:number,age:number){
  const part=pieces[id],h=Math.max(0,age-splitAt)
  const spread=1-Math.exp(-1.65*h)
  out.copy(part.anchor).multiplyScalar(fleet[a.jet].distance).addScaledVector(part.drift,spread)
    .applyQuaternion(q)
  // A small common drift preserves the original direction of motion while
  // the camera widens. A ground impact stays near the point of contact.
  const travel=a.crashed?0:(1-Math.exp(-1.85*h))*.065
  out.x+=a.x+a.vx*travel
  out.y+=a.y+a.vy*travel-8*h*h
  out.z+=a.z+a.vz*travel
  return out
}

export class Wreckage extends Group{
  readonly parts=pieces.map(()=>new Group())
  private rims?:ReturnType<typeof tornSkin>
  readonly seams:SeamSource[]=[]
  private glows:SeamGlow[]=[]
  private readonly size:number
  constructor(jet:Pick<Jet,'skinPanels'|'model'>){
    super()
    this.add(...this.parts)
    const size=this.size=fleet[jet.model].distance
    for(const {mesh,full} of jet.skinPanels){
      // The hot exhaust rings are light sources, not airframe skin.
      if(mesh.material instanceof MeshBasicMaterial)continue
      const position=full.attributes.position,index=full.index!
      const groups=pieces.map(()=>[] as number[])
      for(let i=0;i<index.count;i+=3){
        const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
        const x=(position.getX(a)+position.getX(b)+position.getX(c))/(3*size)
        const z=(position.getZ(a)+position.getZ(b)+position.getZ(c))/(3*size)
        const tail=z>4.3+.16*Math.abs(x)
        const outboard=Math.abs(x)>2.34+.12*Math.sin(z*3)
        groups[tail?3:outboard?x<0?1:2:0].push(a,b,c)
      }
      for(const [id,indices] of groups.entries()){
        if(!indices.length)continue
        const g=new BufferGeometry()
        for(const [name,attr] of Object.entries(full.attributes))g.setAttribute(name,attr)
        g.setIndex(indices)
        const panel=new Mesh(g,mesh.material)
        panel.position.copy(pieces[id].anchor).multiplyScalar(-size)
        panel.receiveShadow=mesh.receiveShadow
        this.parts[id].add(panel)
      }
    }
  }
  private showRims(active:boolean){
    if(active&&!this.rims){
      const sections=this.parts.flatMap((group,part)=>group.children.flatMap(child=>
        child instanceof Mesh?[{part,geometry:child.geometry as BufferGeometry}]:[]))
      this.rims=tornSkin(sections,pieces.map(p=>p.anchor),this.size)
      this.rims.forEach((mesh,id)=>{if(mesh)this.parts[id].add(mesh)})
      for(const part of [0,3] as const){
        const rim=this.rims[part]
        if(!rim)continue
        const glow=buildSeamGlow(rim.geometry,part,this.size)
        if(!glow)continue
        this.glows.push(glow);this.seams.push(glow.source)
        this.parts[part].add(glow.mesh)
      }
    }
    this.rims?.forEach(mesh=>{if(mesh)mesh.visible=active})
  }
  pose(a:Plane,age:number,sculpt=false){
    const q=orientation(a),h=Math.max(0,age-splitAt)
    this.visible=age>=splitAt
    this.showRims(sculpt&&h>.032)
    for(const glow of this.glows)updateSeamGlow(glow,h,sculpt)
    for(const [id,part] of this.parts.entries()){
      fragmentPosition(part.position,a,q,id,age)
      applyFragmentRotation(part.quaternion,q,id,age,sculpt)
    }
  }
  peel(a:Plane,track:FlightPath,age:number){
    const q=orientation(a),centre=new V(a.x,a.y,a.z)
    const missing=track.side<0?1:2
    this.visible=true
    this.showRims(false)
    for(const glow of this.glows)updateSeamGlow(glow,0,false)
    for(const [id,part] of this.parts.entries()){
      if(id===missing)tornPosition(part.position,part.quaternion,track,age)
      else{
        part.position.copy(pieces[id].anchor).multiplyScalar(fleet[a.jet].distance).applyQuaternion(q).add(centre)
        part.quaternion.copy(q)
      }
    }
  }
}
