import * as T from 'three'
import {type Arena} from './catalog.ts'
import {noise} from './terrain.ts'
import {fjordAxis} from './regions.ts'

// Metres in match coordinates. The same wind transports the density field,
// its shadow on the landscape, and the wake left behind each wing.
export const sun=new T.Vector3(.55,.31,-.79).normalize()
export const climateBands={
  coast:   {base:980, depth:1280,cover:.44,humidity:.81,wind:[7,2],  top:0xfff5e3,shade:0x5d7393,shape:[2450,2450,0,56,11]},
  canyon:  {base:1980,depth:520, cover:.19,humidity:.25,wind:[18,-3],top:0xffd1a2,shade:0x98716b,shape:[4700,980,.21,17,28]},
  fjord:   {base:1480,depth:920, cover:.51,humidity:.9, wind:[-4,8], top:0x8cc9e7,shade:0x273f72,shape:[1950,3950,-.48,23,45]},
  city:    {base:1520,depth:740, cover:.39,humidity:.67,wind:[4,-5], top:0xc86a86,shade:0x333063,shape:[3650,1420,-.7,39,63]},
  caldera: {base:1420,depth:1860,cover:.46,humidity:.61,wind:[9,5],  top:0xf89052,shade:0x583950,shape:[2060,1850,.35,70,24]},
  pillars: {base:800, depth:670, cover:.36,humidity:.85,wind:[3,-2],top:0xffefc3,shade:0x406d73,shape:[1120,2350,.85,11,61]}
} satisfies Record<Arena,unknown>
const span=24000,grid=256
// The fly-through is staged over a different part of each landscape.
export const flyThroughX={coast:-2850,canyon:950,fjord:-3850,city:670,caldera:-1340,pillars:-1150}
const entryWidth={coast:1250,canyon:2200,fjord:1000,city:1490,caldera:1250,pillars:1020}
export const saturate=(v:number)=>Math.min(1,Math.max(0,v))
const smooth=(x:number)=>{const f=saturate(x);return f*f*(3-2*f)}
function bank(x:number,z:number,rx:number,rz:number){
  return smooth(1-x*x/(rx*rx)-z*z/(rz*rz))
}
export function coverage(map:Arena){
  const pixels=new Uint8Array(grid*grid),preset=climateBands[map]
  // Scale, rotate and offset the map's cloud pattern independently.
  const [sx,sz,angle,ox,oz]=preset.shape,c=Math.cos(angle),s=Math.sin(angle)
  for(let j=0;j<grid;j++)for(let i=0;i<grid;i++){
    const x=((i+.5)/grid-.5)*span,z=((j+.5)/grid-.5)*span
    const u=(c*x+s*z)/sx+ox,v=(c*z-s*x)/sz+oz
    const n=.57*noise(u,v)+.26*noise(u*2.36,v*2.36)+.12*noise(u*5,v*5)+.05*noise(u*13,v*13)
    let mass=saturate(.5+2.95*(n-.51)+(preset.cover-.5)*1.5)
    // Preserve a clear central corridor and space around the initial spawns.
    mass*=1-.94*bank(x,z,2230,5350)
    mass*=1-bank(x+870,z-3980,1650,1420)
    mass*=1-bank(x+300,z+3520,1660,1150)
    // The fly-through route has one reliable entry in every theatre.
    // Keep the rest of the weather tied to the local landscape.
    const lane=flyThroughX[map]
    const entry=bank(x-lane,z-1890,entryWidth[map],1020)
    if(map==='coast')mass=Math.max(mass,bank(x-2760,z+1100,2110,1570),bank(x+2910,z+2230,1830,1460))
    if(map==='fjord'){
      // Keep cloud caps over the shoulders, with room to follow the
      // winding inlet even after the wind carries the deck inland.
      const axis=fjordAxis(z)+310
      const shoulder=2090+160*Math.cos(z*.0011)
      mass=Math.max(mass,.9*bank(x+z*.25-3730,z+1350,1290,2560))
      mass*=smooth((Math.abs(x-axis)-shoulder)/1460)
    }
    if(map==='caldera'){
      const rim=(Math.hypot(x,z)-3940)/850
      mass=Math.max(mass,smooth(1-rim*rim)*smooth((n-.42)*5)*
        (1-bank(x+870,z-3980,1650,1420))*(1-bank(x+300,z+3520,1660,1150)))
    }
    if(map==='pillars')mass=Math.max(mass,.85*bank(x-z*.5+1950,z+1600,950,2800))
    if(map!=='coast')mass*=1-bank(x-lane+404,z-4000,1430,1030)
    mass=Math.max(mass,entry*Math.max(.98,1.07+.45*(n-.45)))
    pixels[j*grid+i]=Math.round(255*saturate(mass)*smooth((span*.5-Math.max(Math.abs(x),Math.abs(z)))/1400))
  }
  return pixels
}

