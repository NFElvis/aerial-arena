import sharp from 'sharp'
import {ground} from '../src/terrain.ts'
import {EDGE} from '../src/core.ts'
import {roof} from '../src/regions.ts'

// Overviews for the map selector. Sample the same six elevation fields as
// the simulation once, at build time. Only a small transparent print ships.
export async function overviewPrint(map){
  const n=320,step=2*EDGE/n
  const heights=new Float32Array(n*n)
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const dx=(x-n/2)*step,dz=(z-n/2)*step
    heights[z*n+x]=Math.max(ground(dx,dz,map),map==='city'?roof(dx,dz):0)
  }
  const data=Buffer.alloc(n*n*4)
  for(let z=1;z<n-1;z++)for(let x=1;x<n-1;x++){
    const i=z*n+x,h=heights[i]
    if(h<=1)continue
    const a=heights[i-1],b=heights[i-n],elevation=Math.min(1,h/1100)
    const edge=Math.min(a,b,heights[i+1],heights[i+n])<=1
    const contour=Math.floor(h/155)!==Math.floor(Math.min(a,b)/155)
    const shade=Math.max(-.25,Math.min(.3,(h*2-a-b)/190))
    const alpha=edge?232:contour?159:Math.min(155,Math.max(35,62+68*elevation+105*shade))
    data[i*4]=edge?227:164;data[i*4+1]=edge?233:182
    data[i*4+2]=edge?249:211;data[i*4+3]=alpha
  }
  const texture=await sharp(data,{raw:{width:n,height:n,channels:4}}).webp({quality:85,alphaQuality:80}).toBuffer()
  return 'data:image/webp;base64,'+texture.toString('base64')
}
