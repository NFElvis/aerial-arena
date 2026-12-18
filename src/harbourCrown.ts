import * as T from 'three'
import {harbour,type Building} from './victoria/blocks.ts'
import {makeCrowns} from './victoria/crowns.ts'
import {roads} from './victoria/streetLife.ts'

// Frontage type is shared by the bay reflection and the close-up pass.
// The first six are Z4's office, mixed, old, housing, hillside and shed.
export function frontage(b:Building){
  if(b.profile)return b.kind-3
  if(b.kind>=20)return 5
  if(b.kind===1&&b.h-b.base>108)return 0
  return b.kind===4?6:b.kind
}

export function placeBuilding(b:Building,m:T.Matrix4){
  return m.set(b.c*b.w,0,-b.s*b.d,b.x, 0,b.h,0,b.h/2, b.s*b.w,0,b.c*b.d,b.z, 0,0,0,1)
}

export function makeLandmarks(){
  const {landmarks}=harbour()
  const towers=makeCrowns(.74,(east,south)=>landmarks.find(b=>b.x===south+140&&b.z===-east)!.base)
  // Individual emission colours stay within the photographic range.
  const lit=towers.children[0].children[2] as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  lit.material.color.setRGB(1.49,1.58,1.72)
  towers.rotation.y=Math.PI/2
  towers.position.x=140
  return towers
}

export const atlasSize=2048
export const atlasPitch=6.5
export const atlasSpan=atlasSize*atlasPitch

// RGBA = built-up district, carriageway, pavement light, skyline height.
// World anchored, generated once on entry. No separate meshes for 4402
// street segments and no extra terrain texture unit on the GPU.
export function harbourAtlas(){
  const {houses,landmarks,waterfrontSites}=harbour()
  const n=atlasSize,s=atlasPitch
  const data=new Uint8Array(n*n*4)
  const px=(x:number)=>Math.max(0,Math.min(n-1,Math.floor(x/s+n/2)))
  const world=(j:number)=>(j+.5-n/2)*s
  roads((ax,az,bx,bz,width)=>{
    const l=Math.hypot(bx-ax,bz-az)||1,dx=(bx-ax)/l,dz=(bz-az)/l
    const radius=width*.5,r=radius+12
    const right=px(Math.max(ax,bx)+r),end=px(Math.max(az,bz)+r)
    for(let y=px(Math.min(az,bz)-r);y<=end;y++)for(let x=px(Math.min(ax,bx)-r);x<=right;x++){
      const u=world(x)-ax,t=world(y)-az
      const along=u*dx+t*dz
      if(along< -2||along>l+2)continue
      const d=Math.abs(u*dz-t*dx),i=(x+n*y)*4
      const emit=1-Math.abs(d-radius-.74)*.129
      const lamp=.26+.74*Math.max(0,Math.cos((along+ax*.47)*.171))
      data[i+1]=Math.max(data[i+1],Math.min(255,(radius+3.3-d)*39))
      data[i+2]=Math.max(data[i+2],Math.min(255,emit*lamp*(122+radius*12)))
    }
  })
  for(const b of [...houses,...landmarks,...waterfrontSites]){
    const right=px(b.x+b.rx+43),end=px(b.z+b.rz+43)
    for(let y=px(b.z-b.rz-43);y<=end;y++)for(let x=px(b.x-b.rx-43);x<=right;x++){
      const u=world(x)-b.x,v=world(y)-b.z
      const edge=Math.max(Math.abs(u*b.c+v*b.s)-.5*b.w,Math.abs(v*b.c-u*b.s)-.5*b.d)
      const i=(x+n*y)*4
      const dx=Math.max(0,Math.abs(u*b.c+v*b.s)-.5*b.w),dz=Math.max(0,Math.abs(v*b.c-u*b.s)-.5*b.d)
      const dist=Math.sqrt(dx*dx+dz*dz)
      data[i]=Math.max(data[i],Math.min(255,(41-dist)*7.4))
      if(edge<2){
        const h=b.profile?b.profile[Math.floor(v+b.rz)*b.w+Math.floor(u+b.rx)]/10||0:b.h
        data[i+3]=Math.max(data[i+3],Math.round(.5*h))
      }
    }
  }
  const map=new T.DataTexture(data,n,n)
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

// Coarse reflection proxies use measured spans from each landmark. In
// particular the tapered tips should not reflect as 200 m wide slabs.
export function reflections(){
  const {houses,landmarks,waterfrontSites}=harbour()
  const rows:Building[]=[]
  for(const b of houses)if(b.h-b.base>58||Math.abs(b.x)<1400)rows.push(b)
  for(const b of waterfrontSites)rows.push(b)
  for(const b of landmarks){
    const {profile:p,w,d}=b
    for(const level of [.17,.48,.77,.91,.98]){
      let x0=w,z0=d,x1=0,z1=0,h=0
      for(let j=0;j<d;j++)for(let i=0;i<w;i++){
        const top=p[j*w+i]*.1
        if(top<b.h*level)continue
        h=Math.max(h,top)
        x0=Math.min(x0,i);z0=Math.min(z0,j);x1=Math.max(x1,i+1);z1=Math.max(z1,j+1)
      }
      if(x1<=x0||z1<=z0)continue
      rows.push({...b,x:b.x+(x0+x1-w)/2,z:b.z+(z0+z1-d)/2,w:x1-x0,d:z1-z0,h:Math.min(h,b.h*Math.min(1,level+.115))})
    }
  }
  return rows
}
