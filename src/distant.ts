import * as T from 'three'
import type {Airframe} from './fleet.ts'
import {fins,tails,wings,ravenForeplane} from './planform.ts'
import type {Pt} from './sculpt.ts'

// A small solid proxy for sub-pixel details. Reuse the hull stations passed
// into the detailed builder, including the nacelles and the twin booms.
export class DistantHull {
  private vertices:number[]=[]
  private colors:number[]=[]
  private triangles:number[]=[]
  private face(pts:Pt[],tint:number){
    const first=this.vertices.length/3
    for(const p of pts){
      this.vertices.push(...p);this.colors.push(tint,tint,tint)
    }
    for(let j=2;j<pts.length;j++)this.triangles.push(first,first+j-1,first+j)
  }
  sections(rows:number[][],x:number,tint:number,transform?:T.Matrix4){
    const sides=8,offset=this.vertices.length/3
    for(let i=0;i<rows.length;i++){
      const [z,w,h,y]=rows[i]
      for(let j=0;j<sides;j++){
        const t=j*Math.PI*2/sides
        const v=new T.Vector3(x+w*Math.sin(t),y+h*Math.cos(t),z)
        if(transform)v.applyMatrix4(transform)
        this.vertices.push(v.x,v.y,v.z);this.colors.push(tint,tint,tint)
        if(!i)continue
        const a=offset+(i-1)*sides+j,b=offset+(i-1)*sides+(j+1)%sides
        this.triangles.push(a,a+sides,b,b,a+sides,b+sides)
      }
    }
  }
  build(id:Airframe,color:string){
    for(const s of [-1,1]){
      const rows=wings[id]
      for(let i=1;i<rows.length;i++){
        const [x,a,b,y]=rows[i-1],[u,c,d,h]=rows[i]
        this.face([[s*x,y,a],[s*u,h,c],[s*u,h,d],[s*x,y,b]],1.06)
      }
      if(id!=='wisp'||s===1)this.face(fins[id].map(([x,y,z])=>[s*x,y,z]),.83)
      if(id!=='volt')this.face(tails[id].map(([x,z])=>[s*x,id==='falcon'?-.1:.3,z]),.97)
      if(id==='raven')this.face(ravenForeplane.map(([x,z])=>[s*x,.34,z]),.97)
    }
    const z=id==='volt'?-5.45:id==='wisp'?-3.66:-4.27,y=id==='orca'?1.2:.81
    this.sections([[z-2,.17,.09,y],[z,.72,.81,y],[z+1.82,.49,.24,y]],0,.24)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setIndex(this.triangles);g.computeVertexNormals()
    return new T.Mesh(g,new T.MeshStandardMaterial({side:T.DoubleSide,color,vertexColors:true,metalness:.17,roughness:.62}))
  }
}