// Periodic 3D noise. Smooth lattice waves shape the main lobes. Blended
// distances to jittered cell centres carve out smaller rounded pockets.
export function billows(size=64){
  let seed=45
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const values=Float32Array.from({length:32**3},rng)
  const lattice=(x:number,y:number,z:number,n:number)=>values[(x&(n-1))+32*((y&(n-1))+32*(z&(n-1)))]
  function field(x:number,y:number,z:number,n:number){
    x*=n;y*=n;z*=n
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
    const u=smooth(x-i),v=smooth(y-j),w=smooth(z-k)
    const row=(j:number,k:number)=>lattice(i,j,k,n)*(1-u)+lattice(i+1,j,k,n)*u
    return ((1-v)*row(j,k)+v*row(j+1,k))*(1-w)+((1-v)*row(j,k+1)+v*row(j+1,k+1))*w
  }
  const cells=Float32Array.from({length:8**3*3},()=>.12+.76*rng())
  function cellular(x:number,y:number,z:number){
    let min=1.2
    const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z)
    for(let k=c-1;k<=c+1;k++)for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++){
      const u=3*((i&7)+8*((j&7)+8*(k&7)))
      const dx=i-x+cells[u],dy=j-y+cells[u+1],dz=k-z+cells[u+2]
      min=Math.min(min,dx*dx+dy*dy+dz*dz)
    }
    return 1-Math.sqrt(min)
  }
  const data=new Uint8Array(size**3)
  for(let i=0;i<data.length;i++){
    const x=(i%size)/size,y=(Math.floor(i/size)%size)/size,z=Math.floor(i/(size*size))/size
    const wave=.56*field(x,y,z,4)+.28*field(x,y,z,8)+.16*field(x,y,z,16)
    data[i]=Math.round(255*saturate(.64*wave+.36*cellular(x*8,y*8,z*8)))
  }
  return data
}
// Use one read-only version of the same weather data for the renderer,
// replay and off-screen simulations. No renderer, GPU readback or clock.
const regions=new Map<Arena,Uint8Array>()
function fieldFor(map:Arena){
  let pixels=regions.get(map)
  if(!pixels){pixels=coverage(map);regions.set(map,pixels)}
  return pixels
}
let body:Uint8Array<ArrayBuffer>|undefined
const sharedBody=()=>body??=billows()
function sampleMap(f:Uint8Array,x:number,z:number){
  const u=(x/span+.5)*grid-.5,v=(z/span+.5)*grid-.5
  const i=Math.floor(u),j=Math.floor(v)
  if(i<0||j<0||i>=grid-1||j>=grid-1)return 0
  const a=u-i,b=v-j,k=j*grid+i
  return ((f[k]*(1-a)+f[k+1]*a)*(1-b)+(f[k+grid]*(1-a)+f[k+grid+1]*a)*b)/255
}

// Mirror the repeating 64³ texture used by the main lobes in atmosphere.ts.
// Skip the cosmetic wisps and quality-dependent noise around the edges.
function lobe(x:number,y:number,z:number){
  const f=sharedBody()
  x=x*64-.5;y=y*64-.5;z=z*64-.5
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
  const a=x-i,b=y-j,c=z-k
  function row(j:number,k:number){
    const n=((k&63)*64+(j&63))*64
    return f[n+(i&63)]*(1-a)+f[n+((i+1)&63)]*a
  }
  return ((row(j,k)*(1-b)+row(j+1,k)*b)*(1-c)+(row(j,k+1)*(1-b)+row(j+1,k+1)*b)*c)/255
}
export function cloudDensity(map:Arena,x:number,y:number,z:number,t:number){
  const p=climateBands[map],h=(y-p.base)/p.depth
  if(h<.015||h>.994)return 0
  x-=t*p.wind[0];z-=t*p.wind[1]
  const m=sampleMap(fieldFor(map),x,z)
  if(m<.075)return 0
  x*=.00049;y=(y-p.base)*.00056;z*=.00049
  const structure=1.25*(lobe(x,y,z)-.47)+.55*(lobe(x*2.46+.42,y*2.46+.42,z*2.46+.42)-.47)
    +.25*(lobe(x*5.61+.18,y*5.61+.18,z*5.61+.18)-.48)
  const top=.21+.6*m+.74*structure
  const profile=smooth((h+.16*structure-.015)/.15)*smooth((top+.12-h)/.29)
  const density=profile*smooth((1.2*structure+.51*m+.23*profile-.26)/.56)*smooth((m-.07)/.41)
  return density*smooth((density-.035)/.725)
}

