import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh,
  MeshStandardMaterial, Vector3 as V
} from 'three'

type Section={part:number,geometry:BufferGeometry}
type Rim={a:V,b:V,c:V}
const tooth=[.18,.42,.56,.75,.91]
const soot=new Color(0x34393d), crease=new Color(0x606b70), scrape=new Color(0x969b99)
let material:MeshStandardMaterial|undefined
const ab=new V(),ac=new V()
const faceArea=(a:V,b:V,c:V)=>ab.subVectors(b,a).cross(ac.subVectors(c,a)).lengthSq()

// Find only actual split borders, even when two paint batches duplicate the
// same vertices. Existing open edges, trailing edges and panel seams alone
// do not qualify. This runs once, only when the replay treatment is enabled.
export function tornSkin(sections:readonly Section[],anchors:readonly V[],size:number,separated?:number){
  const edges=new Map<number,Map<number,Rim>>()
  const grid=1000/size
  const points=new Map<number,number>()
  const key=(v:V)=>{
    // The mesh coordinates are expressed in scaled, aircraft-local units.
    const quant=Math.round(v.x*grid)+32768*Math.round(v.y*grid)+1073741824*Math.round(v.z*grid)
    let id=points.get(quant)
    if(id===undefined){id=points.size;points.set(quant,id)}
    return id
  }
  for(const {part,geometry} of sections){
    const p=geometry.attributes.restPoint??geometry.attributes.position,i=geometry.index!
    const cache=new Map<number,{v:V,key:number}>()
    const read=(n:number)=>{
      let entry=cache.get(n)
      if(!entry){
        const v=new V().fromBufferAttribute(p,n)
        entry={v,key:key(v)}
        cache.set(n,entry)
      }
      return entry
    }
    const edge=(ai:number,bi:number,ci:number)=>{
      // Only decorate edges close to the cut. Long faces elsewhere may
      // span a classification line but should not grow metal teeth.
      const ax=p.getX(ai),az=p.getZ(ai),bx=p.getX(bi),bz=p.getZ(bi)
      const x=Math.abs(ax+bx)/(2*size),z=(az+bz)/(2*size)
      if(Math.abs(x-2.34)>.56&&Math.abs(z-4.3-.16*x)>.48)return
      const dy=p.getY(ai)-p.getY(bi)
      if((ax-bx)**2+dy**2+(az-bz)**2<(.115*size)**2)return
      if(Math.abs(x-2.34-.12*Math.sin(z*3))>.44&&Math.abs(z-4.3-.16*x)>.48)return
      const a=read(ai),b=read(bi)
      if(a.key===b.key)return
      const id=Math.min(a.key,b.key)*1048576+Math.max(a.key,b.key)
      let byPart=edges.get(id)
      if(!byPart)edges.set(id,byPart=new Map())
      const old=byPart.get(part),c=read(ci).v
      // Coincident skins can have several source faces. Choose the one
      // with most area to keep the fold well-defined.
      if(!old||faceArea(a.v,b.v,c)>faceArea(a.v,b.v,old.c))byPart.set(part,{a:a.v,b:b.v,c})
    }
    for(let t=0;t<i.count;t+=3){
      const a=i.getX(t),b=i.getX(t+1),c=i.getX(t+2)
      edge(a,b,c);edge(b,c,a);edge(c,a,b)
    }
  }
  const buffers=anchors.map(()=>({position:[] as number[],color:[] as number[]}))
  for(const byPart of edges.values()){
    if(byPart.size<2||separated!==undefined&&!byPart.has(separated))continue
    for(const [part,{a,b,c}] of byPart){
      const run=new V().subVectors(b,a),length=run.length()
      const tangent=run.clone().divideScalar(length)
      const inside=new V().subVectors(c,a).addScaledVector(tangent,-new V().subVectors(c,a).dot(tangent))
      if(inside.length()<.018*size)continue
      inside.normalize()
      const normal=tangent.clone().cross(inside)
      const mid=a.clone().lerp(b,.5)
      // Fold toward the local panel centre in depth, not along the
      // existing skin. No added piece can leave its own section.
      if(normal.dot(anchors[part].clone().multiplyScalar(size).sub(mid))<0)normal.negate()
      const depth=Math.min(.24*size,.37*length)
      const offset=anchors[part].clone().multiplyScalar(size)
      const {position,color}=buffers[part]
      const tri=(x:V,y:V,z:V,m:Color,n:Color,o:Color)=>{
        for(const v of [x,y,z])position.push(v.x-offset.x,v.y-offset.y,v.z-offset.z)
        for(const v of [m,n,o])color.push(v.r,v.g,v.b)
      }

      // Long borders break into uneven, folded teeth. The root exactly
      // follows the source cut; the asymmetric lip overlaps no other object.
      const count=length>.82*size?3:1
      let low=a,high=a
      for(let j=0;j<=count;j++){
        const tip=j===count
        const t=tip?1:tooth[j+((5-count)>>1)]
        const next=a.clone().lerp(b,t)
        const n=tip?next:next.clone().addScaledVector(inside,-depth*(j%2===0?.67:.24))
          .addScaledVector(normal,depth*(j%2===0?-.44:.05))
        const r=tip?next:next.clone().addScaledVector(inside,depth*(j%2===0?.36:.55)).addScaledVector(normal,depth)
        if(j>0){
          tri(low,next,high,crease,soot,scrape)
          if(!tip)tri(high,next,n,scrape,crease,scrape)
          tri(low,r,next,soot,soot,crease)
          if(!tip)tri(low,low.clone().lerp(r,.43).addScaledVector(normal,depth*.15),r,soot,crease,soot)
        }else{
          tri(low,next,n,crease,soot,scrape)
          tri(low,r,next,soot,soot,crease)
        }
        low=next;high=n
      }
    }
  }
  return buffers.map(({position,color})=>{
    if(!position.length)return undefined
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(position,3))
    geometry.setAttribute('color',new Float32BufferAttribute(color,3))
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    material??=new MeshStandardMaterial({side:DoubleSide,vertexColors:true,metalness:.29,roughness:.69})
    const mesh=new Mesh(geometry,material)
    mesh.visible=false
    return mesh
  })
}
