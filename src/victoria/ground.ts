import {inside,outside} from './data.ts'

// Z4 uses east/right and south/down. Rotate the approach without warping
// the cross section of the harbour. +Z is the blue end of a match.
export const toCity=(east:number,south:number)=>({x:south+140,z:-east})
export const nearLimit=9000
export const farLimit=18000
export const finePitch=25
export const coarsePitch=125
export const tileSize=3000
export const harbourRegions=()=>{
  const plots:number[][]=[]
  // Keep detailed districts in 3 km tiles. Outside the playable region
  // group nine distant patches into one, preserving every 125 m sample.
  for(const inner of [true,false]){
    const radius=inner?nearLimit:farLimit,span=inner?tileSize:nearLimit
    const r=span/2,pitch=inner?finePitch:coarsePitch
    for(let i=-radius;i<radius;i+=span)for(let j=-radius;j<radius;j+=span){
      const x=i+r,z=j+r
      if(!inner&&Math.max(Math.abs(x),Math.abs(z))<nearLimit)continue
      plots.push([x,z,r,r,950,0,5,span/pitch])
    }
  }
  return plots
}

// Row deltas with repeated-value runs. No asynchronous data or rendering
// dependency in the flight engine, referee, pilot previews or map builder.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
export function decode(data:string,w:number,h:number){
  const a=new Int16Array(w*h)
  let cursor=0
  const read=()=>{
    let out=0,shift=0
    while(cursor<data.length){
      const c=alphabet.indexOf(data[cursor++])
      if(c<0||shift>25)break
      out|=(c&31)<<shift
      if(c<32)return out
      shift+=5
    }
    throw Error('维港地形编码错误')
  }
  let value=0,i=0
  while(cursor<data.length){
    const d=read()
    if(d===0){
      const length=read()
      if(!length||length+i>a.length)throw Error('维港地形长度错误')
      const end=i+length
      if(i%w)a.fill(value,i,Math.min(end,i+w-i%w))
      if(end>=i-i%w+w)value=0
      i=end
    }else{
      if(i%w===0)value=0
      value+=(d>>>1)^-(d&1)
      a[i++]=value
    }
  }
  if(i!==a.length)throw Error('维港采样不完整')
  return a
}

const fineWidth=2*nearLimit/finePitch+1,coarseWidth=2*farLimit/coarsePitch+1
let close:Int16Array,far:Int16Array
function grid(fine:boolean){
  return fine?(close??=decode(inside,fineWidth,fineWidth)):(far??=decode(outside,coarseWidth,coarseWidth))
}
// Match the two triangles of each rendered cell, including the diagonal.
// The wet side has negative elevation; the flight surface is at sea level.
export function harbourHeight(x:number,z:number):number{
  const range=Math.max(Math.abs(x),Math.abs(z))
  if(!(range<farLimit))return -25
  const fine=range<nearLimit,w=fine?fineWidth:coarseWidth,pitch=fine?finePitch:coarsePitch
  const a=grid(fine),u=x/pitch+(w-1)*.5,v=z/pitch+(w-1)*.5
  const i=Math.min(w-2,Math.floor(u)),j=Math.min(w-2,Math.floor(v)),s=u-i,t=v-j,k=j*w+i
  // The last fine row adjoins a coarser mesh. Take its edge values
  // directly from that mesh to avoid an extra decimetre rounding step.
  if(fine&&range>nearLimit-finePitch){
    const at=(u:number,v:number)=>u===0||v===0||u===w-1||v===w-1
      ?harbourHeight(u*pitch-nearLimit,v*pitch-nearLimit):a[v*w+u]*.1
    const b=at(i+1,j),c=at(i,j+1)
    return s+t<=1?at(i,j)*(1-s-t)+b*s+c*t:at(i+1,j+1)*(s+t-1)+b*(1-t)+c*(1-s)
  }
  const b=a[k+1],c=a[k+w]
  return (s+t<=1?a[k]*(1-s-t)+b*s+c*t:a[k+w+1]*(s+t-1)+b*(1-t)+c*(1-s))*.1
}

export function terrainBounds(cover:(x:number,z:number,rx:number,rz:number,top:number)=>void,extent:number){
  // An affine triangle reaches its maximum at a vertex. Include the full
  // cell on all sides of each vertex so bin edges cannot hide a peak.
  for(const fine of [false,true]){
    const pitch=fine?finePitch:coarsePitch
    const width=fine?fineWidth:coarseWidth,r=fine?nearLimit:farLimit
    const g=grid(fine)
    for(let j=0;j<width;j++){
      const z=j*pitch-r
      if(Math.abs(z)>extent+pitch)continue
      for(let i=0;i<width;i++){
        const top=g[j*width+i]
        if(top>0&&Math.abs(i*pitch-r)<=extent+pitch)cover(i*pitch-r,z,pitch,pitch,top*.1)
      }
    }
  }
}
