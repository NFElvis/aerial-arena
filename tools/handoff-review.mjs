// Compare real pointer travel, key transitions and the rendered sight on
// this checkout or a trusted extracted release. No rendering or audio.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {PerspectiveCamera,Quaternion,Vector3} from 'three'

const root=import.meta.main&&process.argv.find(a=>a.startsWith('--root='))?.slice(7)
const load=file=>import(root?pathToFileURL(resolve(root,file)).href:new URL('../'+file,import.meta.url).href)
const [core,flight,input,view,steering,tracking,power]=await Promise.all(
  ['src/core.ts','src/aero.ts','src/controls.ts','src/chase.ts','src/steering.ts','tools/tracking.mjs','tools/full-power.mjs'].map(load))
const {create,step,toDeg,HZ,angle}=core
const round=x=>+x.toFixed(3)
const speeds=[135,185,250,320]

function rig(speed,height,lever){
  const state=create(true,0,{physics:'realistic',map:'coast',blue:{jet:'falcon'}})
  const a=state.p[0],c=new input.FlightControls()
  a.speed=speed
  a.y=height
  flight.trimStart(a)
  c.lever=a.lever=a.throttle=lever
  const move=(x,y=0)=>c.pointer(a,x,y,720,1,0,false,true,1280)
  const tick=()=>step(state,[c.steer(a,false,[0,0]),{}])
  const gap=()=>{
    const p=steering.steeringCue(a,1280,720,0,false,{x:0,y:0},c.cursor)
    return Math.hypot(p.x,p.y)
  }
  return {a,c,tick,move,gap}
}

// Total variation counts every change of roll, including travel across
// inverted. It can exceed 360 degrees without a complete revolution.
function observe(r,dx,dy,steps,seconds){
  const {a,move,tick,gap}=r,sign=Math.sign(dx)
  let turn=0,path=0,wrong=0,travel=0,late=0,last=0,best=Infinity,rebound=0,protection=false
  for(let i=0;i<seconds*HZ;i++){
    const before=a.bank,yaw=a.yaw
    if(i<steps)move(dx/steps,dy/steps)
    tick()
    if(a.respawned||a.lowAssist||a.returnTurn||a.returnDive)protection=true
    const delta=angle(yaw-a.yaw)*sign*toDeg
    if(delta>.001&&!turn)turn=i+1
    path+=delta
    wrong=Math.max(wrong,-path)
    const roll=Math.abs(angle(a.bank-before))*toDeg
    travel+=roll
    if(i>=3*HZ)late+=roll
    if(i<steps-1)continue
    const distance=gap()
    best=Math.min(best,distance)
    rebound=Math.max(rebound,distance-best)
    if(distance>4)last=i+1
  }
  return {turn:turn||null,wrong:round(wrong),travel:round(travel),late:round(late),rebound:round(rebound),
    settle:last===seconds*HZ?null:round(last/HZ),protection}
}

export function returnToMouse(speed,x,key,frames,dx,dy=0,delay=0,height=1720,wear={}){
  const r=rig(speed,height,speed>185?1:0)
  Object.assign(r.a,wear)
  r.move(x)
  for(let i=0;i<24;i++)r.tick()
  r.c.down(key,false)
  for(let i=0;i<frames;i++)r.tick()
  r.c.keys.delete(key)
  for(let i=0;i<delay;i++)r.tick()
  return observe(r,dx,dy,1,4)
}

export function reverseAfterDrop(speed,gap,dx,dy,back,by,lag,steps=9){
  const r=rig(speed,2450,1)
  for(let i=0;i<lag+gap;i++){
    r.move(i<steps?dx/steps:0,i>=lag&&i<lag+steps?dy/steps:0)
    r.tick()
  }
  return observe(r,back,by,steps,5)
}

