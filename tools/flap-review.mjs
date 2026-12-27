// Same simulated mouse sweep, height, speed and power in each run.
// Measure path direction, not the nose, and keep the six-second exit speed.
import {start} from './envelope/measure.mjs'
import {step,HZ,angle,toDeg} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'
import {FlightControls} from '../src/controls.ts'
const round=n=>+n.toFixed(2)
export function turnTrial(jet,kmh,seconds,height=1000,dir=1){
  const s=start(jet,height,kmh),a=s.p[0],c=new FlightControls()
  c.cursor.wide=false // Keep the reference stimulus identical to flapTour.
  c.lever=1
  let arc=0,stall=0,peak=0,half=null,deflection=0
  const sample={}
  for(let i=1;i<=6*HZ;i++){
    const before=Math.atan2(a.vx,-a.vz)
    c.pointer(a,60*dir,0,720,1,0,false,true,1280)
    step(s,[{...c.steer(a,false,[0,0]),flaps:i<=HZ*seconds},{}])
    if(a.lowAssist||a.returnTurn||a.returnDive||a.respawned||a.crashed||!Number.isFinite(a.y+a.speed+a.normalG))
      throw Error('Invalid trial '+jet+' '+kmh)
    arc+=dir*angle(Math.atan2(a.vx,-a.vz)-before)*toDeg
    if(arc>=180&&half===null)half=round(i/HZ)
    if(a.stalled)stall++
    peak=Math.max(peak,a.normalG)
    deflection=Math.max(deflection,a.flapPosition??0)
    if(i===2*HZ||i===4*HZ||i===6*HZ)sample['s'+i/HZ]=[round(arc),round(a.speed*3.6)]
  }
  return {jet,kmh,seconds,...sample,peak:round(peak),stall,half,deflection:round(deflection)}
}
if(import.meta.main){
  const rows=[]
  for(const jet of jetIds)for(const kmh of [450,540,666,810,990])for(const seconds of [0,2,6])
    rows.push(turnTrial(jet,kmh,seconds))
  console.log(JSON.stringify(rows))
}
