// Read-only test bench for the fictional game. No aerodynamic coefficients here.
// A stationary, zero-slip sample is separate from a timed run with the controls.
import {Quaternion,Vector3} from 'three'
import {exportPose} from '../../src/rigidBody.ts'
import {create,step,angle,HZ,toDeg,clamp} from '../../src/core.ts'
import {advanceFlight,loadEnvelope,maxRollRate,stallSpeed,trimStart} from '../../src/aero.ts'
import {FlightControls} from '../../src/controls.ts'

const g=9.80665,dt=.0001
const neutral={right:0,up:0,level:false,direct:true,bank:0,rudder:0,flip:0,drop:0,sweep:0}
const snap=x=>+x.toFixed(5)
export function start(jet,y,kmh){
  const match=create(true,0,{map:'coast',physics:'realistic',blue:{jet}})
  const a=match.p[0]
  Object.assign(a,{speed:kmh/3.6,x:0,y,z:1370,yaw:0,throttle:1,lever:1})
  trimStart(a)
  return match
}

// At constant density the engine's trim for v / sqrt(n) gives the pre-stall
// incidence for n times its reference lift at v. Restore v before probing.
// Read the force from the velocity change, including the thrust projection.
export function probe(base,n,history=0,interval=dt){
  const a={...base,speed:base.speed/Math.sqrt(n),sustained:history}
  trimStart(a)
  a.speed=base.speed
  a.vz=-a.speed
  const alpha=a.alpha
  advanceFlight(a,neutral,interval)
  const support=1+a.vy/(interval*g)
  const accel=(a.speed-base.speed)/interval
  return {n,alpha,support,accel,ps:accel*base.speed/g,
    rate:g*Math.sqrt(Math.max(0,support*support-1))/base.speed*toDeg,
    drift:(a.sustained-history)/interval,history}
}

// At fixed load find the equilibrium of the engine's own load-history filter.
// Zero and one are common exact solutions. Bisection also covers partial load.
function settled(a,n){
  let p=probe(a,n)
  if(p.drift<=1e-10)return p
  p=probe(a,n,1)
  if(p.drift>=-1e-10)return p
  let l=0,h=1
  for(let i=0;i<17;i++){
    p=probe(a,n,(l+h)/2)
    if(p.drift>0)l=p.history
    else h=p.history
  }
  return p
}

function firstLimit(lo,hi,allowed){
  if(allowed(hi))return hi
  for(let i=0;i<21;i++){
    const mid=(lo+hi)/2
    if(allowed(mid))lo=mid
    else hi=mid
  }
  return lo
}

export function envelope(a){
  const stall=stallSpeed(a),liftCap=(a.speed/stall)**2
  if(liftCap<1-1e-8)return null
  const upper=Math.min(liftCap,loadEnvelope(a).limit)
  // Level accelerated flight needs one unit of total support.
  const straight=probe(a,firstLimit(.5,1.15,n=>probe(a,n).support<=1))
  const brief=probe(a,upper)
  const allowed=p=>p.ps>=0&&p.n<=loadEnvelope({...a,sustained:p.history}).limit
  if(straight.ps<0)return {straight,brief,hold:null}
  const ceiling=settled(a,firstLimit(straight.n,upper,n=>allowed(settled(a,n))))
  // If lift or load binds before power does, reduce power for level constant
  // speed. A positive energy surplus is not a climb during a sustained turn.
  const at=throttle=>probe({...a,throttle},ceiling.n,ceiling.history)
  const throttle=ceiling.ps<.001?1:firstLimit(-1,1,t=>at(t).ps<=0)
  return {straight,brief,hold:{...at(throttle),throttle}}
}

export function topSpeed(jet,height){
  const test=kmh=>envelope(start(jet,height,kmh).p[0])?.straight.ps>=0
  if(!test(500)||test(1800))throw Error('Update speed search bounds')
  return firstLimit(500,1800,test)
}

// From this point on use the ordinary match clock, with no state edits.
function check(a){
  if(a.respawned||a.crashed||a.returnDive||a.returnTurn||a.lowAssist)throw Error('Intervention at '+a.jet+' / '+a.y)
}
export function manualRoll(jet,y,v,sign=1){
  const s=start(jet,y,v),a=s.p[0]
  for(let i=1;i<=4*HZ;i++){
    step(s,[{manual:true,right:sign,lever:1},{}])
    check(a)
    if(-a.bank*sign>=Math.PI/2)return {seconds:snap(i/HZ)}
  }
  throw Error('Roll timed out')
}
// Change direction on the first tick past 45°. Count only the reverse leg.
export function reverse(jet,y,v,sign=1,mouse=false,simulate=step){
  const s=start(jet,y,v),a=s.p[0],c=new FlightControls()
  // Compare airframes at the original 1280 × 720 edge angle, so the
  // reversal clock never includes extra travel across a wider input field.
  c.cursor.wide=false
  c.lever=1
  let switchAt=0
  for(let i=1;i<=4*HZ;i++){
    const right=switchAt?-sign:sign
    if(mouse)c.pointer(a,60*right,0,720,1,0,false,true,1280)
    simulate(s,[mouse?c.steer(a,false,[0,0]):{manual:true,right,lever:1},{}])
    check(a)
    if(!switchAt&&-a.bank*sign>=Math.PI/4)switchAt=i
    if(switchAt&&a.bank*sign>=Math.PI/4)return i-switchAt
  }
  throw Error('Reversal timed out')
}
export function pull(jet,y,v){
  const s=start(jet,y,v),a=s.p[0]
  let stallTicks=0
  for(let i=0;i<2*HZ;i++){
    step(s,[{manual:true,up:1,lever:1},{}])
    check(a)
    if(a.stalled)stallTicks++
  }
  return stallTicks
}

