import * as T from 'three'
import type {Airframe} from './fleet.ts'
import {fins,tails,ravenForeplane,sectionAt} from './planform.ts'
import type {Pt} from './sculpt.ts'
import {exterior,leadingSetback,skinRows} from './outerShape.ts'
import {livery} from './livery.ts'

// A small solid proxy for sub-pixel details. Reuse the hull stations passed
// into the detailed builder, including the nacelles and the twin booms.
export class DistantHull {
  private vertices:number[]=[]
  private colors:number[]=[]
  private triangles:number[]=[]
  private face(pts:Pt[],tint:number|T.Color){
    const first=this.vertices.length/3
    for(const p of pts){
      this.vertices.push(...p)
      if(typeof tint==='number')this.colors.push(tint,tint,tint)
      else this.colors.push(tint.r,tint.g,tint.b)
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
  build(id:Airframe,team:number){
    const {base,band,signal}=livery(id,team),color=new T.Color(base)
    // Keep the large, distinctive colour masses when the small proxy takes
    // over. Bake tints relative to the material, with no atlas or extra draw.
    const tint=(ink:string,mix:number)=>{
      const t=new T.Color(ink).lerp(color,mix)
      return t.setRGB(t.r/color.r,t.g/color.g,t.b/color.b)
    }
    const dark=tint(band,.09),stripe=tint(signal,.32)
    const tip=skinRows[id].at(-1)![0],flash=.878*tip
    const rows=[...skinRows[id],sectionAt(id,flash)].sort((a,b)=>a[0]-b[0])
    for(const s of [-1,1]){
      for(let i=1;i<rows.length;i++){
        const [x,a,b,y]=rows[i-1],[u,c,d,h]=rows[i]
        this.face([[s*x,y,a+leadingSetback(id,x,0)],[s*u,h,c+leadingSetback(id,u,0)],
          [s*u,h,d],[s*x,y,b]],x>=flash?stripe:1.03)
      }
      if(id!=='wisp'||s===1){
        const [a,c,d,e]=fins[id].map(([x,y,z]):Pt=>[s*x,y,z])
        const top=(a:Pt,b:Pt):Pt=>[a[0]*.1+b[0]*.9,a[1]*.1+b[1]*.9,a[2]*.1+b[2]*.9]
        const left=top(a,c),right=top(e,d)
        this.face([a,left,right,e],dark);this.face([left,c,d,right],stripe)
      }
      if(id!=='volt')this.face(tails[id].map(([x,z])=>[s*x,id==='falcon'?-.1:.3,z]),.97)
      if(id==='raven')this.face(ravenForeplane.map(([x,z])=>[s*x,.34,z]),.97)
    }
    const [z,w,l,h,y]=exterior[id].glass
    this.sections([[z-2.57*l,w*.045,.029,y-.13],[z-1.53*l,w*.823,.701*h,y-.097],
      [z+.21*l,w,h,y+.03],[z+1.89*l,w*.744,h*.563,y+.131],[z+2.68*l,w*.05,.032,y+.134]],0,.24)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setIndex(this.triangles);g.computeVertexNormals()
    return new T.Mesh(g,new T.MeshStandardMaterial({side:T.DoubleSide,color,vertexColors:true,metalness:.17,roughness:.62}))
  }
}
