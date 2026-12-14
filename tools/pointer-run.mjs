// Run the same 1280×720 relative mouse inputs without a browser or renderer.
import {PerspectiveCamera,Vector3} from 'three'
import {create,step,HZ,toDeg,angle} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {trimStart} from '../src/aero.ts'
import {chase} from '../src/chase.ts'
import {jetIds} from '../src/fleet.ts'
import {applyWear} from '../src/damage.ts'

const round=n=>Number(n.toFixed(3))
function pilot(speed,jet='falcon'){
  const s=create(true,0,{physics:'realistic',blue:{jet}}),a=s.p[0],c=new FlightControls()
  a.speed=speed
  trimStart(a)
  return {s,a,c,move:(x,y=0)=>c.pointer(a,x,y,720,1,0,false,true,1280),
    tick:(assist=true)=>step(s,[{...c.steer(a,false,[0,0]),lowAssist:assist},{}])}
}

export function flick(x,y=0,speed=185,wear={}){
  const {a,move,tick,c}=pilot(speed)
  applyWear(a,wear)
  const origin=a.pitch
  move(x,y)
  let bank=0,rise=0,fall=0,overshoot=0,pitch1=0,settle=0
  for(let i=0;i<7*HZ;i++){
    tick()
    const delta=(a.pitch-origin)*toDeg
    rise=Math.max(rise,delta)
    fall=Math.min(fall,delta)
    if(i===HZ-1)pitch1=a.pitch*toDeg
    bank=Math.max(bank,Math.abs(a.bank*toDeg))
    overshoot=Math.max(overshoot,-Math.sign(x)*a.lookX*toDeg)
    if(Math.abs(a.lookX*toDeg)>.3)settle=i+1
  }
  return {x,y,speed,bank:round(bank),rise:round(rise),fall:round(fall),pitch1:round(pitch1),
    overshoot:round(overshoot),settle:round(settle/HZ),error:round(Math.hypot(angle(a.yaw-c.cursor.yaw),a.pitch-c.cursor.pitch)*toDeg)}
}

export function horizon(x=540){
  const {a,move,tick}=pilot(185)
  const lens=new PerspectiveCamera(56,16/9,.2,15000),right=new Vector3()
  let peak=0,plane,view
  move(x)
  for(let i=0;i<340;i++){
    if(i===HZ)move(-x*1.5)
    tick()
    chase(lens,a,(i+1)/HZ,1,false,false)
    const tilt=Math.asin(right.set(1,0,0).applyQuaternion(lens.quaternion).y)*toDeg
    peak=Math.max(peak,Math.abs(tilt))
    if(i<HZ)continue
    if(a.bank>=0)plane??=i
    if(tilt>=0)view??=i
  }
  return {x,peak:round(peak),delayMs:round((view-plane)*1000/HZ)}
}

export function twoMoves(jet,speed,lag,x,y){
  const {a,move,tick}=pilot(speed,jet)
  a.y=1900
  trimStart(a)
  let direction=0,changes=0
  for(let i=0;i<lag+390;i++){
    if(i<9)move(x/9)
    if(i>=lag&&i<lag+9)move(0,y/9)
    const bank=a.bank
    tick(false)
    if(i<lag+9)continue
    const rate=angle(a.bank-bank)*toDeg
    if(Math.abs(rate)>.35){
      if(direction*rate<0)changes++
      direction=rate
    }
  }
  return {jet,speed,lag,x,y,changes,yaw:round(Math.abs(a.lookX*toDeg)),pitch:round(Math.abs(a.lookY*toDeg))}
}

if(import.meta.main){
  console.table([135,185,320].flatMap(v=>[flick(40,0,v),flick(250,0,v),flick(250,100,v)]))
  console.table([40,250,540].map(horizon))
  if(process.argv.includes('--full')){
    const results=[]
    for(const v of [130,185,280,320])for(const lag of [40,75,100,130])
      for(const x of [120,250,430,560])for(const y of [65,114,225,340])
        for(const jet of jetIds)results.push(twoMoves(jet,v,lag,x,y))
    const max=key=>results.reduce((a,b)=>b[key]>a[key]?b:a)
    console.log({total:results.length,worstYaw:max('yaw'),worstPitch:max('pitch'),mostReversals:max('changes')})
    if(results.some(r=>!(r.yaw<1&&r.pitch<1&&r.changes<=3)))process.exitCode=1
  }
}
