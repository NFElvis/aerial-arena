import {create,step,HZ,toDeg,angle} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {trimStart} from '../src/aero.ts'
import {steeringCue} from '../src/steering.ts'
import {reversal} from './flight-lab.mjs'
const round=n=>+n.toFixed(3)
export function rig(kmh=1000,power=1){
  const s=create(true,0,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
  const a=s.p[0],c=new FlightControls()
  a.speed=kmh/3.6
  c.lever=a.lever=a.throttle=2*power-1
  trimStart(a)
  function advance(dx,dy=0){
    c.pointer(a,dx,dy,720,1,0,false,true,1280)
    step(s,[c.steer(a,false,[0,0]),{}])
    const d=steeringCue(a,1280,720,0,false,{x:0,y:0},c.cursor)
    return Math.hypot(d.x,d.y)
  }
  return {a,c,s,advance}
}
export function course90(kmh,power=1,dir=1){
  const {a,advance}=rig(kmh,power)
  let arc=0,roll=0,peak=0,first=0,sec=null
  for(let i=0;i<9*HZ;i++){
    const before=Math.atan2(a.vx,-a.vz)
    advance(dir*60)
    arc+=angle(Math.atan2(a.vx,-a.vz)-before)*toDeg*dir
    if(i<HZ)roll=Math.max(roll,dir*a.rollVelocity*toDeg)
    if(i+1===HZ)first=arc
    peak=Math.max(peak,a.normalG)
    if(arc>=90){sec=(i+1)/HZ;break}
  }
  return {first:round(first),roll:round(roll),seconds:sec===null?null:round(sec),exit:round(a.speed*3.6),g:round(peak)}
}
// Sample a moving figure eight at 60 Hz or coalesce two ticks for 30 Hz.
// The pointer writes real deltas. The recorded path is never overwritten.
export function pursuit(kmh,width=80,height=30,period=4,frames=1,dir=1,power=1){
  const {a,advance}=rig(kmh,power)
  const count=Math.round(2*HZ*period),errors=[]
  let px=0,py=0,maxBank=0,rollTravel=0,speed=0
  for(let i=1;i<=count;i++){
    const t=2*Math.PI*i/(HZ*period)
    const x=i%frames?px:dir*width*Math.sin(t)
    const y=i%frames?py:height*Math.sin(2*t)
    const old=a.bank
    errors.push(advance(x-px,y-py))
    rollTravel+=Math.abs(angle(a.bank-old))*toDeg
    speed+=a.speed*3.6
    maxBank=Math.max(maxBank,Math.abs(a.bank)*toDeg)
    px=x;py=y
  }
  errors.sort((x,y)=>x-y)
  return {mean:round(errors.reduce((s,x)=>s+x,0)/count),p95:round(errors[Math.ceil(count*.95)-1]),
    max:round(errors.at(-1)),bank:round(maxBank),travel:round(rollTravel),avg:round(speed/count)}
}
export function flick(kmh,dx=250,dy=0,power=1){
  const {a,advance}=rig(kmh,power)
  let best=Infinity,back=0,settle=0
  for(let i=0;i<5*HZ;i++){
    const gap=advance(i<9?dx/9:0,i<9?dy/9:0)
    if(i<8)continue
    back=Math.max(back,gap-best);best=Math.min(best,gap)
    if(gap>4)settle=(i+1)/HZ
  }
  return {settle:settle===5*HZ?null:round(settle),back:round(back),end:round(a.speed*3.6)}
}
export function repeat(kmh,dx=240,interval=42,dir=1){
  const {a,advance}=rig(kmh)
  const pitch=a.pitch,responses=[],five=[],progress=[]
  let total=0,max=0,drift=0,retreat=0,final=0
  for(let j=0;j<5;j++){
    const sign=(j%2?-1:1)*dir
    let turn=0,loss=0,travel=0,step5=null
    for(let i=0;i<interval;i++){
      const before=a.yaw
      const gap=advance(i<9?sign*dx*(j?2:1)/9:0)
      total+=gap;max=Math.max(max,gap)
      const amount=angle(before-a.yaw)*toDeg*sign
      travel+=amount
      if(!step5&&travel>=5)step5=round((i+1)/HZ)
      if(i===29)progress.push(round(travel))
      if(!turn&&amount>.005)turn=i+1
      if(turn)loss+=Math.max(0,-amount)
      drift=Math.max(drift,Math.abs(a.pitch-pitch)*toDeg)
    }
    if(j){responses.push(turn?round(turn/HZ):null);five.push(step5)}
    retreat=Math.max(retreat,loss)
  }
  for(let i=0;i<4*HZ;i++)final=advance(0)
  return {mean:round(total/(interval*5)),max:round(max),drift:round(drift),retreat:round(retreat),final:round(final),responses,five,progress}
}
export function study(kmh){
  const rev=reversal('realistic','falcon',kmh/3.6,1)
  const chain=repeat(kmh,160,72)
  return {kmh,...course90(kmh),...flick(kmh),nose:rev.nose,path:rev.path,
    fine:pursuit(kmh,20,8,2).mean,eight:pursuit(kmh).mean,wide:pursuit(kmh,160,50,7).mean,
    lowFPS:pursuit(kmh,80,30,4,2).mean,repeat:chain.mean,
    slowest5:chain.five.includes(null)?null:Math.max(...chain.five)}
}
if(import.meta.main){
  const rows=[480,580,666,800,900,1000,1100,1152].map(study)
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows))
  else console.table(rows)
}
