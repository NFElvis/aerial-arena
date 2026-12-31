import {sightForGun} from './talon.ts'
import {Vector3} from 'three'
import {ahead,angle,clamp,position} from '../core.ts'
import {frameOf} from '../projectiles.ts'
import {X01_Muzzle} from './aceModel01Layout.ts'
import {ground,obstacle} from '../terrain.ts'
import type {World} from './physicsPilot.ts'
import type {RaidInput,RaidPlane,RaidSense} from './types.ts'

export const surgePass=15,hook=16,highHook=17,lowHook=18
const unit=(x:number)=>clamp(x,0,1)
const velocity=(p:RaidPlane)=>new Vector3(p.vx,p.vy,p.vz)

// A contact contains only present optical observations. Neither pilot ID,
// weapon selection, inputs nor an airborne projectile's future path is used.
function contacts(s:World){
  const a=s.p[0],at=position(a),v=velocity(a)
  return s.p.flatMap((p,i)=>{
    if(!i||!p.life||s.tracks[i].sight?.tick!==s.tick)return []
    const x=position(p),w=velocity(p),axis=ahead(p)
    const ray=x.clone().sub(at),d=Math.max(1,ray.length())
    ray.divideScalar(d)
    const seen=s.phase?.pursuit?.motion?.[i]
    const acceleration=seen?.at===s.tick?new Vector3(seen.ax,seen.ay,seen.az):new Vector3()
    return [{x,w,axis,acceleration,d,closing:ray.dot(v)-ray.dot(w),facing:-axis.dot(ray),aspect:ahead(a).dot(ray)}]
  })
}
type Contact=ReturnType<typeof contacts>[number]

// Compare exits in velocity coordinates. Sample the bank delay, the loaded
// arc and an opportunity to point inside the turn. Acceleration estimates
// decay over the horizon. Predictions rank paths only, never set the pose.
export function escapeArc(s:World,pass:boolean,planes:Contact[]){
  const a=s.p[0],at=position(a),f=velocity(a).normalize()
  const right=new Vector3(-a.vz,0,a.vx).normalize(),up=right.clone().cross(f)
  const speed=a.speed
  let best=-Infinity,result=0
  const edge=at.lengthSq()-a.y*a.y
  const lane=a.style<.5?-1:1
  for(const side of [-1,1])for(const bank of (pass?[1.16]:[1.43,.52,1.96])){
    if(bank>1.75&&(a.y<1090||a.vy< -42)||bank<.85&&(a.y>2770||a.vy>76))continue
    const delay=.15+Math.min(.87,Math.abs(angle(a.bank+bank*side))/3.75)
    const lift=right.clone().multiplyScalar(side*Math.sin(bank)).addScaledVector(up,Math.cos(bank))
    const rate=pass?.74:Math.min(1.29,204/speed)
    const arc=(speed+(pass?20:-8))/rate
    let score=(lane===side?.06:0)-delay*.82-(bank<.85?.52:bank>1.75?.16:0)
    let shot=0,unsafe=false
    for(const t of pass?[.9,1.65,2.55]:[.95,1.65,2.45,3.35]){
      const turn=clamp(t-delay,0,pass?.92:2.4)
      const yaw=rate*turn
      const axis=f.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(lift,Math.sin(yaw))
      const end=at.clone().addScaledVector(f,speed*Math.min(t,delay)+arc*Math.sin(yaw))
        .addScaledVector(lift,arc*(1-Math.cos(yaw))).addScaledVector(axis,Math.max(0,t-delay-turn)*(speed+(pass?45:-22)))
      const clearance=end.y-ground(end.x,end.z,a.map)
      const outside=end.x*end.x+end.z*end.z
      if(clearance<186+Math.max(0,-axis.y)*speed*.78||end.y>3850||obstacle(end.x,end.y,end.z,a.map)){
        unsafe=true;break
      }
      if(outside>edge&&outside>64000000)score-=1.3
      let danger=0
      for(const b of planes){
        const ray=b.x.clone().addScaledVector(b.w,t).addScaledVector(b.acceleration,Math.min(1,t*t*.44)).sub(end)
        const dist=ray.length()
        if(dist<98)score-=2.4
        ray.normalize()
        const nose=b.axis.clone().addScaledVector(b.acceleration,Math.min(.77,t)/Math.max(90,b.w.length())).normalize()
        const reachable=unit((1680-dist)/880)
        const risk=unit((-nose.dot(ray)-.57)*2.32)*reachable
        danger+=risk*risk
        const aim=axis.dot(ray)
        const look=unit((aim+.15)/1.15)*unit((2110-dist)/1200)*unit((dist-61)/180)
        if(t>1.1)shot=Math.max(shot,look*(1-risk*.35))
      }
      score-=danger*(t<1.3?1.3:.87)
    }
    if(unsafe)continue
    score+=shot*(pass?.84:2.1)
    if(score>best){
      best=score
      result=side*(pass?surgePass:bank<.85?highHook:bank>1.75?lowHook:hook)
    }
  }
  return result
}

