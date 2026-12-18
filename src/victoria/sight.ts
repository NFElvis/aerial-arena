import {profileTop,wheel,dome,type Building} from './blocks.ts'
import {finePitch,harbourHeight} from './ground.ts'
export type Point={x:number,y:number,z:number}

// First crossing of a regular grid from the supplied parameter onward.
// 25 m divides both pitches and the outer-coast distance exactly.
function boundary(a:number,d:number,t:number,pitch:number){
  if(!d)return Infinity
  const u=(a+d*t)/pitch
  return ((d>0?Math.floor(u)+1:Math.ceil(u)-1)*pitch-a)/d
}

function behindRidge(p:Point,x:number,y:number,z:number,l:number,h:number){
  // The terrain and the line are both affine on each triangle. Their
  // maximum difference occurs on an edge: x, z or x+z = k * pitch.
  const below=(t:number)=>p.y+y*t<harbourHeight(p.x+x*t,p.z+z*t)
  if(below(l)||below(h))return true
  const crossings=(a:number,d:number)=>{
    if(!d)return false
    const step=finePitch/Math.abs(d)
    for(let t=boundary(a,d,l,finePitch);t<h;t+=step)if(below(t))return true
    return false
  }
  return crossings(p.x,x)||crossings(p.z,z)||crossings(p.x+p.z,x+z)
}

export function behindRoof(p:Point,x:number,y:number,z:number,b:Building,l:number,h:number){
  // Clip to both rotated walls. Include the existing five-metre aircraft
  // clearance on every side, just like the movement and avoidance query.
  const dx=p.x-b.x,dz=p.z-b.z
  const u=dx*b.c+dz*b.s,du=x*b.c+z*b.s,w=b.w*.5+5
  if(!du){if(Math.abs(u)>=w)return false}
  else{
    const s=(-w-u)/du,t=(w-u)/du
    l=Math.max(l,Math.min(s,t));h=Math.min(h,Math.max(s,t))
    if(l>=h)return false
  }
  const v=dz*b.c-dx*b.s,dv=z*b.c-x*b.s,d=b.d*.5+5
  if(!dv){if(Math.abs(v)>=d)return false}
  else{
    const s=(-d-v)/dv,t=(d-v)/dv
    l=Math.max(l,Math.min(s,t));h=Math.min(h,Math.max(s,t))
    if(l>=h)return false
  }
  if(p.y+y*(y<0?h:l)>=b.h+5)return false
  if(!b.profile&&b!==dome&&b!==wheel)return true

  // The landmark mask is piecewise constant. Visit the midpoint of
  // every crossed metre cell and test the lower end of the sight line.
  const sx=1/Math.abs(x),sz=1/Math.abs(z)
  let s=boundary(p.x,x,l,1),t=boundary(p.z,z,l,1)
  while(l<h){
    const next=Math.min(s,t,h),mid=(l+next)*.5
    const top=profileTop(b,p.x+x*mid,p.z+z*mid,5)
    if(top>0&&p.y+y*(y<0?next:l)<top+5)return true
    if(next===s)s+=sx
    if(next===t)t+=sz
    l=Math.max(l,next)
  }
  return false
}

export function across(p:Point,q:Point,limits:Uint16Array,ground:Uint16Array,groups:(Building[]|undefined)[],width:number,pitch:number){
  // Choose one direction for bit-identical visibility for both teams,
  // including a tangent through a cell corner.
  if(q.y<p.y||q.y===p.y&&(q.x<p.x||q.x===p.x&&q.z<p.z))return across(q,p,limits,ground,groups,width,pitch)
  if(p.y>960)return true
  const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z
  const sx=pitch/Math.abs(x),sz=pitch/Math.abs(z)
  let s=boundary(p.x,x,0,pitch),t=boundary(p.z,z,0,pitch),l=0
  while(l<1){
    const h=Math.min(1,s,t),mid=(l+h)*.5
    const i=Math.floor((p.x+x*mid)/pitch)+width/2,j=Math.floor((p.z+z*mid)/pitch)+width/2
    const index=j*width+i,inside=i>=0&&j>=0&&i<width&&j<width
    const y0=p.y+y*l
    if(!inside||y0<=limits[index]){
      if((!inside||y0<=ground[index])&&behindRidge(p,x,y,z,l,h))return false
      const row=inside?groups[index]:undefined
      if(row)for(const b of row)if(y0<b.h+5&&behindRoof(p,x,y,z,b,l,h))return false
    }
    if(h===s)s+=sx
    if(h===t)t+=sz
    l=h
  }
  return true
}
