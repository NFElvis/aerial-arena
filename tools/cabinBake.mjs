// The seat is a fixed eye point, also while looking around. Project a
// detailed light map from that eye without unwrapping thousands of parts.
// Sample actual cabin geometry, including invisible retaining lips and knobs.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {bakeView} from '../src/cabinDimensions.ts'
import {cockpitAssembly} from './cabinMesh.mjs'
import {stickAssembly} from './cabinStick.mjs'
import {pedalAssembly} from './cabinPedals.mjs'
import {trimAssembly} from './cabinTrim.mjs'
import {jetIds} from '../src/fleet.ts'

const {width:W,height:H,scale:K}=bakeView
const clamp=a=>Math.max(0,Math.min(1,a))
const floats=n=>new Float32Array(n)

function visibleSurface(pos,norm,index){
  const u=floats(pos.length/3),v=u.slice(),q=u.slice()
  for(let i=0;i<u.length;i++){
    if(pos[3*i+2]>=-.24)continue
    q[i]=-1/pos[3*i+2]
    u[i]=W*.5+pos[3*i]*K*q[i]-.5;v[i]=H*.5-pos[3*i+1]*K*q[i]-.5
  }
  const z=floats(W*H),nx=z.slice(),ny=z.slice(),nz=z.slice()
  for(let k=0;k<index.length;k+=3){
    const a=index[k],b=index[k+1],c=index[k+2]
    if(!q[a]||!q[b]||!q[c])continue
    const x=u[a],y=v[a],bx=u[b]-x,by=v[b]-y,cx=u[c]-x,cy=v[c]-y
    const det=bx*cy-by*cx
    if(det>=-.0001)continue
    const x0=Math.max(0,Math.ceil(Math.min(x,u[b],u[c]))),x1=Math.min(W-1,Math.max(x,u[b],u[c]))
    const y0=Math.max(0,Math.ceil(Math.min(y,v[b],v[c]))),y1=Math.min(H-1,Math.max(y,v[b],v[c]))
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const s=((i-x)*cy-(j-y)*cx)/det,t=((j-y)*bx-(i-x)*by)/det
      if(s<0||t<0||s+t>1)continue
      const h=(1-s-t)*q[a],f=s*q[b],g=t*q[c],inv=h+f+g,r=j*W+i
      if(inv<=z[r])continue
      z[r]=inv
      const vx=norm[3*a]*h+norm[3*b]*f+norm[3*c]*g
      const vy=norm[3*a+1]*h+norm[3*b+1]*f+norm[3*c+1]*g
      const vz=norm[3*a+2]*h+norm[3*b+2]*f+norm[3*c+2]*g
      const d=1/(Math.sqrt(vx*vx+vy*vy+vz*vz)||1)
      nx[r]=vx*d;ny[r]=vy*d;nz[r]=vz*d
    }
  }
  let size=0
  for(const d of z)if(d)size++
  const coord=new Uint32Array(size),sample=floats(size*6),bevel=floats(size)
  let n=0
  // Detect convex lips. Only the raised side of each boundary catches the
  // edge wear. A whole panel never gets the same amount of silvering.
  const offsets=[-1,1,-W,W,-2,2,-2*W,2*W]
  for(let r=0;r<z.length;r++){
    if(!z[r])continue
    const d=1/z[r],m=n*6
    coord[n]=r
    sample[m]=(r%W+.5-W*.5)*d/K;sample[m+1]=(H*.5-Math.floor(r/W)-.5)*d/K;sample[m+2]=-d
    sample[m+3]=nx[r];sample[m+4]=ny[r];sample[m+5]=nz[r]
    let rank=0
    for(let a=0;a<8;a++){
      const i=r+offsets[a]
      const dn=1-(nx[i]*nx[r]+ny[i]*ny[r]+nz[i]*nz[r])
      const loss=z[i]?1/z[i]-d:.1
      const bevel=clamp(dn*1.43)*clamp(.49+loss*375)
      rank=Math.max(rank,(a>=4?.37:1)*Math.max(bevel,clamp((loss-.0022)*270)))
    }
    bevel[n++]=rank
  }
  return {sample,coord,bevel}
}