export function counterPilot(s:World,o:RaidSense,c:RaidInput){
  const a=s.p[0],t=a.tactics!,drive=a.drive!,now=s.tick
  const hard=s.config.boss==='elite'
  const eta=o.incomingTime??Infinity
  if(eta<(a.modules?.radar.disabled?.36:hard?.79:.71)&&a.flares&&!a.flareCD)c.flare=true
  if(t.mode>=surgePass){
    if(o.visible&&o.target.range>72&&o.target.range<1210&&!a.reload&&!a.modules?.control.disabled){
      const b=sightForGun(a,o.other,o.targetId,s.tick),d=o.target.range,frame=frameOf(a)
      const offset=new Vector3(...X01_Muzzle).applyQuaternion(frame)
      const origin=new Vector3(b.x,b.y,b.z).sub(a).sub(offset)
      const relative=new Vector3(b.vx-a.vx,b.vy-a.vy,b.vz-a.vz)
      const speed=a.talon&&a.talon.ready<=now+4?1830:1410
      const aim=origin.clone().addScaledVector(relative,d/speed+.043).applyQuaternion(frame.invert())
      c.fire=aim.z<0&&Math.hypot(aim.x,aim.y-(-aim.z)*a.pitchVelocity*.043)<.045*d+6
    }
    return c
  }
  // Do not announce an unpowered slice while waiting for the nozzles.
  if(Math.abs(c.vector??0)===14)c.vector=0
  if(!o.visible||a.lowAssist||a.returnTurn||a.returnDive||o.obstacleAhead||o.edge<880||
    a.stalled||a.y>3520||o.clearance<245||a.y-o.terrainAhead<205+Math.max(0,-a.vy)*1.4)return c
  const d=o.target.range,off=Math.hypot(o.target.right*Math.cos(a.pitch),o.target.up)
  // After the first twenty seconds of the last act, hold a close firing
  // line through the exit if it is still in reach. A crossing that leaves
  // the cone, low airspeed or terrain still forces the ordinary break.
  const press=!hard&&a.stage===3&&now-(s.phase?.since??now)>=1200
  // Use the unloading interval to regain airspeed and roll out. Lifting
  // a damaged, slow or steeply descending jet takes priority over a shot.
  if(drive.leg==='release'&&!t.mode&&eta>.84&&
     (a.vy< -91||a.speed<140||Math.abs(a.alpha)>.6||!hard&&t.last!==surgePass&&off>(press?.79:.25))){
    const recover=a.vy< -52||o.clearance<525
    const bank=recover?0:t.side*.48
    return {...c,cursorX:undefined,cursorY:undefined,manual:true,right:clamp(angle(a.bank+bank)*1.9-a.rollVelocity*.23),
      up:recover?1:clamp(.33-1.5*a.alpha-.54*a.pitch),thrust:1,boost:a.speed<186&&a.boost>0,vector:0}
  }
  if(!hard&&(!press||off>.65)&&drive.swept&&!t.mode&&!a.arsenal&&eta>1.1&&a.speed>125&&d<1270&&
     o.clearance>371&&a.y-o.terrainAhead>435&&a.y<3150){
    // On the training line, climb out of a short pass and return at an
    // angle instead of camping behind the slower jet. There is no weapon
    // lockout. A second contact and a crossing shot remain fair game.
    const dt=now-drive.swept
    const solo=s.config.team.length===1
    if(dt<(solo?143:86)&&off<1.17&&!(s.phase?.six&&s.phase.six.id!==o.targetId)){
      const side=Math.abs(a.bank)>.48?-Math.sign(a.bank):t.side||1
      const pull=a.y<2150?.49:-.23
      return {...c,vector:0,cursorX:undefined,cursorY:undefined,manual:false,bankKey:0,flaps:false,
        right:side*(dt<40?.67:.27),up:clamp(pull-a.pitch*1.6),thrust:1,boost:a.speed<193&&a.boost>50}
    }
  }
  const first=a.stage===1&&s.phase?.merge===undefined
  const clear=!a.modules?.vector.disabled&&a.engine<.62&&!a.moduleStun&&!a.arsenal&&!a.shoulder?.locking&&
    a.speed>136&&a.speed<365&&a.boost>31&&Math.abs(a.pitch)<1.13&&(!a.vent||now-(a.ventStart??now)>90)
  const ready=clear&&now>=drive.ready&&(!t.mode||t.mode!==13&&now-t.since>34&&Math.abs(a.alpha)<.47)
  if(Math.abs(c.vector??0)===13||t.mode===13||t.last===13&&now-t.since<260)return c
  const tail=s.phase?.six
  if(tail&&now-tail.since<12&&tail.range<410&&tail.closing>42&&tail.aim>.966&&a.speed<224)return c
  if(first&&!t.mode&&!drive.spent&&d>1750&&off<1.09){
    // A small initial displacement lets the intercept cross one lane
    // before the other. Reverse across it when committing to the break.
    const side=a.style<.5?-1:1
    c={...c,thrust:1,boost:a.speed<228&&a.boost>53,flaps:false,vector:0,
      cursorX:undefined,cursorY:undefined,right:clamp((o.target.right+side*(hard?.32:.22))*1.94),
      up:clamp(.17-a.pitch*1.5+(a.y<880?.12:0),-.49,.62)}
  }
  if(!ready){
    if(!t.mode&&!a.modules?.vector.disabled&&a.boost<(hard?57:47)&&a.speed>154&&eta>1)c.boost=false
    return c
  }
  const planes=contacts(s)
  if(!planes.length)return c
  const front=planes.some(b=>b.aspect>.97&&b.d<1320&&b.d>120&&b.closing<1.2*b.d)
  const chase=planes.some(b=>b.d<1230&&b.facing>.81&&b.aspect<.48)
  const flank=planes.some(b=>b.d<1580&&b.aspect<.76&&b.facing>.93&&b.closing>12)
  const crossing=planes.some(b=>b.d<1050&&b.aspect<.53&&b.closing< -25)
  const intercept=first&&!drive.spent&&off<1.21&&d>940&&
    (eta<(hard?1.66:1.53)||d<1590&&planes.some(b=>b.facing>.85&&b.closing>160))
  const danger=eta<1.3&&a.speed>150&&!front&&d>1060
  const bracket=planes.filter(b=>b.facing>.935&&b.d<1150).length>=2
  const pass=intercept||danger&&!chase&&!flank||!front&&bracket&&a.speed<248&&a.boost<49
  const pull=!front&&!pass&&(chase||flank||crossing&&off>1.05||off>1.67&&d<1600&&
    (Math.abs(t.arc)>1.9||a.run?.leg==='reverse'||a.stage===3))
  if(!pull&&!pass||pull&&a.boost<34)return c
  if(a.run?.leg==='attack'&&off<.83||a.run?.leg==='extend'&&!chase&&!flank)return c
  if(pull&&a.speed>324&&!chase)return c
  const vector=escapeArc(s,pass,planes)
  if(!vector)return c
  return {...c,vector,flaps:false,boost:true,thrust:1,fire:false,missile:false}
}