type Spot={x:number,y:number,z:number}
// A shared game visibility budget. The 3D scene still draws through its
// own atmospheric pass. This value is for player labels and observation.
export function cloudClarity(map:Arena,a:Spot,b:Spot,t:number,range:number){
  const p=climateBands[map]
  if(Math.max(a.y,b.y)<=p.base||Math.min(a.y,b.y)>=p.base+p.depth)return 1
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  const length=Math.hypot(dx,dy,dz)
  if(length<=800||length>range)return 1
  const count=Math.ceil(length/65),stride=length/count
  let depth=0
  for(let j=0;j<count;j++){
    const u=(j+.5)/count
    depth+=stride*cloudDensity(map,a.x+u*dx,a.y+u*dy,a.z+u*dz,t)
  }
  if(depth<=1)return 1
  const mist=1-Math.exp(-(depth-1)/420)
  const reach=range-(range-1100)*mist
  const fade=Math.min(reach-800,.38*reach*mist)
  return smooth((reach-length)/fade)*(1-.46*mist*smooth((length-800)/1100))
}

export class Weather {
  map:Arena='coast'
  private pixels=fieldFor('coast').slice()
  field=new T.DataTexture(this.pixels,grid,grid,T.RedFormat)
  shape=new T.Data3DTexture(sharedBody(),64,64,64)
  uniforms={
    weatherMap:{value:this.field},layer:{value:new T.Vector4()},drift:{value:new T.Vector2()},
    cloudTop:{value:new T.Color()},cloudShade:{value:new T.Color()}
  }
  constructor(){
    this.shape.wrapS=this.shape.wrapT=this.shape.wrapR=T.RepeatWrapping
    this.shape.format=T.RedFormat
    for(const tex of [this.field,this.shape]){
      tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true
    }
    this.update(this.map,0)
  }
  update(map:Arena,t:number){
    if(this.map!==map){
      this.map=map
      this.pixels.set(fieldFor(map))
      this.field.needsUpdate=true
    }
    const p=climateBands[map],u=this.uniforms
    u.layer.value.set(p.base,p.depth,1/span,p.humidity)
    u.drift.value.set(t*p.wind[0],t*p.wind[1])
    u.cloudTop.value.setHex(p.top);u.cloudShade.value.setHex(p.shade)
  }
  // Match hardware bilinear filtering at texel centres.
  cover(x:number,z:number){
    const d=this.uniforms.drift.value
    return sampleMap(this.pixels,x-d.x,z-d.y)
  }
  sample({x,y,z}:{x:number,y:number,z:number}){
    const p=climateBands[this.map],h=(y-p.base)/p.depth,m=this.cover(x,z)
    const inside=smooth((h+.03)/.15)*smooth((.83*m+.14-h)/.25)*smooth((m-.18)/.64)
    const r=Math.max(0,(p.base+.38*p.depth-y)/sun.y)
    const shade=this.cover(x+sun.x*r,z+sun.z*r)*smooth((.87-h)*2.4)
    return {inside,shade:Math.max(inside,shade),humidity:p.humidity+(1-p.humidity)*inside}
  }
}
export const cloudField=`
uniform sampler2D weatherMap;
uniform vec4 layer;
uniform vec2 drift;
uniform vec3 cloudTop,cloudShade;
float coverAt(vec2 xz){return textureLod(weatherMap,(xz-drift)*layer.z+.5,0.).r;}
float sunMask(vec3 p,vec3 beam){
 float r=max(0.,(layer.x+layer.y*.38-p.y)/beam.y);
 return coverAt(p.xz+beam.xz*r)*(1.-smoothstep(.45,.87,(p.y-layer.x)/layer.y));
}
`
