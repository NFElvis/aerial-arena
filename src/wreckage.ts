import {BufferGeometry,Group,Mesh,MeshBasicMaterial,Quaternion,Vector3 as V} from 'three'
import {orientation,type Plane} from './core.ts'
import {fleet} from './fleet.ts'
import type {Jet} from './jet.ts'
import {tornPosition,type FlightPath} from './aftermath.ts'

// Replay-only poses, sampled analytically. No force, fragment or detached
// surface is added to the match, so a seek back restores the complete model.
export const splitAt=.105
const pieces=[
  {anchor:new V(0,0,-.5),drift:new V(.7,-1,-7),spin:new V(-.52,.38,.86)},
  {anchor:new V(-4.1,0,1.6),drift:new V(-16,4,-3),spin:new V(1.5,-1,3.2)},
  {anchor:new V(4.1,0,1.6),drift:new V(14,-3,-1),spin:new V(-2,1.1,-2.7)},
  {anchor:new V(0,.5,5.8),drift:new V(3,7,13),spin:new V(2.7,.61,-.85)}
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
  constructor(jet:Pick<Jet,'skinPanels'|'model'>){
    super()
    this.add(...this.parts)
    const size=fleet[jet.model].distance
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
  pose(a:Plane,age:number){
    const q=orientation(a),h=Math.max(0,age-splitAt)
    this.visible=age>=splitAt
    for(const [id,part] of this.parts.entries()){
      const {spin}=pieces[id]
      fragmentPosition(part.position,a,q,id,age)
      part.rotation.set(spin.x*h,spin.y*h,spin.z*h)
      part.quaternion.premultiply(q)
    }
  }
  peel(a:Plane,track:FlightPath,age:number){
    const q=orientation(a),centre=new V(a.x,a.y,a.z)
    const missing=track.side<0?1:2
    this.visible=true
    for(const [id,part] of this.parts.entries()){
      if(id===missing)tornPosition(part.position,part.quaternion,track,age)
      else{
        part.position.copy(pieces[id].anchor).multiplyScalar(fleet[a.jet].distance).applyQuaternion(q).add(centre)
        part.quaternion.copy(q)
      }
    }
  }
}
