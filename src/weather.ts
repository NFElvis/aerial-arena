import * as T from 'three'
import {type Arena} from './catalog.ts'
import {noise} from './terrain.ts'

// Metres in match coordinates. The same wind transports the density field,
// its shadow on the landscape, and the wake left behind each wing.
export const sun=new T.Vector3(.55,.31,-.79).normalize()
export const climateBands={
  coast:   {base:980, depth:1280,cover:.52,humidity:.81,wind:[7,2],  top:0xfff5e3,shade:0x5d7393},
  canyon:  {base:1290,depth:910, cover:.31,humidity:.25,wind:[13,-3],top:0xffd1a2,shade:0x98716b},
  fjord:   {base:920, depth:1520,cover:.63,humidity:.9, wind:[-4,6], top:0x8cc9e7,shade:0x273f72},
  city:    {base:1120,depth:1050,cover:.43,humidity:.67,wind:[4,-5], top:0xc86a86,shade:0x333063},
  caldera: {base:1040,depth:1410,cover:.48,humidity:.61,wind:[9,5],  top:0xf89052,shade:0x583950},
  pillars: {base:1120,depth:1180,cover:.45,humidity:.85,wind:[3,-2],top:0xffefc3,shade:0x406d73}
} satisfies Record<Arena,unknown>
const span=24000,grid=256
export const saturate=(v:number)=>Math.min(1,Math.max(0,v))
const smooth=(x:number)=>{const f=saturate(x);return f*f*(3-2*f)}
function bank(x:number,z:number,rx:number,rz:number){
  return smooth(1-x*x/(rx*rx)-z*z/(rz*rz))
}
export function coverage(map:Arena){
  const pixels=new Uint8Array(grid*grid),preset=climateBands[map]
  for(let j=0;j<grid;j++)for(let i=0;i<grid;i++){
    const x=((i+.5)/grid-.5)*span,z=((j+.5)/grid-.5)*span
    const u=x/2450+56,v=z/2450+11
    const n=.57*noise(u,v)+.26*noise(u*2.36,v*2.36)+.12*noise(u*5,v*5)+.05*noise(u*13,v*13)
    let mass=saturate(.5+2.95*(n-.51)+(preset.cover-.5)*1.5)
    // Preserve a clear central corridor and space around the initial spawns.
    mass*=1-.94*bank(x,z,2230,5350)
    mass*=1-bank(x+870,z-3980,1650,1420)
    mass*=1-bank(x+300,z+3520,1660,1150)
    mass=Math.max(mass,bank(x+486,z-1890,1490,1020)*(1.07+.45*(n-.45)),
      bank(x-2760,z+1100,2530,1900),bank(x+2910,z+2230,2270,1860))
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
export class Weather {
  map:Arena='coast'
  private pixels=coverage('coast')
  field=new T.DataTexture(this.pixels,grid,grid,T.RedFormat)
  shape=new T.Data3DTexture(billows(),64,64,64)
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
      this.pixels.set(coverage(map))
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
    const u=((x-d.x)/span+.5)*grid-.5,v=((z-d.y)/span+.5)*grid-.5
    const i=Math.floor(u),j=Math.floor(v)
    if(i<0||j<0||i>=grid-1||j>=grid-1)return 0
    const a=u-i,b=v-j,k=j*grid+i,f=this.pixels
    return ((f[k]*(1-a)+f[k+1]*a)*(1-b)+(f[k+grid]*(1-a)+f[k+grid+1]*a)*b)/255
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
