// Airframe only. The game, the baseline and the C++ reference all receive
// the very same 60 Hz stick samples. No cursor, target, terrain or opponent.
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {angularAcceleration} from '../src/rigidBody.ts'

const {values}=parseArgs({options:{
  reference:{type:'string'},baseline:{type:'string'},save:{type:'string'}
}})
const degrees=180/Math.PI
const fixed=n=>+n.toFixed(4)
const trials=[
  ['cruise',185,6,()=>[0,0,0]],
  ['roll',185,2.5,i=>[i<72?1:0,0,0]],
  ['pull',185,1,()=>[0,1,0]],
  ['fast',320,1,()=>[0,1,0]],
  ['slow',110,2,i=>[0,i<60?1:0,0]],
  ['rudder',185,2,i=>[0,0,i<30?.4:0]],
  ['reverse',250,3,i=>[i<42?.85:i<100?-.85:0,i<100?.36:0,0]],
  ['mixed',220,4,i=>[i<80?.65:0,i>14&&i<92?.45:0,i<30?.22:0]]
].map(([name,speed,t,stick])=>({
  name,speed,height:2100,pitch:0,inputs:Array.from({length:t*60},(_,i)=>[.5,...stick(i)])
}))
// These samples isolate the rotation equation from the two native flight
// controllers. They are not fed to either pilot as commands.
const rates=[[1.3,.7,-.6,0,0,0],[-1,.4,.5,4200,1200,-800],[0,0,0,2000,0,0]]
for(let i=1;i<=128;i++)rates.push([2*Math.sin(i),Math.cos(2*i),.8*Math.sin(.1*i),
  24000*Math.sin(3*i),54000*Math.cos(i/3),68000*Math.sin(i/5)])
function reference(binary){
  const args=trials.flatMap(c=>[[c.inputs.length,c.height,c.speed,c.pitch],...c.inputs])
  for(const row of rates)args.push([-1,0,0,0,...row])
  const input=args.map(r=>r.join(' ')).join('\n')+'\n'
  const data=execFileSync(resolve(binary),[],{input,encoding:'utf8',maxBuffer:4000000,windowsHide:true})
    .trim().split(/\r?\n/).map(line=>line.split(' ').map(Number))
  const rows=trials.map(c=>data.splice(0,c.inputs.length))
  if(data.length!==rates.length||data.some(a=>a.length!==3||!a.every(Number.isFinite)))throw Error('Bad reference data')
  const maxError=Math.max(...data.map((row,i)=>{
    const test=rates[i],accel=angularAcceleration(test.slice(0,3),test.slice(3),[12000,35000,43000])
    return Math.max(...accel.map((x,j)=>Math.abs(x-row[j])))
  }))
  if(!(maxError<1e-12))throw Error('Body-axis disagreement: '+maxError)
  return {rows,angular:{cases:data.length,maxError}}
}
async function arena(root){
  const {create,step,HZ}=await import(pathToFileURL(resolve(root,'src/core.ts')).href)
  if(HZ!==60)throw Error('Expected 60 Hz')
  return trials.map(c=>{
    const s=create(true,0,{physics:'realistic',map:'coast',blue:{jet:'falcon'}}),a=s.p[0]
    Object.assign(a,{x:0,z:0,y:c.height,alpha:c.pitch,pitch:c.pitch,speed:c.speed,vz:-c.speed,
      vy:0,vx:0,throttle:0,lever:0})
    return c.inputs.map(([power,right,up,rudder])=>{
      const y=a.y
      step(s,[{manual:true,lowAssist:false,lever:power*2-1,right,up,rudder},{}])
      if(Math.abs(y-a.y)>12||a.returnTurn||a.returnDive||a.lowAssist)throw Error('Assisted or reset during '+c.name)
      return [a.x,a.y,-a.z,a.vx,a.vy,-a.vz,-a.bank,a.pitch,-a.yaw,a.rollVelocity,a.pitchVelocity,a.yawVelocity]
    })
  })
}
function summarize(rows,index){
  const c=trials[index]
  if(rows.length!==c.inputs.length||rows.some(r=>r.length!==12||!r.every(Number.isFinite)))throw Error(c.name)
  let bank=0,prev=0,peak=0,maxDev=0
  const trace=rows.map(([x,y,z,vx,vy,vz,roll,pitch,yaw,rate],i)=>{
    bank+=Math.atan2(Math.sin(roll-prev),Math.cos(roll-prev))
    prev=roll
    peak=Math.max(peak,Math.abs(rate)*degrees)
    maxDev=Math.max(maxDev,Math.hypot(x,y-c.height))
    return [(i+1)/60,x,y-c.height,z,Math.hypot(vx,vy,vz),bank*degrees,pitch*degrees,
      Math.atan2(vy,Math.hypot(vx,vz))*degrees,yaw*degrees,Math.atan2(vx,vz)*degrees,rate*degrees].map(fixed)
  })
  const [,x,h,,v,roll,pitch,path,yaw,course]=trace.at(-1)
  return {name:c.name,x,h,v,roll,pitch,path,yaw,course,peak:fixed(peak),dev:fixed(maxDev),
    trace:[[0,0,0,0,c.speed,0,0,0,0,0,0],...trace.filter((_,i)=>i%3===2)]}
}
const output={columns:['s','east','heightChange','north','speed','roll','pitch','pathPitch','yaw','course','rollRate'],models:{}}
if(values.reference){
  const {rows,angular}=reference(values.reference)
  output.models.sky=rows.map(summarize)
  output.angular=angular
  console.log('Angular acceleration',angular)
}
if(values.baseline)output.models.old=(await arena(values.baseline)).map(summarize)
output.models.arena=(await arena('.')).map(summarize)
for(const [id,rows] of Object.entries(output.models)){
  console.log(id,'east, height change, m/s, bank, pitch, path pitch, yaw, course, peak roll, max axis offset')
  for(const {trace,...r} of rows)console.log(Object.values(r).join(' '))
}
if(values.save){
  if(resolve(values.save)===resolve('docs/reports/flight-v18.json')&&(!values.reference||!values.baseline)){
    throw Error('The web comparison requires both --reference and --baseline')
  }
  writeFileSync(values.save,JSON.stringify(output)+'\n')
}
