import {angle,create,HZ,step,toDeg} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {trimStart} from '../src/aero.ts'
import {sweep} from './tracking.mjs'
import {reversal} from './flight-lab.mjs'

const rounded=x=>+x.toFixed(3)
// Match the freemode HUD's speed. Change only the starting speed. Leave
// throttle at 50% and let drag, height and speed evolve during the turn.
export function turnAt(kmh,dir=1){
  const s=create(true,0,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
  const a=s.p[0],c=new FlightControls()
  a.speed=kmh/3.6
  trimStart(a)
  let course=0,roll=0,peak=0,nose1,path1,seconds90=null,exitKmh=null
  for(let i=0;i<12*HZ;i++){
    const before=Math.atan2(a.vx,-a.vz)
    c.pointer(a,60*dir,0,720,1,0,false,true,1280)
    step(s,[c.steer(a,false,[0,0]),{}])
    if(a.lowAssist||a.returnTurn||a.returnDive)throw Error('Assisted return at '+kmh)
    course+=angle(Math.atan2(a.vx,-a.vz)-before)*toDeg*dir
    if(i<HZ){
      roll=Math.max(roll,dir*a.rollVelocity*toDeg)
      peak=Math.max(peak,a.normalG)
      nose1=-a.yaw*toDeg*dir
      path1=course
    }
    if(course>=90){
      seconds90=rounded((i+1)/HZ);exitKmh=rounded(a.speed*3.6)
      break
    }
  }
  return {kmh,roll:rounded(roll),nose1:rounded(nose1),path1:rounded(path1),peakG:rounded(peak),seconds90,exitKmh}
}

export function handlingAt(kmh){
  const v=kmh/3.6,r=reversal('realistic','falcon',v)
  return {...turnAt(kmh),settle40:sweep(40,0,v).settle4px,settle250:sweep(250,0,v).settle4px,
    reverseNose:r.nose,reversePath:r.path}
}

if(import.meta.main){
  const speeds=Array.from({length:96},(_,i)=>250+i*10).concat(666).sort((a,b)=>a-b)
  const rows=speeds.map(handlingAt)
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows,null,2))
  else console.table(rows.filter(r=>r.kmh%50===0||r.kmh===666))
}
