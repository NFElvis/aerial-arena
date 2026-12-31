// Stereo position follows the player heading, including during rolls. Use
// the swept segment the simulation actually travelled. Terrain and direct
// contacts shorten it, and a different squad member can hear the near miss.
type Point={x:number,y:number,z:number}
type Listener=Point&{yaw:number}
export type EarFrame=Point&{w:number}
export function localPan(a:Listener,x:number,y:number,z:number,ear?:EarFrame){
  if(ear){
    // Camera +X in world coordinates. This follows rolls, the rear view
    // and an off-axis film shot without altering simulation coordinates.
    const right=x*(1-2*(ear.y*ear.y+ear.z*ear.z))+y*2*(ear.x*ear.y+ear.z*ear.w)+z*2*(ear.x*ear.z-ear.y*ear.w)
    return Math.min(.96,Math.max(-.96,.96*right/Math.max(4,Math.hypot(x,y,z))))
  }
  return .93*(x*Math.cos(a.yaw)-z*Math.sin(a.yaw))/Math.max(4,Math.hypot(x,y,z))
}
export function passBy(a:Listener,end:Point,vx:number,vy:number,vz:number,ear?:EarFrame){
  const r2=vx*vx+vy*vy+vz*vz
  if(r2<1e-6)return
  const x=end.x-a.x,y=end.y-a.y,z=end.z-a.z
  const u=(x*vx+y*vy+z*vz)/r2
  if(u<0||u>1)return
  const dx=x-u*vx,dy=y-u*vy,dz=z-u*vz
  const d=Math.hypot(dx,dy,dz)
  if(d>=164)return
  return {pan:localPan(a,dx,dy,dz,ear),gain:(1-d/164)**1.38}
}

type Moving=Listener&{vx:number,vy:number,vz:number}
// The fly-by follows the *actual* radial speed, even when the other jet
// breaks off before crossing. Compress extreme shifts rather than driving
// a recording through a singularity near the speed of sound.
export function turbinePass(a:Moving,p:Moving,ear?:EarFrame){
  const x=p.x-a.x,y=p.y-a.y,z=p.z-a.z
  const distance=Math.max(1,Math.hypot(x,y,z))
  const closing=(x*(a.vx-p.vx)+y*(a.vy-p.vy)+z*(a.vz-p.vz))/distance
  const shift=Math.tanh(closing/318)
  const near=Math.max(0,1-distance/1080)**2/(1+(distance/265)**2)
  return {pan:localPan(a,x,y,z,ear),rate:1.02+.39*shift,level:near,cut:1200+5200*near+420*shift}
}
// Track the closest incoming weapon, not the number of rails in a salvo.
export function approachCadence(metres:number){
  return metres<310?9:metres<650?14:metres<1100?21:31
}

// Short positive and negative pressure lobes, then a descending turbulent
// rush. The exposed edge stays brief, keeping room for the radio.
export function crackSignal(){
  const rate=44100,sample=new Float32Array(Math.round(rate*.51))
  let state=447,fast=0,slow=0,body=0
  for(let i=0;i<sample.length;i++){
    const t=i/rate
    state=(Math.imul(state,1664525)+1013904223)>>>0
    const n=state/2147483648-1
    fast+=(n-fast)*(.08+.65*Math.exp(-48*t))
    slow+=(n-slow)*(.012+.06*Math.exp(-11*t))
    body+=(slow-body)*.01
    const edge=t<.007?(1-2*t/.007)*Math.min(1,t*3800,(.007-t)*3700):0
    const bark=(fast-slow)*Math.exp(-65*t)
    const gust=(slow-body)*Math.exp(-9*t)
    const chest=Math.sin(2*Math.PI*(39*t+3.2*(1-Math.exp(-32*t))))*Math.exp(-19*t)
    const signal=.63*edge+.72*bark+1.66*gust+.35*chest
    sample[i]=Math.tanh(signal)*Math.min(1,t*6600,(.51-t)*42)
  }
  return sample
}
