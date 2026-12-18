import {peakHeight,spatialBins} from './pillars.ts'
import type {Arena} from './catalog.ts'
import {buildings,regions,roof,type Building} from './regions.ts'
import {across,type Point} from './victoria/sight.ts'
import {harbourHeight,terrainBounds} from './victoria/ground.ts'
// The displayed meshes and ground checks use the same island height field.
export const islands = [
  [-2740,-1070,2040,2800,990,3], [2530,-2300,1880,3260,1250,7],
  [750,-6400,2740,1500,680,20], [-4200,2610,1800,2200,820,50],
  [3540,2840,2350,2020,640,13], [590,5480,2650,1400,920,86],
  [-960,2040,510,840,260,101], [850,240,550,800,315,90],
  [-4680,-5450,2340,2140,1310,32], [6180,-3450,1570,1780,980,72],
  [-8630,900,2170,3710,1630,81], [8750,2860,2100,2930,1380,69],
  [5380,-8950,4300,1850,1540,45], [-5220,8600,4240,1980,1280,16],
  [-3310,-10900,4400,2100,1530,29], [3550,10900,4300,2030,1940,53],
  [10120,-7960,2600,3600,1630,49], [-7320,-5500,1140,1900,1010,6],
  [-12400,6800,3070,5700,1720,36], [11500,9300,2860,4310,2110,46]
]
export const landscapes=regions(islands)
const bins=new Map<Arena,ReturnType<typeof spatialBins>>()

// Conservative height bounds for each course, built on first use.
// Only skip empty air. A cell containing a possible surface always uses
// the original terrain and roof queries, as does anything outside the grid.
const tileSize=128,gridWidth=160
const tileIndex=(v:number)=>Math.floor(v/tileSize)+gridWidth/2
const skylines:Partial<Record<Arena,Uint16Array>>={}
const cityObstacles:(Building[]|undefined)[]=[]
let cityRelief:Uint16Array
export function visibleAcrossHarbour(a:Point,b:Point){
  return across(a,b,skyline('city'),cityRelief,cityObstacles,gridWidth,tileSize)
}
export function skyline(map:Arena){
  if(skylines[map])return skylines[map]
  const cells=new Uint16Array(gridWidth**2)
  function cover(x:number,z:number,rx:number,rz:number,top:number,b?:Building){
    const left=Math.max(0,tileIndex(x-rx)),right=Math.min(gridWidth-1,tileIndex(x+rx))
    const near=Math.max(0,tileIndex(z-rz)),far=Math.min(gridWidth-1,tileIndex(z+rz))
    for(let j=near;j<=far;j++)for(let i=left;i<=right;i++){
      const k=j*gridWidth+i
      cells[k]=Math.max(cells[k],Math.ceil(top)+1)
      if(b)(cityObstacles[k]??=[]).push(b)
    }
  }
  if(map==='city'){
    terrainBounds(cover,gridWidth*tileSize/2)
    cityRelief=cells.slice()
    for(const b of buildings())
      cover(b.x,b.z,Math.max(b.w/2,b.rx)+8,Math.max(b.d/2,b.rz)+8,b.h+5,b)
    skylines[map]=cells
    return cells
  }
  // The stone profile is bounded by its cap (< .87) and apron (< .28).
  // The outer ridges use a rim below one and a height multiplier <= 2.04.
  for(const [x,z,w,d,h,,type] of landscapes[map])
    cover(x,z,w,d,h*(type===4||type===1?1.2:type===3?1.3:2.1))
  if(map==='coast'){
    cover(0,crossing.z,1500,38,crossing.top+6)
    cover(beacon.x,beacon.z,17,17,beacon.y+60)
  }
  skylines[map]=cells
  return cells
}
export function aboveSkyline(cells:Uint16Array,x:number,y:number,z:number){
  const i=tileIndex(x),j=tileIndex(z)
  return i>=0&&j>=0&&i<gridWidth&&j<gridWidth&&y>cells[j*gridWidth+i]
}

