import * as T from 'three'
import type {Airframe} from './fleet.ts'
import {fins,tails,ravenForeplane,sectionAt} from './planform.ts'
import type {Pt} from './sculpt.ts'
import {exterior,leadingSetback,paintExtent,skinRows} from './outerShape.ts'
import {boundaries,hinge} from './surfaces.ts'
import {livery} from './livery.ts'
import {rimFactor} from './nozzles.ts'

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
  outline(rows:number[][],rim:T.BufferGeometry){
    this.sections(rows.slice(0,-1),0,1)
    // Stitch the last octagon to the actual aft section. Its two shoulders
    // and swept saddle cannot be represented by a single oval. Both rings
    // start at the dorsal centreline and run clockwise when seen from aft.
    const p=rim.attributes.position,first=this.vertices.length/3
    let edge=0
    for(let i=0;i<p.count;i++){
      if(p.getX(i)>p.getX(edge))edge=i
      this.vertices.push(p.getX(i),p.getY(i),p.getZ(i))
      this.colors.push(.58,.58,.58)
    }
    // The top uses more samples than the belly. Match at the chine so the
    // side of the octagon cannot twist down underneath an engine.
    const prev=(i:number)=>{
      const j=Math.min(i,p.count-i)
      const arc=j<=edge?j/edge:1+(j-edge)/(p.count/2-edge)
      const k=Math.round(2*arc)
      return first-8+(j===i?k:8-k)%8
    }
    for(let i=0;i<p.count;i++){
      const a=prev(i),b=prev(i+1),next=first+(i+1)%p.count
      this.triangles.push(a,first+i,next)
      if(a!==b)this.triangles.push(a,next,b)
    }
    for(const k of rim.index!.array)this.triangles.push(first+k)
  }
  sections(rows:number[][],x:number,tint:number,transform?:T.Matrix4,power=2){
    const sides=8,offset=this.vertices.length/3
    for(let i=0;i<rows.length;i++){
      const [z,w,h,y]=rows[i]
      for(let j=0;j<sides;j++){
        const t=j*Math.PI*2/sides
        const dx=w*Math.sin(t),dy=h*Math.cos(t)
        const k=transform?rimFactor(dx,dy,power):1
        const v=new T.Vector3(x+dx*k,y+dy*k,z)
        if(transform)v.applyMatrix4(transform)
        this.vertices.push(v.x,v.y,v.z);this.colors.push(tint,tint,tint)
        if(!i)continue
        const a=offset+(i-1)*sides+j,b=offset+(i-1)*sides+(j+1)%sides
        this.triangles.push(a,a+sides,b,b,a+sides,b+sides)
      }
    }
    if(transform){
      // Stop the bright, open fuselage from showing through the exhaust
      // when the small mesh takes over. Keep the throat in this batch.
      const k=this.vertices.length-3*sides
      const ring=Array.from({length:sides},(_,i)=>this.vertices.slice(k+3*i,k+3*i+3) as Pt)
      this.face(ring,new T.Color(0x421a0d))
    }
  }
  build(id:Airframe,team:number,atlas?:T.Texture){
    const {base,band,signal,lower}=livery(id,team),color=new T.Color(base)
    // Keep the large, distinctive colour masses when the small proxy takes
    // over. Bake tints relative to the material, without another draw.
    const tint=(ink:string,mix:number)=>{
      const t=new T.Color(ink).lerp(color,mix)
      return t.setRGB(t.r/color.r,t.g/color.g,t.b/color.b)
    }
    const dark=tint(band,.09),stripe=tint(signal,.32)
    const wingFaces:number[]=[]
    const tip=skinRows[id].at(-1)![0],flash=.878*tip
    const rows=[...skinRows[id],sectionAt(id,flash)].sort((a,b)=>a[0]-b[0])
    for(const s of [-1,1]){
      for(let i=1;i<rows.length;i++){
        const [x,a,b,y]=rows[i-1],[u,c,d,h]=rows[i]
        if(lower)wingFaces.push(this.vertices.length/3)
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
    const mat=new T.MeshStandardMaterial({side:T.DoubleSide,color,vertexColors:true,metalness:.17,roughness:.62})
    // A single double-sided wing replaces both skins and the elevons. Keep
    // the original wing flashes using the resident map, even in a bank.
    if(lower&&atlas){
      const {start,width,length}=paintExtent(id),[inner,,outer]=boundaries[id]
      const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
      const chord=new T.BufferAttribute(new Float32Array(p.count),1)
      for(const i of wingFaces)for(let j=i;j<i+4;j++){
        const x=p.getX(j),z=p.getZ(j),[,a,b]=sectionAt(id,Math.abs(x))
        uv.setXY(j,.5+x/width,1-(z-start-p.getY(j)*.09)/length)
        chord.setX(j,z-T.MathUtils.lerp(a,b,hinge))
      }
      g.setAttribute('uv',uv);g.setAttribute('chord',chord)
      mat.map=atlas
      mat.customProgramCacheKey=()=>'two-tone-wing'
      mat.onBeforeCompile=shader=>{
        shader.uniforms.graphite={value:new T.Color(lower)}
        shader.uniforms.elevon={value:new T.Vector2(inner,outer)}
        shader.uniforms.noseCap={value:exterior[id].cap}
        shader.vertexShader='attribute float chord; varying vec4 vWing;\n'+shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWing=vec4(normal.y,abs(position.x),chord,position.z);')
        shader.fragmentShader='uniform vec3 graphite; uniform vec2 elevon; uniform float noseCap; varying vec4 vWing;\n'+shader.fragmentShader
          .replace('#include <map_fragment>','')
          .replace('#include <color_fragment>',`#include <color_fragment>
            if(vMapUv.x>0.){
              bool underside=(gl_FrontFacing?1.:-1.)*vWing.x<0.;
              bool flap=vWing.z>0. && vWing.y>elevon.x && vWing.y<elevon.y;
              diffuseColor.rgb=texture2D(map,vMapUv).rgb;
              if(underside)diffuseColor.rgb*=flap?vec3(.66):graphite;
            }else if(vWing.w<noseCap)diffuseColor.rgb=graphite;`)
      }
    }
    return new T.Mesh(g,mat)
  }
}
