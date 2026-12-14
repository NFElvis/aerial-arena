import {angle,bot,BRAIN,create,HZ,position,sense,step,toDeg} from '../src/core.ts'
import {FlightControls} from '../src/controls.ts'
import {trimStart} from '../src/aero.ts'
import {chase} from '../src/chase.ts'
import {jetIds} from '../src/fleet.ts'
import {PerspectiveCamera} from 'three'
import {arenaIds} from '../src/catalog.ts'

const heading=a=>a.vx||a.vz?Math.atan2(a.vx,-a.vz):-a.yaw
const round=n=>+n.toFixed(3)

// Use total variation to detect oscillation even when the final heading
// looks correct. Start counting at the first downward input.
export function dipTrial(jet='falcon',dx=250,lag=90,dy=450,speed=185,seconds=5){
  const s=create(true,0,{physics:'realistic',blue:{jet}}),a=s.p[0],c=new FlightControls()
  a.speed=speed;trimStart(a)
  let travel=0,late=0,peak=0
  for(let i=0;i<lag+seconds*HZ;i++){
    c.pointer(a,i<9?dx/9:0,i>=lag&&i<lag+9?dy/9:0,720,1,0,false,true,1280)
    const bank=a.bank
    step(s,[c.steer(a,false,[0,0]),{}])
    if(i<lag)continue
    const change=Math.abs(angle(a.bank-bank))*toDeg
    travel+=change
    if(i>lag+3*HZ)late+=change
    peak=Math.max(peak,Math.abs(a.bank)*toDeg)
  }
  return {jet,dx,dy,lag,travel:round(travel),late:round(late),peak:round(peak),
    yawError:round(a.lookX*toDeg),pitchError:round(a.lookY*toDeg),pitch:round(a.pitch*toDeg)}
}

export function rollTrial(jet='falcon',sign=1,hold=false,cursor=false,speed=185){
  const s=create(true,0,{physics:'realistic',blue:{jet}}),a=s.p[0],c=new FlightControls()
  a.speed=speed;trimStart(a)
  if(cursor)Object.assign(c.cursor,{active:true,yaw:a.yaw,pitch:a.pitch})
  const cam=new PerspectiveCamera(56,16/9,.35,48000)
  const initial=a.y,pitch=a.pitch
  let origin,swing=0,total=0,almost=0,peak=0,lateral=0,height=0,yaw=0,nod=0
  for(let i=0;i<5*HZ;i++){
    chase(cam,a,i/HZ,1,false,false)
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    const p=position(a).project(cam)
    origin??=p
    swing=Math.max(swing,Math.hypot((p.x-origin.x)*640,(p.y-origin.y)*360))
    if(hold&&total<350)c.keys.add(sign===1?'bankRight':'bankLeft')
    else c.keys.clear()
    const before=a.bank
    step(s,[{...c.steer(a,false,[0,0]),roll:i===0&&!hold?sign:0},{}])
    total+=angle(before-a.bank)*toDeg*sign
    if(!almost&&total>=355)almost=round((i+1)/HZ)
    peak=Math.max(peak,Math.abs(a.rollVelocity*toDeg))
    lateral=Math.max(lateral,Math.abs(a.x))
    height=Math.max(height,Math.abs(a.y-initial))
    yaw=Math.max(yaw,Math.abs(a.yaw*toDeg))
    nod=Math.max(nod,Math.abs((a.pitch-pitch)*toDeg))
  }
  return {jet,hold,cursor,speed,sign,almost,total:round(total),peak:round(peak),
    lateral:round(lateral),height:round(height),yaw:round(yaw),nod:round(nod),swing:round(swing)}
}