export function mouseTurn(jet,y,v,degrees,sign=1,simulate=step){
  const s=start(jet,y,v),a=s.p[0],c=new FlightControls()
  c.cursor.wide=false
  c.lever=1
  let arc=0
  for(let i=1;i<=20*HZ;i++){
    const before=Math.atan2(a.vx,-a.vz)
    c.pointer(a,60*sign,0,720,1,0,false,true,1280)
    simulate(s,[c.steer(a,false,[0,0]),{}])
    check(a)
    arc+=sign*angle(Math.atan2(a.vx,-a.vz)-before)*toDeg
    if(arc>=degrees)return {seconds:snap(i/HZ),exit:snap(a.speed*3.6),heightChange:snap(a.y-y)}
  }
  throw Error('Mouse turn timed out')
}

export const mouse90=(jet,y,v,sign=1)=>mouseTurn(jet,y,v,90,sign)

export function sprint(jet,y,v,boost=false,simulate=step){
  const s=start(jet,y,v),a=s.p[0]
  for(let i=0;i<3*HZ;i++){
    simulate(s,[{lever:1,boost},{}])
    check(a)
  }
  return {gain:snap(a.speed*3.6-v),heightChange:snap(a.y-y)}
}

// Independent 12 s game runs. Seed the predicted turn once, then fly by
// ordinary manual inputs only. Inspect drift and stall flags, not just rate.
export function circle(jet,height,v){
  const s=start(jet,height,v),a=s.p[0],p=envelope(a).hold
  if(!p)throw Error('No sustainable solution at '+v)
  const bank=Math.acos(1/p.support)
  const rot=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-bank)
  rot.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),p.alpha))
  exportPose(rot,a)
  const w=new Vector3(0,-p.rate/toDeg,0).applyQuaternion(rot.invert())
  Object.assign(a,{sustained:p.history,rollVelocity:-w.z,pitchVelocity:w.x,
    yawVelocity:-w.y,alpha:p.alpha,manual:true,lever:p.throttle,throttle:p.throttle})
  const target=a.bank
  let arc=0,stallTicks=0,altDrift=0,speedDrift=0
  for(let i=0;i<12*HZ;i++){
    const before=Math.atan2(a.vx,-a.vz),base=Math.cos(a.bank)
    const normal=p.n*(a.speed/(v/3.6))**2
    const up=clamp((normal-base)/(loadEnvelope(a).limit-base))
    const right=clamp((-w.z+4*(a.bank-target)+.15*(a.vy+.6*(a.y-height))/p.support)/maxRollRate(a,true))
    step(s,[{manual:true,right,up,lever:p.throttle},{}])
    check(a)
    if(a.stalled)stallTicks++
    if(i>=4*HZ)arc+=angle(Math.atan2(a.vx,-a.vz)-before)*toDeg
    altDrift=Math.max(altDrift,Math.abs(a.y-height))
    speedDrift=Math.max(speedDrift,Math.abs(a.speed*3.6-v))
  }
  return {v,expected:snap(p.rate),measured:snap(arc/8),delta:snap(arc/8-p.rate),
    altDrift:snap(altDrift),speedDrift:snap(speedDrift),stallTicks}
}

export function clean(c){
  return c.stallTicks===0&&c.altDrift<=2&&c.speedDrift<=2&&Math.abs(c.delta)<=.1
}
function confirmTop(jet,height,v){
  const s=start(jet,height,v),a=s.p[0]
  let speedDrift=0,altDrift=0
  for(let i=0;i<12*HZ;i++){
    step(s,[{manual:true,lever:1,up:-.015*a.vy},{}])
    check(a)
    speedDrift=Math.max(speedDrift,Math.abs(a.speed*3.6-v))
    altDrift=Math.max(altDrift,Math.abs(a.y-height))
  }
  return {speedDrift:snap(speedDrift),altDrift:snap(altDrift)}
}

export function scan(jet,height){
  const stall=stallSpeed(start(jet,height,666).p[0])*3.6
  const top=topSpeed(jet,height)
  const points=[]
  for(let v=200;v<=1500;v+=10){
    const result=envelope(start(jet,height,v).p[0])
    if(!result)continue
    const {straight,brief,hold}=result
    points.push({v,instant:snap(brief.rate),sustain:hold?snap(hold.rate):null,
      ps:snap(straight.ps),accel:snap(straight.accel),turnPs:snap(brief.ps)})
  }
  const peak=key=>points.reduce((p,q)=>q[key]>p[key]?q:p)
  const handling=[450,550,666,800,900,1000,1100].map(v=>({
    v,mouse:mouse90(jet,height,v),double:mouseTurn(jet,height,v,180),
    mouseReverse:reverse(jet,height,v,1,true),roll:manualRoll(jet,height,v).seconds,
    reverseTicks:reverse(jet,height,v),stallTicks:pull(jet,height,v),
    full:sprint(jet,height,v),boost:sprint(jet,height,v,true)
  }))
  // Record rejected candidates too. Stop at the first clean run, in
  // descending theoretical order. This is not a global piloting optimum.
  const ranked=points.filter(p=>p.sustain!==null).sort((p,q)=>q.sustain-p.sustain)
  const tries=[]
  for(const p of ranked.slice(0,15)){
    const run=circle(jet,height,p.v)
    tries.push(run)
    if(clean(run))break
  }
  const verified=tries.find(clean)??null
  const checks=[666,900,1000].filter(v=>v<top).map(v=>circle(jet,height,v))
  const straightTest=confirmTop(jet,height,top)
  return {jet,height,checks,straightTest,tries,verified,stall:snap(stall),top:snap(top),corner:peak('instant').v,
    best:peak('sustain').v,points,handling}
}
