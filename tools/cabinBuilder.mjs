// Local metres relative to the pilot. Bake contact shading and pack the
// static assembly at build time, not on the first switch into the cockpit.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {deflateRawSync} from 'node:zlib'

const vec=p=>new T.Vector3(...p)
const axis=new T.Vector3(0,0,1)
const byte=x=>Math.max(0,Math.min(255,Math.round(x*255)))
export const finish=(color,rough=.67,metal=.28,wear=.22)=>[
  color>>16,(color>>8)&255,color&255,byte(rough),byte(metal),byte(wear)]

export class Assembly{
  pos=[]
  norm=[]
  finish=[]
  ids=[]
  vertices=new Map()
  mounted(matrix,build){
    const parent=this.frame
    this.frame=parent?parent.clone().multiply(matrix):matrix
    try{build()}finally{this.frame=parent}
  }
  vertex(x,y,z,nx,ny,nz,coat){
    const p=[x,y,z].map(n=>Math.round(n*20000))
    const n=[nx,ny,nz].map(v=>Math.round(v*127))
    const key=p.join(',')+'|'+n.join(',')+'|'+coat.join(',')
    const cached=this.vertices.get(key)
    if(cached!==undefined)return cached
    const i=this.pos.length/3
    if(p.some(v=>!Number.isFinite(v)||Math.abs(v)>32767))throw Error('Cabin out of bounds '+p)
    this.pos.push(...p);this.norm.push(...n);this.finish.push(...coat)
    this.vertices.set(key,i)
    return i
  }
  add(coat,shape){
    if(this.frame)shape.applyMatrix4(this.frame)
    const p=shape.attributes.position,n=shape.attributes.normal
    const indices=[]
    for(let i=0;i<p.count;i++)indices.push(this.vertex(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),coat))
    const idx=shape.index?.array
    for(let j=0;j<(idx?.length??p.count);j+=3){
      const a=indices[idx?idx[j]:j],b=indices[idx?idx[j+1]:j+1],c=indices[idx?idx[j+2]:j+2]
      if(a!==b&&a!==c&&b!==c)this.ids.push(a,b,c)
    }
    shape.dispose()
  }
  box(m,p,w,h,d,b=0,roll=0,pitch=0,yaw=0){
    const g=b?new RoundedBoxGeometry(w,h,d,1,b):new T.BoxGeometry(w,h,d)
    this.add(m,g.rotateX(pitch).rotateZ(roll).rotateY(yaw).translate(...p))
  }
  barrel(m,p,r,d,front=r,n=16,roll=0,yaw=0,pitch=0){
    this.add(m,new T.CylinderGeometry(front,r,d,n).rotateX(Math.PI/2)
      .rotateZ(roll).rotateY(yaw).rotateX(pitch).translate(...p))
  }
  collar(m,p,outer,inner,depth=0,segments=36){
    const surf=new T.RingGeometry(inner,outer,segments)
    if(depth){
      const v=surf.attributes.position
      for(let i=0;i<=segments;i++)v.setZ(i,depth)
      surf.computeVertexNormals()
    }
    this.add(m,surf.translate(...p))
  }
  cable(m,points,r,steps=20,n=8){
    const curve=new T.CatmullRomCurve3(points.map(vec))
    this.add(m,new T.TubeGeometry(curve,steps,r,n))
  }
  plate(m,points,z,d,bevel=0){
    const path=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    const g=new T.ExtrudeGeometry(path,{depth:d,bevelEnabled:!!bevel,
      bevelSegments:1,bevelSize:bevel,bevelThickness:bevel,steps:1})
    this.add(m,g.translate(0,0,z-d))
  }
  // A swept closed section. Local u is outward from the aperture,
  // v is towards the pilot. Keep the hard breaks between adjacent faces.
  profile(stations,section){
    for(let k=0;k<section.length;k++){
      const [x,y,coat]=section[k]
      const [xx,yy]=section[(k+1)%section.length]
      const points=[],indices=[]
      for(const [i,frame] of stations.entries()){
        for(const [u,v] of [[x,y],[xx,yy]]){
          const p=frame.center.clone().addScaledVector(frame.out,u*frame.scale).addScaledVector(axis,v)
          points.push(p.x,p.y,p.z)
        }
        if(i){
          const a=2*i-2
          indices.push(a,a+2,a+3,a,a+3,a+1)
        }
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(points,3))
      g.setIndex(indices);g.computeVertexNormals()
      this.add(coat,g)
    }
  }
  build(){
    const count=this.pos.length/3
    if(count>=65536)throw Error('Need 32-bit cabin indices: '+count)
    const ao=ambient(this.pos,this.norm,this.ids)
    const header=Buffer.from(new Uint32Array([count,this.ids.length]).buffer)
    const pos=Buffer.from(new Int16Array(this.pos).buffer),normal=Buffer.from(new Int8Array(this.norm).buffer)
    const paint=Buffer.from(this.finish),faces=Buffer.from(new Uint16Array(this.ids).buffer)
    const packed=Buffer.concat([header,pos,normal,paint,ao,faces])
    return deflateRawSync(packed,{level:8}).toString('base64')
  }
}

