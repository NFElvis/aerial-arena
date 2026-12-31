import * as T from 'three'
import type {Match} from '../core.ts'
import type {Raid} from './types.ts'

// Wide camera only. Build billboards in metres using the angular size of a
// display pixel. A course marker follows velocity rather than bank or heading.
const marks=[0xff5541,0x53deff,0x43edac,0xb8abff,0xff9468,0xff6188].map(c=>new T.Color(c))
const shadow=new T.Color(0x0e1b2b)
const samples=66,limit=6*(samples*12+18)
export class RaidTracks extends T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>{
  constructor(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(limit*3),3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage))
    super(g,new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,depthTest:false,
      toneMapped:false,side:T.DoubleSide,forceSinglePass:true,fog:false}))
    this.layers.set(1)
    this.renderOrder=20
    this.frustumCulled=false
    this.visible=false
  }
  update(s:Raid,history:Match[],cam:T.PerspectiveCamera,height:number){
    this.visible=true
    const {position,color}=this.geometry.attributes
    let index=0
    const right=new T.Vector3(1,0,0).applyQuaternion(cam.quaternion)
    const ahead=new T.Vector3(0,0,-1).applyQuaternion(cam.quaternion)
    const a=new T.Vector3(),b=new T.Vector3(),side=new T.Vector3(),course=new T.Vector3()
    const unit=2/(cam.projectionMatrix.elements[5]*Math.min(1250,Math.max(520,height)))
    const push=(point:T.Vector3,w:number,dy:number,tint:T.Color,f:number)=>{
      position.setXYZ(index,point.x+side.x*w+course.x*dy,point.y+side.y*w+course.y*dy,point.z+side.z*w+course.z*dy)
      color.setXYZW(index++,tint.r,tint.g,tint.b,f)
    }
    for(const [id,p] of s.p.entries()){
      if(!p.life)continue
      const ink=marks[s.network&&!s.sides![id]?0:id]
      a.copy(p)
      for(let j=1;j<=samples;j++){
        const sample=history[s.tick-j*3]?.p[id]
        if(!sample?.life)break
        b.copy(sample)
        const width=unit*a.distanceTo(cam.position)
        side.subVectors(a,b).cross(ahead).normalize()
        const fade=1-j/samples
        for(const bright of [false,true]){
          const tint=bright?ink:shadow,alpha=fade*(bright?.72:.36)
          const w=width*(bright?1.06:2.04)
          push(a,-w,0,tint,alpha);push(a,w,0,tint,alpha);push(b,w,0,tint,alpha)
          push(a,-w,0,tint,alpha);push(b,w,0,tint,alpha);push(b,-w,0,tint,alpha)
        }
        a.copy(b)
      }
      a.copy(p)
      const scale=unit*a.distanceTo(cam.position)
      side.set(p.vx,p.vy,p.vz).cross(ahead)
      if(side.lengthSq()<1e-6)side.copy(right)
      side.normalize()
      course.crossVectors(ahead,side)
      for(const bright of [false,true]){
        const base=scale*(bright?1:1.27),tint=bright?ink:shadow
        for(const d of [-1,1]){
          push(a,0,base*9,tint,.96)
          push(a,base*5*d,-base*6,tint,.96)
          push(a,0,-base*3,tint,.96)
        }
      }
    }
    this.geometry.setDrawRange(0,index)
    position.needsUpdate=color.needsUpdate=true
  }
}
