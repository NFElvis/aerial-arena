import {BufferGeometry,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,Quaternion,Vector3 as V} from 'three'
import {orientation,type Plane} from './core.ts'
import {fleet} from './fleet.ts'
import type {Jet} from './jet.ts'
import {aftPivot,tailPosition,tornPosition,wingRelease,type FlightPath} from './aftermath.ts'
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
  {anchor:aftPivot,drift:new V(3,7,13)}
]
function partAt(x:number,z:number){
  if(z>4.3+.16*Math.abs(x))return 3
  return Math.abs(x)>2.34+.12*Math.sin(z*3)?x<0?1:2:0
}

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
  private partial=new Map<number,ReturnType<typeof tornSkin>>()
  private sections:{part:number,geometry:BufferGeometry}[]=[]
  readonly seams:SeamSource[]=[]
  private glows:SeamGlow[]=[]
  private readonly size:number
  private stores:(()=>void)[]=[]
  constructor(jet:Pick<Jet,'skinPanels'|'model'>&Partial<Pick<Jet,'mountedStores'>>){
    super()
    this.add(...this.parts)
    const size=this.size=fleet[jet.model].distance
    for(const {mesh,full} of jet.skinPanels){
      // The hot exhaust rings are light sources, not airframe skin.
      if(mesh.material instanceof MeshBasicMaterial)continue
      // Split hinged surfaces in their resting pose. A different seek
      // order must not change which side owns a triangle permanently.
      const position=full.attributes.restPoint??full.attributes.position,index=full.index!
      const groups=pieces.map(()=>[] as number[])
      for(let i=0;i<index.count;i+=3){
        const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
        const x=(position.getX(a)+position.getX(b)+position.getX(c))/(3*size)
        const z=(position.getZ(a)+position.getZ(b)+position.getZ(c))/(3*size)
        groups[partAt(x,z)].push(a,b,c)
      }
      for(const [id,indices] of groups.entries()){
        if(!indices.length)continue
        const g=new BufferGeometry()
        for(const [name,attr] of Object.entries(full.attributes))g.setAttribute(name,attr)
        g.setIndex(indices)
        this.sections.push({part:id,geometry:g})
        const panel=new Mesh(g,mesh.material)
        panel.position.copy(pieces[id].anchor).multiplyScalar(-size)
        panel.receiveShadow=mesh.receiveShadow
        this.parts[id].add(panel)
      }
    }
    // The jet is hidden at separation. Keep the *remaining* stores on
    // their own wing instead of losing an entire loadout in that frame.
    // Reuse the live geometry and colours, never its instance transforms.
    const kit=jet.mountedStores
    if(!kit)return
    const m=new Matrix4(),offset=new V()
    const attach=()=>{
      offset.setFromMatrixPosition(m)
      const id=partAt(offset.x/size,offset.z/size)
      m.setPosition(offset.addScaledVector(pieces[id].anchor,-size))
      m.premultiply(this.parts[id].matrix)
    }
    // The port follows the local section just like a remaining store.
    // A warm-up may have prepared the wreck before the final loadout.
    if(kit.primary){
      const source=kit.primary,gun=new Mesh(source.geometry,source.material)
      gun.matrixAutoUpdate=false
      this.add(gun)
      this.stores.push(()=>{
        gun.visible=source.visible
        gun.geometry=source.geometry
        m.compose(source.position,source.quaternion,source.scale)
        attach();gun.matrix.copy(m);gun.matrixWorldNeedsUpdate=true
      })
    }
    for(const source of kit.rows){
      const row=new InstancedMesh(source.geometry,source.material,source.instanceMatrix.count)
      row.frustumCulled=false
      this.add(row)
      this.stores.push(()=>{
        row.visible=source.visible&&source.count>0
        if(!row.visible)return
        row.count=source.count;row.instanceColor=source.instanceColor
        for(let i=0;i<row.count;i++){
          source.getMatrixAt(i,m);attach();row.setMatrixAt(i,m)
        }
        row.instanceMatrix.needsUpdate=true
      })
    }
    for(const pod of kit.pods.children){
      const shell=pod.clone()
      shell.matrixAutoUpdate=false
      this.add(shell)
      this.stores.push(()=>{
        shell.visible=kit.pods.visible
        if(!shell.visible)return
        m.compose(pod.position,pod.quaternion,pod.scale)
        attach();shell.matrix.copy(m);shell.matrixWorldNeedsUpdate=true
      })
    }
  }
  private updateStores(){
    for(const part of this.parts)part.updateMatrix()
    for(const sync of this.stores)sync()
  }
  // Build only the cut the director will actually show. The group is
  // hidden until pose/peel, and neither the jet nor its stocks are moved.
  prepare(track:FlightPath){
    if(track.kind==='breakup')this.showRims(true)
    else if(track.kind==='wing'||track.sever!==undefined)this.showRims(false,this.missingPart(track))
    this.showRims(false)
  }
  private missingPart(track:FlightPath){
    return track.sever!==undefined?3:track.side<0?1:2
  }
  private showRims(active:boolean,separated?:number){
    // A single missing wing exposes only the two faces of that cut.
    // Cache each index set independently. Never rescan an added rim.
    if(separated!==undefined&&!this.partial.has(separated)){
      const edges=tornSkin(this.sections,pieces.map(p=>p.anchor),this.size,separated)
      this.partial.set(separated,edges)
      edges.forEach((mesh,id)=>{if(mesh)this.parts[id].add(mesh)})
    }
    for(const [part,rims] of this.partial)
      for(const rim of rims)if(rim)rim.visible=part===separated
    if(active&&!this.rims){
      this.rims=tornSkin(this.sections,pieces.map(p=>p.anchor),this.size)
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
    this.updateStores()
  }
  peel(a:Plane,track:FlightPath,age:number,sculpt=false){
    const q=orientation(a),centre=new V(a.x,a.y,a.z)
    const missing=this.missingPart(track)
    this.visible=true
    this.showRims(false,sculpt&&age>(track.sever??wingRelease)+.022?missing:undefined)
    for(const glow of this.glows)updateSeamGlow(glow,0,false)
    for(const [id,part] of this.parts.entries()){
      if(id===missing)(missing===3?tailPosition:tornPosition)(part.position,part.quaternion,track,age)
      else{
        part.position.copy(pieces[id].anchor).multiplyScalar(fleet[a.jet].distance).applyQuaternion(q).add(centre)
        part.quaternion.copy(q)
      }
    }
    this.updateStores()
  }
}
