import {peaks} from './pillars.ts'
import type {Arena} from './catalog.ts'

// The snow ridges and their overlying cloud banks follow the same inlet.
export const fjordAxis=(z:number)=>530*Math.sin(z*.00052+.5)

// [centre X, centre Z, half width, half length, relief, seed, profile].
// The re-entrant channel in each course is free of scenery at both starts.
export function regions(coast:number[][]):Record<Arena,number[][]>{
  const canyon:number[][]=[],fjord:number[][]=[],caldera:number[][]=[],city:number[][]=[]
  for(const side of [-1,1]){
    for(let j=0;j<9;j++){
      const z=(j-4)*1670,shift=340*Math.sin(z*.00082+.3)
      canyon.push([side*(1820+150*Math.sin(j*3.5+side))+shift,z,1510,1650,
        550+165*Math.cos(j*3+side),19+j*6+side,1])
      canyon.push([side*4700,z+200,2600,1930,850+290*Math.sin(j*2+side),130+j+side,1])
      canyon.push([side*9400,z,3600,3200,1430,240+j+side,1])
    }
    for(let j=0;j<7;j++){
      const z=(j-3)*2320
      fjord.push([side*(2440+430*Math.cos(4*j+side))+fjordAxis(z),
        z,1830,2400,1530+420*Math.cos(j*3.8+side),44+j*4+side,2])
      fjord.push([side*6050,z,3400,4100,2120+380*Math.sin(j*2),160+j+side,2])
      fjord.push([side*10800,z,3710,4800,2720,100+j+side,2])
    }
    for(let j=0;j<5;j++){
      city.push([side*6200,4100*(j-2),3130,4120,920+340*Math.sin(j*3+side),34+j*5+side])
      city.push([side*10400,5200*(j-2),3850,5100,1750,180+j*3+side])
    }
    for(let j=0;j<8;j++){
      const theta=j*2.4+side*.52
      caldera.push([Math.cos(theta)*8120,Math.sin(theta)*8120,2160,1780,1060+340*Math.cos(j*6+side),314+j*3+side])
    }
    for(const out of [fjord,canyon,city])
      out.push([560*side,side*10800,6200,3900,out===city?1100:2100,66+side,out===canyon?1:2])
  }
  // Narrow, isolated stacks cast long shadows on the canyon floor.
  for(const [x,z,r,h] of [[335,620,175,390],[-590,-1020,214,495],[580,-1870,150,305],
    [-224,2240,130,351],[1120,2180,140,290],[580,4970,156,420],[-360,-4600,175,445]])
    canyon.unshift([x,z,r,r*1.24,h,x*.088,1])
  fjord.unshift([647,1580,535,850,480,95,2],[-760,-920,440,680,570,322,2])
  caldera.unshift([1710,-1060,2040,2310,1360,27,3],[-2270,1640,1890,1820,1070,78,3],
    [3100,3710,2020,1500,1140,92,3],[-2730,-3600,1490,1820,930,34,3])
  for(let i=0;i<23;i++){
    const t=i*2*Math.PI/23
    if(i===6||i===17||i===12||i===22)continue
    const r=4460+390*Math.cos(i*5.12)
    caldera.push([Math.cos(t)*r,Math.sin(t)*r,1250,1040,475+310*Math.sin(i*2.62),65+i*3])
  }
  return {coast,canyon,fjord,city,caldera,pillars:peaks()}
}

export type Building={x:number,z:number,w:number,d:number,h:number,kind:number}
export const districts=[
  {x:-2080,z:220,w:3020,d:5270},
  {x:1940,z:-85,w:3020,d:4410},
  {x:2570,z:3530,w:1710,d:1980},
  {x:-2450,z:-3790,w:1740,d:1980},
  {x:260,z:-5920,w:4310,d:1390},
  {x:0,z:5920,w:6310,d:1510}
]
const cell=148
const blocks=new Map<number,Building>()
export const buildings:Building[]=[]
const key=(x:number,z:number)=>x*128+z
function district(x:number,z:number,pad:number){
  return districts.some(b=>Math.abs(x-b.x)+pad<b.w*.5&&Math.abs(z-b.z)+pad<b.d*.5)
}
export const quay=(x:number,z:number)=>district(x,z,0)?8:0
let seed=1849
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)|0)>>>0)/4294967296
for(let i=-25;i<26;i++)for(let j=-47;j<=47;j++){
  const x=i*cell,z=j*cell
  if(!district(x,z,68)||rnd()<.16)continue
  const central=Math.max(0,1-Math.min(Math.hypot(x-1360,z+770),Math.hypot(x+1220,z-580))/2410)
  const h=25+Math.round((.15+.85*rnd()**2)*(95+central**2*635))
  const b={x,z,w:48+rnd()*63,d:48+rnd()*63,h,kind:Math.floor(rnd()*7)}
  buildings.push(b);blocks.set(key(i,j),b)
}
export function roof(x:number,z:number,pad=0){
  const b=blocks.get(key(Math.round(x/cell),Math.round(z/cell)))
  return b&&Math.abs(x-b.x)<b.w/2+pad&&Math.abs(z-b.z)<b.d/2+pad?b.h:0
}