function shadowDepth(pos,index,dir,step,size,u,v,w,buffer){
  const [x,y,z,rx,rz,tx,ty,tz]=dir
  const c=size*.5
  buffer.fill(-4)
  for(let i=0;i<u.length;i++){
    const a=pos[i*3],b=pos[i*3+1]+.13,d=pos[i*3+2]+.58
    u[i]=c+step*(a*rx+d*rz)
    v[i]=c+step*(a*tx+b*ty+d*tz)
    w[i]=a*x+b*y+d*z
  }
  for(let k=0;k<index.length;k+=3){
    const a=index[k],b=index[k+1],d=index[k+2]
    const x=u[a],y=v[a],bx=u[b]-x,by=v[b]-y,cx=u[d]-x,cy=v[d]-y
    const det=bx*cy-by*cx
    if(Math.abs(det)<.0001)continue
    const x0=Math.max(0,Math.ceil(Math.min(x,u[b],u[d]))),x1=Math.min(size-1,Math.max(x,u[b],u[d]))
    const y0=Math.max(0,Math.ceil(Math.min(y,v[b],v[d]))),y1=Math.min(size-1,Math.max(y,v[b],v[d]))
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const s=((i-x)*cy-(j-y)*cx)/det,t=((j-y)*bx-(i-x)*by)/det
      if(s<0||t<0||s+t>1)continue
      const h=w[a]+s*(w[b]-w[a])+t*(w[d]-w[a]),p=j*size+i
      if(h>buffer[p])buffer[p]=h
    }
  }
}

export async function seatBake(mesh){
  const pos=Float32Array.from(mesh.pos,n=>n*.00005)
  const index=new Uint16Array(mesh.ids)
  const {sample,coord,bevel}=visibleSurface(pos,mesh.norm,index)
  const count=coord.length,ao=floats(count),total=floats(count),sky=floats(count),sum=floats(count)
  const u=floats(pos.length/3),v=u.slice(),w=u.slice()
  const size=1120,step=483,depth=floats(size*size),views=56
  for(let j=0;j<views;j++){
    const y=1-(j+.5)*2/views,t=j*2.39996323,r=Math.sqrt(1-y*y),sn=Math.sin(t),cs=Math.cos(t)
    const x=r*cs,z=r*sn,rx=-sn,rz=cs,tx=-y*cs,ty=r,tz=-y*sn
    shadowDepth(pos,index,[x,y,z,rx,rz,tx,ty,tz],step,size,u,v,w,depth)
    for(let i=0;i<count;i++){
      const p=i*6,nx=sample[p+3],ny=sample[p+4],nz=sample[p+5],weight=nx*x+ny*y+nz*z
      if(weight<=0)continue
      const a=sample[p]+.00125*nx,b=sample[p+1]+.13+.00125*ny,c=sample[p+2]+.58+.00125*nz
      const l=Math.round(size*.5+step*(a*rx+c*rz)),k=Math.round(size*.5+step*(a*tx+b*ty+c*tz))
      const gap=depth[k*size+l]-(a*x+b*y+c*z)
      const shadow=gap>.00065/weight
      total[i]+=weight
      ao[i]+=weight*(shadow?clamp(.035+gap*4.85):1)
      const top=weight*(.075+Math.max(0,y))
      sum[i]+=top
      sky[i]+=top*(shadow?clamp(gap*.39):1)
    }
  }
  const image=Buffer.alloc(W*H*3)
  for(let i=0;i<count;i++){
    const r=coord[i]*3
    image[r]=Math.round(255*ao[i]/(total[i]||1))
    image[r+1]=Math.round(255*sky[i]/(sum[i]||1))
    image[r+2]=Math.round(255*bevel[i])
  }
  return sharp(image,{raw:{width:W,height:H,channels:3}}).webp({quality:94,effort:4,smartSubsample:true}).toBuffer()
}

// Cache only an identical bake. Geometry, materials, eye projection or a
// change in this baker invalidate it. Deleting .cache is always safe.
export async function packedCabin(){
  const assembly=cockpitAssembly()
  const encoded=assembly.build()
  const hash=createHash('sha256').update(encoded).update(JSON.stringify(bakeView))
    .update(await readFile(new URL(import.meta.url))).digest('hex')
  const file='.cache/cabin-'+hash+'.webp'
  let bake
  try{bake=await readFile(file)}catch(error){
    if(error.code!=='ENOENT')throw error
    bake=await seatBake(assembly)
    await mkdir('.cache',{recursive:true});await writeFile(file,bake)
  }
  const kits=Object.fromEntries(jetIds.map(id=>[id,trimAssembly(id).build()]))
  return {CABIN_MESH:JSON.stringify(encoded),CABIN_STICK:JSON.stringify(stickAssembly().build()),CABIN_KITS:JSON.stringify(kits),
    CABIN_PEDALS:JSON.stringify(pedalAssembly()),
    CABIN_BAKE:JSON.stringify('data:image/webp;base64,'+bake.toString('base64'))}
}