// Measure the actual camera's roll relative to the continuous horizon.
// Separate returns through level from gestures that cross inverted.
export function mountReturn(v,dx=360,dy=220,port=0){
  const {a,tick,move}=rig(v,2220,1),cam=new PerspectiveCamera(56,16/9)
  const sign=Math.sign(dx)
  Object.assign(a,{port:Math.max(0,port),starboard:Math.max(0,-port),wing:Math.abs(port)/2})
  flight.trimStart(a)
  let deepest=0,bank=0,roll=0,high=-Infinity,retreat=0,level=null,peak=0,stepMax=0,seam=false
  for(let i=0;i<180;i++){
    if(i>=15&&i<24)move(dx/9)
    if(i>=54&&i<63)move(0,dy/9)
    if(i>=77&&i<86)move(-1.57*dx/9,-.78*dy/9)
    tick()
    view.chase(cam,a,(i+1)/HZ,1,false,false)
    const right=new Vector3(1,0,0).applyQuaternion(cam.quaternion).applyQuaternion(core.orientation(a,a.horizon).invert())
    const prevBank=bank,prevRoll=roll
    bank=angle(a.bank-a.horizon)*toDeg*sign
    roll=Math.atan2(right.y,right.x)*toDeg*sign
    peak=Math.max(peak,Math.abs(roll))
    stepMax=Math.max(stepMax,Math.abs(roll-prevRoll))
    if(i<77||level!==null||seam)continue
    if(Math.abs(prevBank-bank)>180){seam=true;continue}
    deepest=Math.min(deepest,bank)
    if(bank>=0&&prevBank<0)level=Math.abs(roll)
    if(bank>prevBank&&bank<0&&bank>=deepest+2){
      high=Math.max(high,roll)
      retreat=Math.max(retreat,high-roll)
    }
  }
  return {level:level===null?null:round(level),retreat:round(retreat),peak:round(peak),stepMax:round(stepMax),seam}
}

export function mountReview(){
  const samples=[]
  for(const v of [125,150,185,220,265,295,320])for(const dx of [275,375,540])
    for(const dy of [145,215,295])for(const wing of [0,.65])samples.push(mountReturn(v,dx,dy,wing))
  const level=samples.filter(r=>r.level!==null)
  const max=(rows,key)=>Math.max(...rows.map(r=>r[key]))
  return {n:samples.length,level:level.length,seam:samples.filter(r=>r.seam).length,
    maxLevel:max(level,'level'),maxRetreat:max(level,'retreat'),maxStep:max(samples,'stepMax'),
    sample:[185,320].map(v=>mountReturn(v))}
}

// Count the first display frame with an eligible cue. This is a controller
// and camera measurement, independent of GPU latency or display scan-out.
export function viewReturn(key,dx,dy,hz){
  const {a,c,tick,move}=rig(185,1650,0),camera=new PerspectiveCamera(56,16/9)
  c.maneuverLook=true // Measure a deliberate keyboard glance, not a queued direction.
  move(245)
  for(let i=0;i<24;i++)tick()
  c.down(key,false)
  for(let i=0;i<21;i++){
    if(i===8)move(dx,dy)
    tick()
    c.viewAngles(a)
  }
  c.keys.delete(key)
  const start=(c.viewAngles(a).relative?.angleTo(new Quaternion())??0)*toDeg
  move(-110)
  let frame=null
  for(let i=0;i<2*hz;i++){
    c.center(1/hz,false)
    for(let j=Math.floor(i*HZ/hz);j<Math.floor((i+1)*HZ/hz);j++)tick()
    const look=c.viewAngles(a)
    if(!(look.relative||look[0]||look[1])||view.sightReturning?.(look,camera))frame??=i+1
    if(!(look.relative||look[0]||look[1]))return {hz,start:round(start),frame,sight:round(frame/hz),center:round((i+1)/hz)}
  }
  throw Error('Camera did not return')
}

function summarize(rows){
  const count=p=>rows.filter(p).length
  const summary={n:rows.length,assisted:count(r=>r.protection),over360:count(r=>r.travel>360),miss:count(r=>r.settle===null)}
  for(const key of ['turn','wrong','travel','late','rebound','settle']){
    const values=rows.map(r=>r[key]).filter(v=>v!==null).sort((a,b)=>a-b)
    summary[key]={mean:round(values.reduce((a,b)=>a+b,0)/values.length),p95:values[Math.ceil(values.length*.95)-1],max:values.at(-1)}
  }
  return summary
}

