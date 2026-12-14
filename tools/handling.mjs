import {create,angle,step,toDeg,HZ,skyDist} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {chase} from '../src/chase.ts'
import {SkyCursor} from '../src/steering.ts'
import {PerspectiveCamera} from 'three'

// Synthetic drags at a 900 px viewport height. Count simulation steps rather
// than monitor refreshes, so runs are independent of browser performance.
export function flyDrag(speed,amount,reverse=false){
  const s=create(true),a=s.p[0],d=new SkyCursor()
  a.speed=speed
  const cam=new PerspectiveCamera(56,16/9,.35,48000),prev=cam.quaternion.clone()
  let overshoot=0,settled=0,jump=0,peak=0,delta=0,final=0
  for(let i=0;i<190;i++){
    if(i===0)d.move(a,amount,0,900,1)
    if(i===24&&reverse)d.move(a,-amount*1.5,-85,900,1,a.cameraBank)
    step(s,[d.guide(a),{}])
    chase(cam,a,i/HZ,1,false,false)
    if(i>0){
      const now=prev.angleTo(cam.quaternion)*toDeg
      jump=Math.max(jump,Math.abs(now-delta))
      peak=Math.max(peak,now);delta=now
    }
    prev.copy(cam.quaternion)
    const diff=angle(a.yaw-d.yaw)*toDeg
    if(!reverse)overshoot=Math.max(overshoot,-diff)
    final=Math.abs(diff)
    if(final>.05)settled=i+1
  }
  return {speed,amount,reverse,settled,overshoot,jump,peak,final}
}
export function groupError(dx,dy,pitch=0){
  const one=new SkyCursor(),many=new SkyCursor(),a=create(true).p[0]
  a.pitch=pitch
  one.move(a,dx,dy,900,1)
  for(let i=0;i<40;i++)many.move(a,dx/40,dy/40,900,1)
  return Math.hypot(angle(one.yaw-many.yaw),one.pitch-many.pitch)*toDeg
}
if(import.meta.main){
  const metrics=[]
  for(const speed of [185,320])for(const amt of [12,80,670]){
    const m=flyDrag(speed,amt,amt===670)
    metrics.push({speed,px:amt,reverse:m.reverse,lastStepOutsideTolerance:m.settled,
      maxStepDeg:m.peak.toFixed(3),maxChangeDeg:m.jump.toFixed(3),finalErrorDeg:m.final.toFixed(3)})
  }
  console.table(metrics)
  console.log('Diagonal 1 vs. 40 events in degrees',groupError(340,-320))
  // Compare the same attitude, throttle and altitude without ground assist.
  console.table(jetIds.flatMap(jet=>[false,true].map(manual=>{
    const s=create(true,0,{map:'coast',blue:{jet}}),a=s.p[0]
    Object.assign(a,{y:1400,speed:90,pitch:Math.PI/4,throttle:-1,lever:-1})
    let low=a.speed
    for(let i=0;i<8*HZ;i++){
      step(s,[{manual,thrust:-1,lowAssist:false},{}])
      low=Math.min(low,a.speed)
    }
    return {jet,manual,minKmh:Math.round(low*3.6),endKmh:Math.round(a.speed*3.6),
      pitchDeg:+(a.pitch*toDeg).toFixed(1),altitudeM:Math.round(a.y)}
  })))
  const pass=create(false,0,{map:'coast'})
  Object.assign(pass.p[0],{x:0,y:1700,z:185,yaw:0})
  Object.assign(pass.p[1],{x:0,y:1700,z:-185,yaw:Math.PI})
  let nearest=Infinity
  for(let i=0;i<2*HZ;i++){
    step(pass,[{},{}])
    nearest=Math.min(nearest,skyDist(...pass.p))
  }
  console.log('Closest centre distance in metres (sampled at 60 Hz)',nearest.toFixed(3))
}