function hash(x:number,y:number) {
  let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0
  h=Math.imul(h^(h>>>13),1274126177)
  return ((h^(h>>>16))>>>0)/4294967296
}
export function noise(x:number,y:number) {
  let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
  u=u*u*(3-2*u);v=v*v*(3-2*v)
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v
}
export function hill(i:number[],x:number,z:number) {
  if(i[6]===4)return peakHeight(i,x,z)
  if(i[6]===5)return harbourHeight(x,z)
  const dx=(x-i[0])/i[2], dz=(z-i[1])/i[3],r2=dx*dx+dz*dz
  if (r2>1) return -90
  let u=dx*2.67+i[5],v=dz*2.67+7.4,f=0,a=.49
  for(let n=0;n<6;n++){
    f+=a*(1-Math.abs(noise(u,v)*2-1))
    const tmp=1.65*u+1.26*v
    v=1.65*v-1.26*u+8;u=tmp+3;a*=.49
  }
  const rim=.856-Math.sqrt(r2+.0017)+.288*(f-.52)
  const erosion=.26+f*1.18+.13*noise(dx*2+70,dz*2+i[5])
  if(i[6]===1){
    const edge=rim-.04+.095*Math.sin(8*dx+f*6+dz)
    const terrace=Math.min(1,Math.max(0,edge*3.65))
    const walls=terrace*terrace*(3-2*terrace)
    const ledge=Math.sin(Math.min(.32,Math.max(0,edge))*74)*.011
    return Math.max(-90,(.1*rim+walls*(.82+f*.21)+ledge)*i[4])
  }
  if(i[6]===2){
    const ridge=.4+f*1.4+.24*(1-Math.abs(Math.sin(dx*5.4+dz*2+f)))
    return Math.max(-90,rim*ridge*i[4])
  }
  if(i[6]===3){
    const radius=Math.sqrt(r2)*(1.03+.24*(f-.56))
    const cone=Math.min(1.11-radius*1.32,.42+Math.max(0,radius-.117)*6)
    return Math.max(-90,(cone*(.86+.21*f)+.021*Math.sin(16*Math.atan2(dx,dz)+5*f))*i[4])
  }
  return Math.max(-90,rim*i[4]*erosion)
}
export function ground(x:number,z:number,map:Arena='coast') {
  if(map==='city')return Math.max(0,harbourHeight(x,z))
  let h=0
  let nearby=bins.get(map)
  if(!nearby){nearby=spatialBins(landscapes[map]);bins.set(map,nearby)}
  for (const i of nearby(x,z)){
    if(Math.abs(x-i[0])>i[2]||Math.abs(z-i[1])>i[3])continue
    h=Math.max(h,hill(i,x,z))
  }
  return h
}

// Use volumes for the bridge so there is open air both above and below it.
export const crossing={z:-1680,deck:112,half:16,left:-1390,right:1120,towers:[-470,470],top:294}
export const beacon={x:-520,z:2100,y:ground(-520,2100)}
export function obstacle(x:number,y:number,z:number,map:Arena='coast'){
  if(map==='city'){
    const top=roof(x,z,5)
    return top>0&&y<top+5?'大楼':''
  }
  if(map!=='coast')return ''
  const b=crossing, dz=Math.abs(z-b.z)
  if(dz<36&&x>=b.left&&x<=b.right){
    if(dz<=b.half+6&&y>=b.deck-13&&y<=b.deck+7)return '跨海桥'
    if(b.towers.some(t=>Math.abs(t-x)<(y<24?25:15))&&y<=b.top+5)return '桥塔'
    if((Math.abs(x+996)<18||Math.abs(x-887)<18)&&dz<22&&y<b.deck)return '桥墩'
  }
  if(Math.abs(x-beacon.x)<16&&y<beacon.y+59&&Math.hypot(x-beacon.x,z-beacon.z)<(y<beacon.y+5?16:10))return '灯塔'
  return ''
}

// Report only volumes along the current path. A height map would flag a
// clear bridge underpass as a wall. Foreshorten the probe during a climb.
export function obstructionAhead(a:{x:number,y:number,z:number,vx:number,vy:number,vz:number,map?:Arena}){
  const map=a.map??'coast'
  if(map==='pillars'){
    for(let i=1;i<=36;i++){
      const seconds=i*.05
      if(a.y+a.vy*seconds<ground(a.x+a.vx*seconds,a.z+a.vz*seconds,map)+9)
        return {name:'石峰',seconds}
    }
    return null
  }
  if(map!=='city'&&map!=='coast')return null
  if(a.y+Math.min(0,a.vy*1.8)>(map==='city'?780:crossing.top+8))return null
  if(map==='coast'&&Math.abs(a.z-crossing.z)>630&&Math.abs(a.z-beacon.z)>630)return null
  for(let i=1;i<=90;i++){
    const seconds=i*.02
    const x=a.x+a.vx*seconds,y=a.y+a.vy*seconds,z=a.z+a.vz*seconds
    const name=obstacle(x,y,z,map)
    if(!name&&map==='city'&&y<780){
      const elevation=ground(x,z,map)
      if(elevation>20&&y<elevation+9)return {name:'山脊',seconds}
    }
    if(name)return {name,seconds}
  }
  return null
}
