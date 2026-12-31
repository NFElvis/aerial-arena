import {sightForGun} from './talon.ts'
import {Vector3} from 'three'
import {angle,clamp} from '../core.ts'
import {frameOf} from '../projectiles.ts'
import {ground,obstacle} from '../terrain.ts'
import type {Raid,RaidPlane,RaidInput} from './types.ts'
import type {World} from './physicsPilot.ts'
import {surgePass,highHook,lowHook} from './counterPlan.ts'

// R12. Only these requests open the transient high-load envelope. The
// ordinary force solver still integrates angular rates, airspeed and drag.
export type CounterDrive={
  ready:number,spent:number,leg:'idle'|'load'|'burn'|'point'|'release'
  swept?:number,ignition?:number,recoverUntil?:number,separateUntil?:number,clearBank?:number
  bend:number,kick:number,yaw:number,until:number,exit:number,committed:number
}
export const newDrive=():CounterDrive=>({ready:0,spent:0,leg:'idle',bend:0,kick:0,yaw:0,until:0,exit:0,committed:0})
const unit=(n:number)=>clamp(n,0,1)
const names=['斜掠突进','矢量回锋','翻顶回锋','俯冲回锋']
const bearing=(a:RaidPlane,b:ReturnType<typeof sightForGun>,lag:number)=>{
  const t=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)/1830+lag
  return new Vector3(b.x-a.x+(b.vx-a.vx)*t,b.y-a.y+(b.vy-a.vy)*t,b.z-a.z+(b.vz-a.vz)*t)
    .applyQuaternion(frameOf(a).invert()).normalize()
}
const preload=(pass:boolean,hard:boolean)=>pass?(hard?21:28):(hard?24:34)
export type DriveMark={name:string,phase:'load'|'burn'|'point'|'release',ticks:number}
export function driveMark(s:Raid):DriveMark|undefined{
  const a=s.p[0],p=a.drive,t=a.tactics
  if(!a.life||!p||!t||p.leg==='idle')return
  const mode=p.leg==='release'?t.last:t.mode
  if(mode<surgePass||mode>lowHook)return
  const remaining=p.leg==='release'?p.until-s.tick:
    p.leg==='load'?t.since+preload(mode===surgePass,s.config.boss==='elite')-s.tick:0
  return {name:names[mode-surgePass],phase:p.leg,ticks:Math.max(0,remaining)}
}
function protectedPath(a:RaidPlane){
  const horizon=2.46+1.69*unit((-a.vy-28)/109)
  for(let k=.35;k<=horizon;k+=.44){
    const x=a.x+a.vx*k,z=a.z+a.vz*k,y=a.y+a.vy*k+Math.max(0,k-1.25)**2*20
    if(y-ground(x,z,a.map)<173+Math.max(0,-a.vy)*.63||obstacle(x,y,z,a.map)||y>4050)return false
  }
  return true
}
// At 300 m/s an inverted pass needs several seconds to roll upright,
// arrest the descent and clear a ridge. Forecast the pull-out as well
// as the initial sight line. Existing stalls and boundary assists retain
// authority. Do not slow or reposition a jet on the verge of impact.
function ridgeBreak(s:Raid,c:RaidInput){
  const a=s.p[0],p=a.drive!,now=s.tick
  if(a.returnTurn||a.returnDive||a.stalled)return false
  if(now%6===1&&a.vy<105){
    const roll=.42+Math.abs(a.bank)/3.2+.42*a.wing
    const pull=clamp((a.speed-85)*.61,27,69)*(1-.41*a.wing-.18*a.tail)
    const reserve=143+Math.max(0,-a.vy)*.55
    const planeSpeed=Math.max(1,Math.hypot(a.vx,a.vz))
    const horizon=3.8+unit(-a.vy/150)*1.4
    const downhill=a.vy< -145&&a.y-ground(a.x,a.z,a.map)<1230+Math.abs(a.bank)*104
    if(downhill)p.recoverUntil=now+32
    for(let k=.3;k<horizon;k+=.32){
      const y=a.y+a.vy*k+.5*pull*Math.max(0,k-roll)**2
      const x=a.x+a.vx*k,z=a.z+a.vz*k
      const drift=clamp((k-1)*37,0,120)/planeSpeed
      const terrain=Math.max(ground(x,z,a.map),ground(x-a.vz*drift,z+a.vx*drift,a.map),
        ground(x+a.vz*drift,z-a.vx*drift,a.map))
      if(y<terrain+reserve||obstacle(x,y,z,a.map)){p.recoverUntil=now+32;break}
    }
  }
  if((p.recoverUntil??0)<now)return false
  c.vector=0;c.cursorX=c.cursorY=undefined;c.manual=true;c.bodyAxes=false;c.bankKey=0
  c.right=clamp(angle(a.bank)*1.85-a.rollVelocity*.26)
  c.up=clamp(1.35-1.18*Math.abs(a.bank),-.18,1)
  c.thrust=a.speed>238?-.54:1;c.flaps=false;c.boost=a.speed<160&&a.boost>0;c.missile=false
  return true
}

