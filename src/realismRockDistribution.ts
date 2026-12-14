import {ground,landscapes,noise} from './terrain.ts'
import {creek} from './river.ts'

// All placement is deterministic and independent of simulation state. Heights
// are read from the course, never written back to it.
export type RockArena='canyon'|'pillars'
export const limits={canyon:{rocks:13900,plants:15300},pillars:{rocks:8500,plants:57500}}
export function stream(seed:number){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
export function dryBed(z:number){
  return 340*Math.sin(.00082*z+.30)+68*Math.sin(.0027*z+1.5)
}
type Emit=(x:number,y:number,z:number,width:number,height:number,style:number,tint:number)=>void
export function distribute(map:RockArena,rock:Emit,plant:Emit){
  const dry=map==='canyon',max=limits[map]
  const rnd=stream(dry?943:3783)
  const side=()=>rnd()<.5?1:-1
  const route=dry?dryBed:creek
  const along=()=>rnd()*8420-4210
  const local=(span:number)=>(rnd()+rnd()-1)*span
  let rocks=0,plants=0
  // Deposit a fan of angular clasts around a larger fragment. No rocks on
  // steep shafts: simplified distant grids could otherwise leave them aloft.
  function fan(x:number,z:number,size:number,count:number){
    for(let i=0;i<count&&rocks<max.rocks;i++){
      const scale=size*(i===0?1:.12+.67*rnd()**2)
      const px=x+(i?local(size*6):0),pz=z+(i?local(size*9):0)
      const y=ground(px,pz,map)
      if(y>.24)continue
      const radius=Math.max(.13,scale*(.69+rnd()*.52))
      const rise=Math.min(dry?3.25:2.26,radius*(.33+.48*rnd()))
      rock(px,y,pz,radius,rise,rnd(),rnd())
      rocks++
    }
  }
  // Place foot-slope fans first, where the solitary buttes touch the wash.
  // This is deliberately keyed to the original relief rather than the tour.
  for(const p of landscapes[map]){
    if(Math.abs(p[0])>1280||Math.abs(p[1])>4500)continue
    const sectors=dry?60:17
    for(let j=0;j<sectors&&rocks<(dry?5100:2900);j++){
      const a=rnd()*6.283
      const radius=(dry?.88:.75)+rnd()*.25
      const x=p[0]+p[2]*Math.cos(a)*radius,z=p[1]+p[3]*Math.sin(a)*radius
      if(ground(x,z,map)>.15)continue
      fan(x,z,1.02+rnd()**1.6*(dry?8.35:4.9),7+Math.floor(15*rnd()))
    }
  }
  for(let i=0;i<2600&&rocks<max.rocks;i++){
    const z=along(),bank=dry?32+1050*rnd()**2:38+68*rnd()**1.5
    const x=route(z)+side()*bank
    if(ground(x,z,map)>.18||noise(x*.007,z*.005)<.29)continue
    const size=.5+rnd()**2.2*(bank>270?4.8:2.16)
    fan(x,z,size,3+Math.floor(11*rnd()))
  }
  // Stagger silhouettes, change leaf colour by stand, and keep the creek
  // free of rooted crowns even at its widest, noisiest bends.
  function sprout(x:number,z:number,adult:number,species:number,stand:number){
    if(plants>=max.plants)return
    const y=ground(x,z,map)
    if(dry&&y>.18)return
    if(!dry&&y<1.5&&Math.abs(x-creek(z))<91)return
    const height=adult*(.53+.62*rnd())
    if(y>1.5){
      // Reject near-vertical faces but let the smaller trees occupy shelves.
      const dx=ground(x+1.55,z,map)-y,dz=ground(x,z-1.55,map)-y
      if(dx*dx+dz*dz>10.5||height<2.5)return
    }
    const narrow=species===1||species===4
    const width=height*(dry?1.17+.92*rnd():narrow?.47+.31*rnd():.71+.47*rnd())
    const style=rnd()<.73?species:Math.floor(rnd()*8)
    plant(x,y,z,width,height,style,Math.min(1,Math.max(0,stand+local(.31))))
    plants++
  }
  if(!dry){
    // A few windswept clumps mark the high rim. Most trees gather on the
    // talus apron, interleaved with bare strips rather than a regular grid.
    for(const p of landscapes.pillars){
      if(p[6]!==4||Math.hypot(p[0],p[1])>3850)continue
      for(let k=0;k<415&&plants<15300;k++){
        const a=rnd()*6.283,r=k<96?.44*Math.sqrt(rnd()):.54+.4*rnd()
        const x=p[0]+Math.cos(a)*r*p[2],z=p[1]+Math.sin(a)*r*p[3]
        const patch=noise(x*.012,z*.014)
        if(patch<.33||ground(x,z,map)<1.5)continue
        sprout(x,z,7+10*rnd(),k<96?1:4,patch)
      }
    }
  }
  for(let k=0;k<4500&&plants<max.plants;k++){
    const z=along(),offset=dry?24+rnd()**1.36*1120:91+rnd()**1.62*1320
    const x=route(z)+side()*offset
    const stand=noise(x*.005,z*.0055)
    if(stand<(dry?.37:.23))continue
    const radius=dry?22+43*rnd():28+96*rnd()
    const age=dry?.69+1.26*rnd():7.5+10.7*rnd()
    const species=Math.floor(rnd()*8)
    const count=dry?9+19*rnd():32+66*rnd()
    for(let j=0;j<count&&plants<max.plants;j++){
      const px=x+local(radius),pz=z+local(radius*1.32)
      sprout(px,pz,age,species,stand)
    }
  }
  return {rocks,plants}
}

// R8/RG8: red is the contact/shadow footprint of each scatter group; green
// stores the profile reflected in the stream. Four metres per texel covers
// both playable valleys without allocating a full-map shadow pass.
export const fieldWidth=1024,fieldHeight=2304
export function valleyAtlas(map:RockArena){
  const channels=map==='pillars'?2:1
  const pixels=new Uint8Array(fieldWidth*fieldHeight*channels)
  if(map==='pillars'){
    for(let j=0;j<fieldHeight;j+=3)for(let i=0;i<fieldWidth;i+=2){
      const h=ground((i+1)*4-2048,(j+1.5)*4-4608,'pillars')
      if(h<=0)continue
      const h8=Math.min(255,Math.ceil(h*255/2200))
      for(let y=j;y<j+3;y++){
        const k=(y*fieldWidth+i)*2+1
        pixels[k]=pixels[k+2]=h8
      }
    }
  }
  // Sun-normalised basis: an ellipse along each object's projected shadow.
  // Separate root and cast shadow disks keep foliage grounded at low altitude.
  function stamp(x:number,z:number,width:number,height:number,strength:number){
    const px=(x+2048)*.25-.5,pz=(z+4608)*.25-.5
    const r=Math.max(.69,width*.13)
    const length=.357*height
    const centerX=px-.57*length,centerZ=pz+.82*length
    const range=r+length
    const lx=Math.max(0,Math.ceil(centerX-range)),hx=Math.min(fieldWidth-1,Math.floor(centerX+range))
    const lz=Math.max(0,Math.ceil(centerZ-range)),hz=Math.min(fieldHeight-1,Math.floor(centerZ+range))
    for(let j=lz;j<=hz;j++)for(let i=lx;i<=hx;i++){
      const dx=i-centerX,dz=j-centerZ
      const u=(.82*dx+.57*dz)/r,w=(.57*dx-.82*dz)/range
      const shadow=1-u*u-w*w
      const contact=1-((i-px)**2+(j-pz)**2)/(1.95*r*r)
      const factor=Math.max(shadow,contact)
      if(factor<=0)continue
      const k=(j*fieldWidth+i)*channels
      pixels[k]=Math.max(pixels[k],Math.min(255,255*strength*factor))
    }
  }
  return {pixels,stamp}
}