// Repeat the same relative pointer travel in a 1280 x 720 view. Report both
// the first change of sign and its size. A sub-pixel wobble can cross zero.
export function reversal(physics,jet='falcon',speed=185,power=.5){
  const s=create(true,0,{map:'coast',physics,blue:{jet}}),a=s.p[0],c=new FlightControls()
  c.lever=a.throttle=a.lever=2*power-1
  a.speed=speed
  if(a.realistic)trimStart(a)
  let roll,nose,path,bank,level,early=0,maxBank=0,peak=0
  for(let i=0;i<6*HZ;i++){
    c.pointer(a,i<9?60:i>=30&&i<39?-90:0,0,720,1,0,false,true,1280)
    const yaw=a.yaw,course=heading(a),wing=a.bank
    step(s,[c.steer(a,false,[0,0]),{}])
    maxBank=Math.max(maxBank,Math.abs(a.bank)*toDeg)
    peak=Math.max(peak,Math.abs(a.normalG))
    if(i<30)continue
    const time=round((i-29)/HZ),delta=angle(heading(a)-course)*toDeg
    if(a.bank>wing)roll??=time
    if(angle(a.yaw-yaw)>0)nose??=time
    if(delta<0&&path===undefined){path=time;bank=round(-a.bank*toDeg)}
    if(a.bank>=0)level??=time
    if(!level&&delta<0)early-=delta
  }
  return {physics:physics??'classic',jet,kmh:round(speed*3.6),power,roll,nose,path,bank,level,
    early:round(early),maxBank:round(maxBank),peakG:a.realistic?round(peak):null,error:round(Math.abs(a.lookX)*toDeg)}
}

export function holdingTurn(physics,power=.5,ease=false){
  const s=create(true,0,{map:'coast',physics}),a=s.p[0]
  a.y=2100
  if(a.realistic)trimStart(a)
  let course=0,half,full,kmh8
  for(let i=0;i<22*HZ;i++){
    const dir=heading(a)
    step(s,[{right:ease&&i>=HZ?.8:1,lever:2*power-1,lowAssist:false},{}])
    course+=angle(heading(a)-dir)*toDeg
    if(course>=180)half??=round((i+1)/HZ)
    if(course>=360)full??=round((i+1)/HZ)
    if(i+1===8*HZ)kmh8=round(a.speed*3.6)
  }
  return {physics:physics??'classic',power,ease,half,full,kmh8}
}

export function sampleMap(map,physics,seeds=5,first=0){
  let timed=0,untouched=0,seconds=0,late=0,both=0
  const crashes=[]
  for(let seed=first;seed<first+seeds;seed++)for(let side=0;side<2;side++){
    const s=create(false,seed,{physics,map})
    let actions,lastChange=0
    while(s.winner===null){
      if(s.tick%BRAIN===0)actions=[bot(sense(s,0),side?'ace':'hunter'),bot(sense(s,1),side?'hunter':'ace')]
      const health=s.p[0].life+s.p[1].life
      step(s,actions)
      if(health!==s.p[0].life+s.p[1].life)lastChange=s.tick
    }
    seconds+=s.tick/HZ
    if(lastChange>120*HZ)late++
    if(s.p.every(a=>a.life<100))both++
    if(s.reason==='时间结束')timed++
    if(s.p.every(a=>a.life===100))untouched++
    if(s.p.some(a=>a.crashed))crashes.push([seed,side,round(s.tick/HZ)].join('/'))
  }
  return {map,rounds:seeds*2,timed,untouched,late,both,meanSeconds:round(seconds/(2*seeds)),crashes:crashes.join(', ')}
}

if(import.meta.main&&process.argv.includes('--axes')){
  console.table(jetIds.map(id=>dipTrial(id)))
  console.table(jetIds.map(id=>rollTrial(id)))
}else if(import.meta.main){
  const drags=[],turns=[]
  for(const mode of [undefined,'realistic'])for(const power of [.5,1]){
    for(const speed of [185,250,320])drags.push(reversal(mode,'falcon',speed,power))
    for(const ease of [false,true])turns.push(holdingTurn(mode,power,ease))
  }
  console.table(drags)
  console.table(turns)
  if(process.argv.includes('--matches')){
    for(const mode of [undefined,'realistic']){
      console.log(mode??'classic')
      console.table(arenaIds.map(map=>sampleMap(map,mode,5,process.argv.includes('--holdout')?5:0)))
    }
  }
}