// Resolve a near head-on or crossing conflict on the same optical clock
// as the pilot. A clear pass, a receding contact and a pure stern chase do
// not trigger this. Keep flying the escape briefly after losing the sight.
function collisionBreak(s:World,c:RaidInput){
  const a=s.p[0],p=a.drive!,now=s.tick
  if(a.lowAssist||a.returnTurn||a.returnDive||a.stalled)return false
  if((p.separateUntil??0)<now&&now%6===1){
    let earliest=1.25
    for(let i=1;i<s.p.length;i++){
      const b=s.p[i]
      if(!b.life||s.tracks[i].sight?.tick!==now-1)continue
      const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
      const u=b.vx-a.vx,v=b.vy-a.vy,w=b.vz-a.vz
      const close2=u*u+v*v+w*w
      if(close2<135*135)continue
      const time=-(x*u+y*v+z*w)/close2
      if(time<.15||time>=earliest)continue
      const miss=new Vector3(x+u*time,y+v*time,z+w*time)
      if(miss.lengthSq()>(24+23*time)**2)continue
      // Stay on the current lift side unless that would cross the contact.
      earliest=time
      const local=miss.applyQuaternion(frameOf(a).invert())
      const floor=a.y-ground(a.x,a.z,a.map)<640+Math.max(0,-a.vy)*3.35
      const roll=Math.abs(local.x)+Math.abs(local.y)<8?0:clamp(Math.atan2(-local.x,-local.y),-1.35,1.35)
      p.clearBank=floor?0:clamp(angle(a.bank-roll),-1.51,1.51)
      p.separateUntil=now+Math.min(56,Math.round(12+time*49))
    }
  }
  if((p.separateUntil??0)<now)return false
  c.vector=0;c.cursorX=c.cursorY=undefined;c.manual=true;c.bodyAxes=false;c.bankKey=0
  c.up=1;c.right=clamp(angle(a.bank-(p.clearBank??0))*2-a.rollVelocity*.22)
  c.thrust=.74;c.flaps=false;c.boost=false;c.missile=false
  return true
}
export function driveFlight(s:Raid,c:RaidInput){
  const a=s.p[0],t=a.tactics!,p=a.drive!,now=s.tick
  p.bend=0;p.kick=0;p.yaw=0
  if(p.leg==='release'&&now>=p.until)p.leg='idle'
  if(ridgeBreak(s,c)||collisionBreak(s as World,c)){
    if(t.mode){
      if(t.mode>=surgePass){p.leg='release';p.until=now+65;p.exit=now}
      t.last=t.mode;t.next=now+66;t.mode=0;t.arc=0;t.idle=0;a.vectorTime=0
    }
    return true
  }
  const request=Math.abs(c.vector??0)
  const hard=s.config.boss==='elite'
  const last=a.stage===3,solo=!hard&&s.config.team.length===1
  const healthy=!a.modules?.vector.disabled&&a.engine<.62&&!a.moduleStun
  const safe=!a.returnTurn&&!a.returnDive&&!a.lowAssist&&a.y<3900
  if(t.mode<surgePass&&request>=surgePass&&request<=lowHook&&Number.isInteger(request)&&
     now>=p.ready&&a.boost>20&&a.speed>130&&healthy&&safe&&!a.arsenal&&!a.shoulder?.locking&&
     t.mode!==13&&protectedPath(a)){
    const pass=request===surgePass
    t.mode=request;t.since=now;t.side=Math.sign(c.vector!);t.sorties++
    a.vectorMode=request;a.vectorSide=t.side
    p.spent++;p.leg='load';p.committed=0
    // Make one commitment on the opening pass. Save the shorter cycles
    // for the last act, when there is less time to rebuild the reserve.
    p.ready=now+(pass?(hard?298:solo?583:462):(hard?(last?456:542):last?643:solo?865:752))
    if(a.run){
      if(a.run.since===now-1)s.events=s.events.filter(e=>e.actor!==0||e.type!=='maneuver'||e.tick!==now)
      delete a.run;a.nextRun=now+(pass?134:242)
    }
    s.events.push({type:'maneuver',tick:now,actor:0,target:s.target[0],detail:names[request-surgePass]})
  }
  if(t.mode<surgePass)return false
  const k=now-t.since,side=t.side,pass=t.mode===surgePass
  const duration=pass?117:244
  const end=()=>{
    p.leg='release';p.until=now+(pass?hard?47:82:hard?75:solo?144:112);p.exit=now
    p.bend=0;p.kick=0;p.yaw=0
    t.last=t.mode;t.mode=0;t.arc=0;t.idle=0;t.next=p.until
    a.vectorTime=0;a.vectorBurn=0;t.extraMoment=0;t.pitchDemand=0
    return true
  }
  if(!healthy||!safe||k>=duration||a.speed<90||a.boost<=0||k%6===0&&!protectedPath(a))return end()
  const id=s.target[0],b=s.p[id]
  const sight=b.life&&(s as World).tracks[id].sight?.tick===now-1
  const mark=sight?bearing(a,sightForGun(a,b,id,now-1),p.committed?.092:.13):undefined
  const off=mark?Math.acos(clamp(-mark.z)):Math.PI
  const align=mark?Math.atan2(mark.x,mark.y):0
  const scale=(1-a.engine*.9)*(1-.54*a.tail)*(1-.27*a.wing)*unit((a.speed-81)/53)
  const prime=preload(pass,hard)
  const spool=unit((k-prime+1)/10)
  a.vectorTime=duration-k
  c.cursorX=c.cursorY=undefined;c.manual=true;c.bodyAxes=false;c.bankKey=0;c.rudder=0
  c.thrust=1;c.boost=a.boost>0&&(pass||k<(hard?26:97)||a.speed<123);c.flaps=false
  const roll=(err:number)=>{c.right=clamp(err*2.05-a.rollVelocity*.21)}
  const bank=(angleWanted:number)=>roll(angle(a.bank-angleWanted))
  const vector=(mix:number,command:number,lift:number,kick:number)=>{
    const power=mix*scale
    a.vectorBurn=power;t.pitchDemand=command
    const restore=p.committed?Math.max(0,1.45*Math.sin(a.alpha)+.22*a.pitchVelocity-1.08)*14:0
    t.extraMoment=power*clamp((command-a.pitchVelocity)*8.3+restore,-14,19)
    p.bend=lift*power*(last?1.14:a.stage===1?.92:1);p.kick=kick*power
    // Above corner speed, redirect the available flow rather than
    // burning both the main reheat and the turning circuit together.
    a.boost=Math.max(0,a.boost-power*(pass?.184:hard?.14:.094))
    if(power>0)a.boostWait=120
  }
  const bankGoal=t.mode===highHook?.49:t.mode===lowHook?1.96:pass?1.16:1.43
  const margin=a.y-ground(a.x,a.z,a.map)
  const rescue=margin<367+Math.max(0,-a.vy)*3.36||a.vy< -129&&margin<1520
  if(k<prime){
    c.up=clamp(1.14-.44*Math.abs(angle(a.bank+side*bankGoal)),.22,1)
    bank(-side*(rescue?.66:bankGoal))
    return true
  }
  if(k===prime)p.ignition=now
  p.leg='burn'
  const level=clamp((a.vy+6)/138,-.37,.39)
  if(pass){
    const age=k-prime
    const mix=spool*unit((61-age)/15)
    if(age<61){
      bank(-side*(rescue?.64:bankGoal+level))
      c.up=1
      vector(mix,clamp(154/a.speed+(.21-a.alpha)*1.55,-.5,1.42),63,94*unit((351-a.speed)/60))
    }else{
      c.boost=false;c.up=clamp(.86-1.45*a.pitch,.16,1)
      bank(-side*(rescue?.37:.92))
      if(off<.43||age>78)return end()
    }
    return true
  }
  // First move the flight path clear. Then let the nose rotate ahead
  // of the velocity toward a sighted crossing, without snapping either.
  const age=k-prime
  const target=mark&&age>24&&off<2.88
  if(rescue)bank(-side*.61)
  else if(target&&off>.21)roll(align)
  else if(target)roll(0)
  else if(t.mode===highHook&&age>12)roll(0)
  else bank(-side*(bankGoal+level))
  const crossing=target&&Math.abs(align)<.65
  const pressure=spool*unit((204-age)/31)
  const snap=crossing&&age>(hard?37:52)&&off<(hard?2.64:2.23)&&a.speed<(hard?282:264)&&!rescue
  if(snap&&!p.committed)p.committed=now
  const point=!!p.committed
  let pitch=clamp(184/a.speed+(.29-a.alpha)*2.2,-.8,1.58)
  if(point&&mark){
    p.leg='point'
    pitch=clamp(Math.atan2(mark.y,-mark.z)*5.8,-2.43,3.3)
    p.yaw=pressure*scale*(hard?1:.62)*clamp((clamp(mark.x*7,-.65,.65)-a.yawVelocity)*12,-9,9)
    pitch=Math.min(pitch,clamp((2.31-a.alpha)*5+.55,.21,3.3))
    if(a.alpha<-.19)pitch=Math.max(pitch,.16)
  }
  if(rescue){pitch=clamp(181/a.speed+(.29-a.alpha)*3,-1.4,1.5);p.yaw=0}
  const brake=point?unit(1.5-off*2)*unit((.76-a.alpha)*2):0
  const pull=!rescue&&target?clamp(Math.cos(align)*1.45,.14,1):1
  c.up=point?clamp(pitch*1.72,-.51,1):pull
  const impulse=unit((a.alpha-.38)*1.8)
  vector(pressure,pitch,(98+81*impulse)*Math.max(impulse,pull)*(1-brake),point?15:14)
  if(age>197||a.speed<101||point&&(off<.11&&Math.abs(a.pitchVelocity)<.84&&Math.abs(a.alpha)<.34||now-p.committed>(hard?108:77)))return end()
  return true
}
