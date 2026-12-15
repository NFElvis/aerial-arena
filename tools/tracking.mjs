// Measure the actual HUD separation during the turn, including a retreat
// before the cross ever reaches the ring. All durations use simulation time.
import {angle,create,HZ,step,toDeg} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {steeringCue} from '../src/steering.ts'
import {trimStart} from '../src/aero.ts'

const round=v=>+v.toFixed(3)
function pilot(speed,altitude){
  const s=create(true,0,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
  const a=s.p[0],controls=new FlightControls()
  if(altitude!==undefined)a.y=altitude
  a.speed=speed
  trimStart(a)
  return {a,advance(dx,dy){
    controls.pointer(a,dx,dy,720,1,0,false,true,1280)
    step(s,[controls.steer(a,false,[0,0]),{}])
    const {x,y}=steeringCue(a,1280,720,0,false,{x:0,y:0},controls.cursor)
    return Math.hypot(x,y)
  }}
}

export function sweep(dx,dy=0,speed=185,steps=9){
  const {a,advance}=pilot(speed),pitch=a.pitch
  let best=Infinity,rebound=0,settle=0,wrong=0,cross=0,right,down
  for(let i=0;i<4*HZ;i++){
    const gap=i<steps?advance(dx/steps,dy/steps):advance(0,0)
    const x=-a.yaw*toDeg,y=(pitch-a.pitch)*toDeg
    if(i+1===.4*HZ){right=round(x);down=round(y)}
    wrong=Math.max(wrong,-Math.sign(dx)*x,-Math.sign(dy)*y)
    cross=Math.max(cross,Math.abs(x*dy-y*dx)/Math.hypot(dx,dy))
    if(i<steps-1)continue
    best=Math.min(best,gap)
    rebound=Math.max(rebound,gap-best)
    if(gap>4)settle=i+1
  }
  return {dx,dy,speed,steps,right,down,wrong:round(wrong),cross:round(cross),
    reboundPx:round(rebound),settle4px:settle===4*HZ?null:round(settle/HZ)}
}

// Five sweeps, four changes of direction. Reversing before the wing has
// levelled should move the nose first, without teleporting the velocity.
export function series(dx=160,interval=42,speed=185){
  const {a,advance}=pilot(speed),pitch=a.pitch,responses=[]
  let pitchDrift=0,retreat=0,gap=0
  for(let leg=0;leg<5;leg++){
    const sign=(leg%2?-1:1)*Math.sign(dx)
    let turned=0,loss=0
    for(let i=0;i<interval;i++){
      const prev=a.yaw
      gap=advance(i<9?sign*Math.abs(dx)*(leg?2:1)/9:0,0)
      const progress=angle(prev-a.yaw)*sign*toDeg
      if(progress>.005&&!turned)turned=i+1
      if(turned)loss+=Math.max(0,-progress)
      pitchDrift=Math.max(pitchDrift,Math.abs(a.pitch-pitch)*toDeg)
    }
    if(leg)responses.push(turned?round(turned/HZ):null)
    retreat=Math.max(retreat,loss)
  }
  for(let i=0;i<3*HZ;i++)gap=advance(0,0)
  return {dx,interval,speed,responses,retreat:round(retreat),pitchDrift:round(pitchDrift),endPx:round(gap)}
}

// Two continuous figure eights. Feed mouse deltas, not precomputed angles,
// so the cursor and flight controller see the same stream as in free flight.
export function traceEight(width=80,height=30,period=4){
  const {a,advance}=pilot(185)
  let lastX=0,lastY=0,sum=0,peak=0,bank=0
  const ticks=Math.round(2*period*HZ)
  for(let i=1;i<=ticks;i++){
    const phase=2*Math.PI*(i/HZ)/period
    const x=width*Math.sin(phase),y=height*Math.sin(2*phase)
    const gap=advance(x-lastX,y-lastY)
    lastX=x;lastY=y
    sum+=gap;peak=Math.max(peak,gap)
    bank=Math.max(bank,Math.abs(a.bank)*toDeg)
  }
  return {width,height,period,meanPx:round(sum/ticks),peakPx:round(peak),bank:round(bank)}
}

// Measure a second downward gesture separately from a single diagonal.
// Use signed change across the ±180° seam so a full roll cannot be missed.
export function corner(dx=250,dy=320,speed=185,lag=42,steps=9){
  const {a,advance}=pilot(speed,1550),pitch=a.pitch
  const dir=Math.sign(dx)||1
  let entry=0,peak=0,travel=0,late=0,down1=0,inverted=0,settle=0,retreat=0,best=Infinity
  for(let i=-lag;i<5*HZ;i++){
    const wing=a.bank
    if(!i)entry=-dir*wing*toDeg
    const gap=advance(i+lag<steps?dx/steps:0,i>=0&&i<steps?dy/steps:0)
    if(i<0)continue
    const delta=Math.abs(angle(a.bank-wing))*toDeg
    travel+=delta
    if(i>=3*HZ)late+=delta
    peak=Math.max(peak,Math.abs(a.bank)*toDeg)
    if(Math.abs(a.bank)*toDeg>=165)inverted++
    if(i===HZ-1)down1=(pitch-a.pitch)*toDeg
    if(i<steps-1)continue
    best=Math.min(gap,best)
    retreat=Math.max(retreat,gap-best)
    if(gap>4)settle=i+1
  }
  return {speed,dx,dy,lag,entry:round(entry),peak:round(peak),down1:round(down1),
    inverted:round(inverted/HZ),travel:round(travel),late:round(late),retreatPx:round(retreat),
    settle4px:settle===5*HZ?null:round(settle/HZ)}
}

if(import.meta.main){
  console.table([135,185,320].flatMap(v=>[[40,0],[250,0],[540,0],[250,100],[320,210],[210,210]]
    .map(([x,y])=>sweep(x,y,v))))
  for(const v of [135,185,320])console.log(series(160,42,v))
  console.table([traceEight(20,8,2),traceEight(),traceEight(160,50,7)])
  console.table([135,185,320].map(v=>corner(250,320,v)))
}
