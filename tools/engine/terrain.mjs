// Public static map data is provided by the same JS that draws the courses.
// Do not regenerate these numbers with a different platform's math library.
import {ground as original,landscapes} from '../../src/terrain.ts'
import {kernel} from './runtime.mjs'

export * from '../invite/trial-terrain.mjs'
const loaded=new Uint8Array(5)
export function course(map){
  if(!kernel)return -1
  const id=map==='coast'?0:map==='canyon'?1:map==='fjord'?2:map==='caldera'?3:map==='pillars'?4:-1
  if(id<0||loaded[id])return id
  const shapes=landscapes[map],p=kernel.pad
  p[0]=3;p[1]=id;p[2]=shapes.length
  for(let i=0;i<shapes.length;i++)for(let j=0;j<7;j++)p[3+7*i+j]=shapes[i][j]??0
  kernel.run(p)
  // Creating a new course can grow Wasm memory. No allocations occur on
  // the hot path, so the view remains stable until the next map is loaded.
  kernel.refresh?.()
  if(kernel.pad[0]!==3)throw Error('地形数据与飞行内核不匹配')
  loaded[id]=1
  return id
}

// The collision check, the recorder and the following step can all request
// the exact same point. Require both coordinates and map to match, even
// when the direct-mapped cache slot collides. No coordinate quantization.
const size=256
const xs=new Float64Array(size),zs=new Float64Array(size),heights=new Float64Array(size),maps=Array(size)
export function ground(x,z,map='coast'){
  const k=((x*61|0)^(z*113|0))&(size-1)
  if(x===xs[k]&&z===zs[k]&&maps[k]===map)return heights[k]
  const id=course(map)
  let h
  if(id<0||Math.abs(x)>10240||Math.abs(z)>10240)h=original(x,z,map)
  else{
    const p=kernel.pad
    p[0]=4;p[1]=id;p[2]=x;p[3]=z
    kernel.run(p)
    h=p[4]
  }
  xs[k]=x;zs[k]=z;maps[k]=map;heights[k]=h
  return h
}

export function recovery(a,effort,horizontal,wait,samples){
  const id=course(a.map)
  if(id<0)return null
  const p=kernel.pad
  p[0]=9;p[1]=id
  p[2]=a.x;p[3]=a.y;p[4]=a.z;p[5]=a.vx;p[6]=a.vz
  p[7]=horizontal;p[8]=wait;p[9]=a.pitch;p[10]=a.lift
  p[11]=effort;p[12]=samples.length
  for(let i=0;i<samples.length;i++)p[13+i]=samples[i]
  kernel.run(p)
  return p[24]
}