// Accumulate cosine-weighted visibility from an equal-area sphere. The
// depth samples are local to the cabin. A canopy on the far side should
// not darken the stamp on a switch, only its housing and its neighbours.
function ambient(pos,norm,tri){
  const size=640,views=36,count=pos.length/3
  const depth=new Float32Array(size*size)
  const u=new Float32Array(count),v=u.slice(),w=u.slice()
  const open=u.slice(),total=u.slice(),occlusion=Buffer.alloc(count)
  const step=(size-4)/3.3
  for(let j=0;j<views;j++){
    const h=1-(j+.5)*2/views,t=j*2.39996323,k=Math.sqrt(1-h*h)
    const normal=new T.Vector3(k*Math.cos(t),h,k*Math.sin(t))
    const right=normal.clone().cross(new T.Vector3(0,1,0)).normalize()
    const up=right.clone().cross(normal)
    depth.fill(-1000)
    for(let i=0;i<count;i++){
      const x=pos[3*i]/20000,y=pos[3*i+1]/20000+.12,z=pos[3*i+2]/20000+.48
      u[i]=size*.5+step*(x*right.x+y*right.y+z*right.z)
      v[i]=size*.5+step*(x*up.x+y*up.y+z*up.z)
      w[i]=x*normal.x+y*normal.y+z*normal.z
    }
    for(let i=0;i<tri.length;i+=3){
      const a=tri[i],b=tri[i+1],c=tri[i+2],x=u[a],y=v[a]
      const bx=u[b]-x,by=v[b]-y,cx=u[c]-x,cy=v[c]-y
      const det=bx*cy-by*cx
      if(Math.abs(det)<.01)continue
      const x0=Math.max(0,Math.ceil(Math.min(x,u[b],u[c]))),x1=Math.min(size-1,Math.max(x,u[b],u[c]))
      const y0=Math.max(0,Math.ceil(Math.min(y,v[b],v[c]))),y1=Math.min(size-1,Math.max(y,v[b],v[c]))
      for(let row=y0;row<=y1;row++)for(let col=x0;col<=x1;col++){
        const f=((col-x)*cy-(row-y)*cx)/det,g=((row-y)*bx-(col-x)*by)/det
        if(f<0||g<0||f+g>1)continue
        const d=w[a]+(w[b]-w[a])*f+(w[c]-w[a])*g
        const m=row*size+col
        if(d>depth[m])depth[m]=d
      }
    }
    for(let i=0;i<count;i++){
      const nx=norm[3*i]/127,ny=norm[3*i+1]/127,nz=norm[3*i+2]/127
      const weight=normal.x*nx+normal.y*ny+normal.z*nz
      if(weight<=0)continue
      const at=Math.round(v[i]+.6*(nx*up.x+ny*up.y+nz*up.z))*size+
        Math.round(u[i]+.6*(nx*right.x+ny*right.y+nz*right.z))
      const gap=depth[at]-w[i]
      open[i]+=weight*(gap>.004?Math.min(.94,.1+gap*3.9):1)
      total[i]+=weight
    }
  }
  for(let i=0;i<count;i++)occlusion[i]=byte(open[i]/(total[i]||1))
  return occlusion
}
