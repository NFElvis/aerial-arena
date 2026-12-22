// The standalone lab and accelerated builds use these bounds in their JS
// sight queries. Visit the same samples in the same order, ruling out clear
// air before resorting to the frozen six-octave ground query.
import {landscapes,crossing,beacon} from '../../src/terrain.ts'
export * from '../../src/terrain.ts'

const pitch=32,width=640
const index=x=>Math.floor(x/pitch)+width/2
const grids=new Map()

// r is the minimum normalized radius in the whole cell. In terrain.hill
// noise is in [0,1], so f <= sum(.49^k, k=1..6) < .95, rim <= .98-r.
// Round all positive coefficients up. Never interpolate sampled heights.
function upper(type,r){
  if(type===4)return 1.2 // triangle mesh, same bound as the original
  if(r>1+1e-9)return 0 // allow for rounding at the footprint edge
  const rim=Math.max(0,.98-r)
  if(type===1){
    const t=Math.min(1,(rim+.055)*3.65)
    return .1*rim+t*t*(3-2*t)*1.02+.011
  }
  if(type===2)return rim*1.97
  if(type===3)return Math.max(0,1.11-r*1.18)*1.06+.021
  return rim*1.52
}

export function skyline(map){
  if(grids.has(map))return grids.get(map)
  const cells=new Uint16Array(width*width)
  function cover(x,z,rx,rz,h,type){
    const left=Math.max(0,index(x-rx)),right=Math.min(width-1,index(x+rx))
    const near=Math.max(0,index(z-rz)),far=Math.min(width-1,index(z+rz))
    for(let j=near;j<=far;j++){
      const dz=Math.max(0,Math.abs((j-width/2+.5)*pitch-z)-pitch/2)/rz
      for(let i=left;i<=right;i++){
        const dx=Math.max(0,Math.abs((i-width/2+.5)*pitch-x)-pitch/2)/rx
        const top=type===-1?h:h*upper(type,Math.sqrt(dx*dx+dz*dz))
        const k=j*width+i
        cells[k]=Math.max(cells[k],Math.ceil(top)+1)
      }
    }
  }
  for(const [x,z,w,d,h,,type] of landscapes[map])cover(x,z,w,d,h,type)
  if(map==='coast'){
    cover(0,crossing.z,1500,38,crossing.top+6,-1)
    cover(beacon.x,beacon.z,17,17,beacon.y+60,-1)
  }
  grids.set(map,cells)
  return cells
}
export function aboveSkyline(cells,x,y,z){
  const i=index(x),j=index(z)
  return i>=0&&j>=0&&i<width&&j<width&&y>cells[j*width+i]
}
