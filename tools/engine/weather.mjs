import {climateBands,cloudClarity as original} from '../../src/weather.ts'
import {arenaIds} from '../../src/catalog.ts'
import sky from 'arena:sky'
import {kernel} from './runtime.mjs'

let ready=false
function upload(){
  for(let i=0;i<sky.length;i+=512){
    const p=kernel.pad
    p[0]=7;p[1]=i
    p.set(sky.subarray(i,i+512),2)
    kernel.run(p)
    if(!i)kernel.refresh?.()
  }
  ready=true
}

export function cloudClarity(map,a,b,t,range){
  if(!kernel)return original(map,a,b,t,range)
  const band=climateBands[map]
  if(Math.max(a.y,b.y)<=band.base||Math.min(a.y,b.y)>=band.base+band.depth)return 1
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  const length=Math.hypot(dx,dy,dz)
  if(length<=800||length>range)return 1
  if(!ready)upload()
  const p=kernel.pad
  p[0]=8;p[1]=arenaIds.indexOf(map)
  p[2]=band.base;p[3]=band.depth;p[4]=t*band.wind[0];p[5]=t*band.wind[1]
  p[6]=a.x;p[7]=a.y;p[8]=a.z
  p[9]=dx;p[10]=dy;p[11]=dz
  p[12]=length;p[13]=range;p[14]=Math.ceil(length/65)
  kernel.run(p)
  return p[15]
}