// Use different input lengths and pauses, including an oblique third
// stroke. A single seed reproduces the exact same mouse events on both
// checkouts. Count active terrain intervention separately from misses.
export function stress(seed,n){
  let state=seed
  function pick(lo,hi){
    state=(Math.imul(1664525,state)+1013904223)>>>0
    return lo+Math.floor((hi+1-lo)*(state/4294967296))
  }
  const results=[]
  for(let i=0;i<n;i++){
    const steps=pick(3,18)
    const args=[pick(120,334),pick(steps,102),pick(90,560),pick(145,410),
      -pick(85,650),pick(-510,315),pick(steps,103),steps]
    results.push({args,...reverseAfterDrop(...args)})
  }
  const free=results.filter(r=>!r.protection)
  const worst=key=>free.reduce((a,b)=>a[key]>=b[key]?a:b).args
  return {seed,n,assisted:n-free.length,allMisses:results.filter(r=>r.settle===null).length,
    unassisted:summarize(free),over20:free.filter(r=>r.rebound>20).length,
    worstRebound:worst('rebound'),mostRoll:worst('travel')}
}

if(import.meta.main){
  if(process.argv.includes('--stress')){
    console.log(JSON.stringify([stress(7853,2304),stress(154679,4096)]))
  }else main()
}

function main(){
  const keys=[],turns=[],camera=[],corners=[]
  const combinations=[
    [250,320,-260,300],[250,320,-400,0],[245,200,-300,210],[250,320,-220,140],[250,320,-300,0],[380,320,-540,270],
    [250,320,-260,-300],[250,320,-400,-500],[245,200,-300,-210],[250,320,-220,-140],[250,320,-300,-70],[380,320,-540,-270]
  ]
  for(const v of speeds){
    for(const x of [0,80,260,-260])for(const k of ['pull','dive','yawRight','yawLeft'])
      for(const n of [6,18,36,54])for(const dx of [25,90,-120,230])keys.push(returnToMouse(v,x,k,n,dx))
    for(const lag of [13,22,42,70])for(const gap of [9,12,18,22,30,38,46,58,68,90])
      for(const pair of combinations)turns.push(reverseAfterDrop(v,gap,...pair,lag))
    for(const x of [90,135,180,245,325,400,520,600])for(const y of [140,178,210,235,275,330,420])
      for(const lag of [10,14,18,25,34,44,55,66,72,82,96])corners.push(tracking.corner(x,y,v,lag))
  }
  for(const hz of [30,60,144])for(const [key,x,y] of [['pull',30,0],['pull',180,60],['dive',520,0],['yawRight',360,-45]])
    camera.push(viewReturn(key,x,y,hz))
  const slowest5=power.repeat(1152,160,72).five
  const damage={}
  for(const [name,wear] of Object.entries({intact:{},wing:{port:.6,wing:.3},lost:{port:1,wing:.5},tail:{tail:.9}})){
    const rows=[]
    for(const v of [116,...speeds])for(const x of [0,80,260,-260])for(const k of ['pull','dive','yawRight','yawLeft'])
      for(const n of [6,18,36,54])for(const dx of [25,90,-120,230])rows.push(returnToMouse(v,x,k,n,dx,0,0,2370,wear))
    damage[name]=summarize(rows)
  }
  console.log(JSON.stringify({keys:summarize(keys),turns:summarize(turns),camera,mount:mountReview(),damage,slowest5,
    corners:{n:corners.length,miss:corners.filter(r=>r.settle4px===null).length,
      retreat5:corners.filter(r=>r.retreatPx>5).length,maxRetreat:Math.max(...corners.map(r=>r.retreatPx)),
      sample:tracking.corner(250,210,135,44)}}))
}
