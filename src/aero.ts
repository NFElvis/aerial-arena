// Game flight model. Axes are those of the renderer: right, up, nose = -Z.
// The instructor requests rates and loads. Only forces change velocity.
import {Euler,Quaternion,Vector3} from 'three'
import type {Plane} from './core.ts'
import {fleet} from './fleet.ts'
import {airframes,densityRatio,soundSpeed,surfaceMoment} from './airdata.ts'
import {bendVelocity,exportPose,rotateBody} from './rigidBody.ts'
import {thrustFraction,wingBias} from './damage.ts'
import {moveFlaps} from './flaps.ts'
import {hasPod,heavyCount,rollFactor} from './payload.ts'

// The offline flight bench also replays older input calibrations. These
// settings belong to the controller, independent of the aircraft force table.
export const pointerFilter={skyOnly:true,smoothing:.036,tracking:.16,pan:.12}

const g=9.80665,rad=Math.PI/180
const clip=(v:number,lo=-1,hi=1)=>Math.max(lo,Math.min(hi,v))
const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v))
function smooth(x:number){
  const f=clip(x,0,1)
  return f*f*(3-2*f)
}

// Flat values deliberately go into each Match snapshot, including the angular
// momentum, stall latch, roll request and load history needed at takeover.
export const aeroRest={
  realistic:false,alpha:0,beta:0,normalG:1,rollVelocity:0,pitchVelocity:0,yawVelocity:0,
  flaps:false,flapPosition:0,
  stalled:false,rollRemaining:0,axialRoll:0,turnArc:0,straightTime:0,recentTurn:0,
  // Null follows the public turn history. After a completed break, count
  // only new curvature until both histories naturally expire together.
  postBreakArc:null as number|null,
  surfaceRoll:0,surfacePitch:0,surfaceYaw:0,lowEnergy:false,pedal:0,directAge:1,
  cursorArc:0,cursorDrop:0,cursorSweep:0,cursorPass:0,cursorDiagonal:0,
  cursorVX:0,cursorVY:0,cursorRun:0,cursorIdle:0,cursorBrake:0
}
export type AeroState=typeof aeroRest
type Request={right:number,up:number,direct:boolean,level:boolean,bank:number,rudder:number,flip:number,
  cursorLimit?:number,skyTarget:boolean,drop:number,sweep:number,flaps?:boolean}
const liftSlope=4.85,liftAtZero=.12,critical=16*rad
const incidenceGain=6.7,yawDamping=6.2,rudderRate=.48,sideSlope=1.9
function controlTravel(a:Plane){
  return a.jet==='falcon'&&a.mouseAim?1+.23*smooth((a.speed-180)/80):1
}
function loading(a:Plane){
  const s=airframes[a.jet]
  return s.mass/(s.area*(1-.31*a.wing))
}
function pressurePerMass(a:Plane,v:number){
  return .6125*densityRatio(a.y)*v*v/loading(a)
}
// Both the instructor and force integration use the same changing wing.
// Damage can still deprive the player of a usable inner surface.
const flapLift=(a:Plane)=>a.flapPosition*(1-.64*a.wing)
export function stallSpeed(a:Plane){
  const flap=flapLift(a)
  return Math.sqrt(g*loading(a)/(.6125*densityRatio(a.y)*(liftAtZero+.12*flap+(liftSlope+.6*flap)*critical)))
}
function trimAngle(a:Plane,v:number){
  const flap=flapLift(a)
  return clip((g/Math.max(1,pressurePerMass(a,v))-liftAtZero-.12*flap)/(liftSlope+.6*flap),-.08,critical)
}
export function trimStart(a:Plane){
  a.realistic=true
  a.lowEnergy=a.speed<132
  a.pitch=a.alpha=trimAngle(a,a.speed)
  a.vx=-Math.sin(a.yaw)*a.speed
  a.vz=-Math.cos(a.yaw)*a.speed
  a.vy=0
}

// The pointer sets a direction, not a stick deflection. Keep the bank
// request until the velocity catches up. Only a virtual stick needs a lead
// here: applying it twice used to drop lift while the nose was still short.
export function aimRequest(a:Plane,x:number,y:number,pointer=false){
  const v=Math.max(40,a.speed)
  const course=Math.atan2(-a.vx,-a.vz)
  const slope=Math.atan2(a.vy,Math.hypot(a.vx,a.vz))
  const lateral=wrap(course-a.yaw+x)*Math.max(.24,Math.cos(slope))
  const horizon=Math.cos(slope)
  const turn=-Math.sin(a.bank)*a.normalG*g/v
  const climb=(Math.cos(a.bank)*a.normalG-horizon)*g/v
  const vertical=a.pitch+y-slope-trimAngle(a,v)*Math.cos(a.bank)
  const lead=.23+.08*Math.abs(Math.sin(a.bank))
  const error=pointer?lateral:lateral-turn*lead
  // Request very little bank near the cursor. The pilot can feed in rudder
  // immediately, then use progressively more wing as the destination moves
  // farther across the screen. Program pilots already supply a limited stick.
  const mix=pointer
    ?.007+.993*smooth((Math.abs(lateral)-.035)/.415)*(185/v)**.55
    :.078+.922*smooth((Math.abs(lateral)-.033)/.20)
  const effort=error*v*mix/(g*2.35)
  const pitchGain=Math.min(pressurePerMass(a,v)*liftSlope/g,3.5*v/g)
  const lift=(vertical-.125*climb)*pitchGain
  return {right:clip(effort),up:clip(lift/(lift>0?8.3:4.75)),
    cursorX:x,cursorY:y}
}

export function maxRollRate(a:Plane,full=false){
  // Full aileron travel is available to manual and sky-cursor controls.
  // Automatic rolls, the stick and terrain planning share the same cruise
  // rate. Changing a mouse response must not alter a scripted pilot's timing.
  const extra=full&&a.jet==='falcon'?smooth((a.speed-110)/65)*(1+.18*smooth((a.speed-205)/60)-.2*smooth((a.speed-300)/75)):0
  const rate=2.32+.54*extra
  return rate*airframes[a.jet].roll**.66*((a.gun==='pod'||hasPod(a.pack))?.90:1)*rollFactor(a.stock)*(1-.46*a.wing)
}

export function loadEnvelope(a:Plane){
  const spec=airframes[a.jet]
  const sprint=spec.extraLoad*smooth((a.speed-201)/129)
  const fast=a.jet==='falcon'?smooth((a.speed-204)/65):0
  const structure=(1-.32*a.wing)*(1-.22*a.tail)*(1-.28*a.hull)
  return {
    limit:(spec.baseLoad+.8*(spec.pitch-1)+sprint+1.55*fast+1.15*flapLift(a))*(1-spec.loadFade*a.sustained)*structure,
    negative:-(3.75+1.15*fast)*(1-.12*a.sustained)*structure
  }
}

// Follow the pilot's path underneath the nose. Positive x is on the side
// of the lowered wing and positive dx is an inward movement of the mouse.
// A stationary ring drifting across the nose cannot start a pass.
function lowerSweep(a:Plane,c:Request,normal:number){
  const sign=-Math.sign(a.bank),flat=Math.max(.24,Math.cos(a.pitch))
  const x=sign*a.lookX*flat,depth=-a.lookY,dx=-sign*c.sweep*flat
  const projected=Math.abs(a.bank)+sign*.22*a.rollVelocity
  // Keep a separate deep downstroke in charge. Count angular travel, not
  // events, and require both ends of the stroke to be below the nose.
  const banked=sign!==0&&projected>.28&&a.cursorDrop<.2
  const previous=Math.max(0,sign*a.cursorSweep)
  let distance=previous
  // Start well below centre. Once a sweep is under way the nose may catch
  // up before a slow drag gets to the other side. Keep the same release
  // margin as the pass itself, even if the mouse reports less frequently.
  const margin=previous>.007 ? .012 : .055
  const inward=banked&&dx>1e-6&&Math.min(depth,depth-c.drop)>margin&&
    (previous>0||x+dx>-.012)&&Math.abs(c.drop)<.75*dx+.001
  if(inward)distance=Math.min(.5,distance+dx)
  else if(!banked||depth<.012||dx<-.008)distance=0
  else if(a.cursorIdle>.035||Math.abs(c.drop)>Math.abs(dx)+.004)distance*=.56
  a.cursorSweep=distance<1e-5?0:sign*distance

  // Remember the side only after the pilot crosses. The bank sign changes
  // at inverted, handing the rest of the turn back to ordinary tracking.
  // Allow the nose to catch the ring a little ahead of the wing. Ignore
  // roundoff in a stationary target, but a real drag back cancels the pass.
  const finishing=projected>2.14&&depth>-.02&&Math.abs(c.drop)<.01
  const returning=dx < -1e-6&&x>-.01
  const continuing=sign!==0&&sign===a.cursorPass&&!returning&&(depth>.012||finishing)
  const crossed=inward&&distance>=.031&&x<-.011
  a.cursorPass=continuing||crossed?sign:0
  if(a.cursorPass){
    a.cursorDrop=a.cursorArc=0
    const angle=Math.PI/2+Math.atan2(Math.max(.01,depth),Math.min(-.018,x))
    return {target:sign*angle,arc:1}
  }
  // Approaching six o'clock can maintain the bank, never command a flip.
  // Give an ongoing sweep a short lead. A single correction gets none.
  const lead=inward?3*Math.min(dx,previous):0
  if(distance+lead>.009&&depth>.02){
    const center=smooth((.96-x/depth)/.43)
    const arc=smooth((distance+lead-.009)/.017)*center
    if(arc)return {target:normal+(sign*(2.27+.3*center)-normal)*arc,arc}
  }
  return null
}

// A downward drag while already banked can carry a turn through inverted.
// Snapshots retain downward travel and the mean signed bank during that travel.
function cursorBank(a:Plane,side:number,cosPath:number,c:Request){
  const heading=wrap(Math.atan2(-a.vx,-a.vz)-a.yaw+a.lookX)
  const horizontal=Math.abs(heading)*Math.max(.24,cosPath)
  const slope=Math.asin(clip(a.vy/Math.max(55,a.speed)))
  const vertical=a.pitch+a.lookY-slope-trimAngle(a,Math.max(55,a.speed))
  const down=Math.max(0,-vertical)
  const falcon=a.jet==='falcon'
  const tilt=clip(Math.atan2(vertical,horizontal),falcon?-1.02:-.49,1.35)
  const nominal=Math.atan2(Math.abs(side),1)-smooth((horizontal-.055)/.2)*tilt
  const reach=Math.hypot(horizontal,vertical)
  const room=Math.asin(.041/Math.max(.041,reach))
  const ratio=horizontal/Math.max(.001,down)
  const diagonal=smooth((ratio-.38)/.52)
  const lead=falcon?1-.82*smooth((down-.075)/.085):1
  const hold=(Math.PI/2-tilt-room*lead)*smooth((reach-.063)/.104)*diagonal*smooth((horizontal-.038)/.065)
  const fine=falcon?.48+.52*smooth((reach-.07)/.115):1
  // On a single steep diagonal the lateral error can shrink before the
  // descent has developed. Keep both axes involved through that interval.
  // Fade out at a straight push, a shallow turn or a separate downstroke.
  const steep=c.skyTarget&&falcon
    ? .9*smooth((down-.08)/.1)*smooth((ratio-.25)/.21)*(1-smooth((ratio-.6)/.55))*(1-smooth(a.cursorDrop/.04))
    : 0
  const rollIn=smooth((horizontal-.05)/.115)*steep
  const nominalBank=rollIn?Math.max(nominal,hold,(Math.PI/2-tilt)*rollIn):Math.max(nominal,hold)
  const normalBank=(ceiling:number)=>Math.sign(side)*Math.min(ceiling,nominalBank)*smooth((horizontal-.12*down)/.084)*fine
  const base=normalBank(falcon?2.38:1.93)
  const pass=c.skyTarget&&lowerSweep(a,c,base)
  if(pass){a.cursorDiagonal=0;return {...pass,down}}
  if(!falcon||(!c.skyTarget&&pointerFilter.skyOnly))return {target:base,arc:0,down}

  // A second downward stroke can be slightly off-axis. Its effect should
  // depend on its direction, not how many samples a mouse reported.
  const wing=-a.bank
  const stroke=Math.max(0,c.drop-1e-8)
  const verticalShare=1-smooth((Math.abs(c.sweep)/Math.max(.0001,stroke)-.09)/.28)
  const drop=smooth(Math.abs(wing)/.15)*stroke*verticalShare
  // Account for an unfinished roll only while it is carrying us toward
  // an outstanding lateral demand. A small nudge or a returning wing
  // should not turn a straight dive into a half-roll.
  const sideOfRoll=Math.sign(wing)
  const incoming=Math.max(0,sideOfRoll*a.rollVelocity)
  const leaning=Math.abs(wing)+.34*incoming*smooth((sideOfRoll*a.lookX-.08)/.14)
  const weight=sideOfRoll*clip((leaning-.36)/.94,0,1)
  const holdDown=smooth((down-.018)/.033)*smooth((.045-a.lookY)/.055)
  // At 60 Hz forget old travel rapidly as the nose catches up. Average by
  // angular distance so a pause does not change which side the user chose.
  const past=a.cursorDrop*(.91+.0895*holdDown)
  const travel=past+drop
  if(drop)a.cursorArc+=(weight-a.cursorArc)*(drop/travel)
  else if(past<1e-6)a.cursorArc=0
  a.cursorDrop=travel<1e-6?0:Math.min(.6,travel)
  // A second vertical stroke limits bank during the transition. If the
  // pilot then asks for a deep diagonal, let both axes contribute again.
  // Keep a committed roll separate from this ordinary diagonal request.
  const wide=smooth((horizontal-.46)/.18)
  const committed=Math.abs(a.cursorArc)*smooth((a.cursorDrop-.29)/.17)
  const diagonalPull=smooth((down-.31)/.125)*smooth((horizontal-.11)/.21)*(1-committed)
  const ceiling=2.38-(.96-Math.max(.45*wide,.63*diagonalPull))*smooth((a.cursorDrop-.025)/.036)
  let normal=normalBank(ceiling)
  // The horizontal flight-path error can vanish halfway down a diagonal.
  // Remember the side chosen on entry, then release on *nose* closure.
  // Never arm from a vertical push, a second stroke or a tiny correction.
  const lateralAim=a.lookX*Math.max(.24,Math.cos(a.pitch))
  const depth=-a.lookY
  const direction=Math.sign(lateralAim)
  const slopeRatio=Math.abs(lateralAim)/Math.max(.001,depth)
  const enter=smooth((depth-.098)/.071)*smooth((Math.abs(lateralAim)-.052)/.046)*
    smooth((slopeRatio-.26)/.16)*(1-smooth((slopeRatio-.76)/.39))
  if(!c.skyTarget||a.cursorDrop>.025||depth<.012||a.cursorDiagonal*lateralAim<0||
    c.drop<-.009||direction*c.sweep<-.012||a.directAge<.3)a.cursorDiagonal=0
  else a.cursorDiagonal=direction*Math.max(enter,Math.abs(a.cursorDiagonal))
  if(a.cursorDiagonal){
    const retain=Math.abs(a.cursorDiagonal)*smooth((depth-.018)/.065)*smooth((slopeRatio-.06)/.22)
    const angle=Math.min(2.36+.13*smooth((.48-slopeRatio)/.16),Math.PI/2+Math.atan2(depth,Math.abs(lateralAim)))
    normal+=direction*retain*Math.max(0,angle-direction*normal)
  }
  // A sustained fast pull gets up to four ticks of lead. A single sample
  // and small corrections get none. Only the bank changes, never the aim.
  const preview=4*clip(drop-.025,0,.04)*smooth(past/.08)
  // Once the pointer has stopped and lateral aim is caught up, unwind a
  // partial roll instead of waiting for a long dive to reach its pitch.
  // Fade the signed memory itself so a new input cannot revive an old roll.
  if(a.cursorDrop>.29&&a.cursorIdle>1.28)
    a.cursorArc*=1-.16*smooth((a.cursorIdle-1.28)/.4)*(1-smooth(Math.abs(a.lookX)/.07))
  const dir=Math.sign(a.cursorArc)
  const mix=Math.abs(a.cursorArc)*smooth((a.cursorDrop+preview-.29)/.17)
  if(!mix)return {target:normal,arc:0,down,rollIn}
  const across=dir*heading*Math.max(.24,cosPath)
  const lateral=.32*across+.68*dir*a.lookX*Math.max(.24,Math.cos(a.pitch))
  // After crossing inverted, describe the goal on the side the wing
  // entered. Otherwise the ordinary upright controller sees a whole
  // extra revolution as soon as the bank falls back below 126 degrees.
  const reversed=dir*a.lookX<-.06&&dir*normal<0
  const crossed=lateral<0&&(wing*dir<0||reversed)
  const arc=dir*(Math.PI/2+Math.atan2(down,lateral)-(crossed?2*Math.PI:0))
  return {target:normal+(arc-normal)*mix,arc:mix,down}
}

// Estimate only sustained motion of the pointer on the sky. Zero deltas
// between input frames count in the average. A flick, a stop or taking
// the stick cancels the lead without moving the stored destination.
function trackPointer(a:Plane,c:Request|null,dt:number){
  const d=c?Math.hypot(c.sweep,c.drop):0
  a.cursorBrake=d<.00001&&c?Math.max(0,a.cursorBrake-dt):0
  const idleCap=c&&a.jet==='falcon'?2:.05
  a.cursorIdle=d<.00001?Math.min(idleCap,a.cursorIdle+dt):0
  if(a.cursorRun>.12&&a.cursorIdle>.024&&a.cursorIdle<.04)a.cursorBrake=.1
  if(!c||a.jet!=='falcon'||d>.026||a.cursorIdle>.04){
    a.cursorVX=a.cursorVY=a.cursorRun=0
    return
  }
  const mix=1-Math.exp(-dt/pointerFilter.smoothing)
  a.cursorVX+=(c.sweep/dt-a.cursorVX)*mix
  a.cursorVY+=(-c.drop/dt-a.cursorVY)*mix
  a.cursorRun=Math.min(.24,a.cursorRun+dt)
}

// Rotate the nose error into body axes. With the right wing down, screen
// right requires pitch and screen down requires yaw. Estimate the rates
// already present from the path, incidence and roll, then ask the regular
// aerodynamic model for the remaining effort. No pose or velocity edits.
function cursorDemand(a:Plane,side:number,bank:number,upright:number,cosPath:number,
                      limit:number,negative:number,c:Request){
  const {target,arc,down,rollIn=0}=cursorBank(a,side,cosPath,c)
  const authority=c.cursorLimit??1
  const v=Math.max(55,a.speed),pressure=pressurePerMass(a,v)
  const speed=Math.hypot(a.cursorVX,a.cursorVY)
  // A small, sustained correction can track a little farther ahead. Fade
  // back to the normal 120 ms for a fast pan, keeping the same angle cap.
  const horizon=pointerFilter.tracking+(pointerFilter.pan-pointerFilter.tracking)*smooth((speed-.12)/.08)
  const lead=(1-arc)*smooth((a.cursorRun-.075)/.115)*Math.min(horizon,.04/Math.max(.001,speed))
  const x=(a.lookX+lead*a.cursorVX)*Math.max(.24,Math.cos(a.pitch)),y=a.lookY+lead*a.cursorVY
  // Catch the residual body rotation after a sustained drag stops.
  // A single blank step is common at 30 fps and needs no correction.
  // On returning from body axes there can still be substantial pitch and
  // yaw rates. Dampen those measured rates, never the new mouse travel.
  const settle=.14*smooth((.32-a.directAge)/.22)
  const arrest=Math.max(settle,.16*smooth(a.cursorBrake/.08)*smooth((.115-Math.hypot(x,y))/.07))
  const pitchError=x*bank+y*upright-arrest*a.pitchVelocity
  const yawError=x*upright-y*bank-arrest*a.yawVelocity
  const base=cosPath*upright
  const pitchRate=(a.normalG-base)*g/v+a.rollVelocity*a.beta
  const yawRate=(-sideSlope*a.beta*pressure+bank*cosPath*g)/v+yawDamping*a.beta+a.rollVelocity*a.alpha
  const ratePerG=incidenceGain*g/(pressure*liftSlope)
  const neutral=(liftAtZero+liftSlope*a.alpha)*pressure/g

  // Let the limiting axis pace the other one. Keep some movement when
  // momentum briefly opposes the command. A centred axis needs no budget.
  // Pushing hard while the wing is rotating under the ring would reverse
  // the pitch response halfway through the turn. Leave room for the roll.
  const unloadPush=rollIn*smooth((upright-.22)/.6)
  const minG=a.cursorPass?-1:negative*(1-unloadPush)
  const high=base+(limit-base)*authority,low=base+(minG-base)*authority
  const pitchLimit=pitchRate+ratePerG*((pitchError>0?high:low)-neutral)
  const yawAuthority=rudderRate*controlTravel(a)
  const yawLimit=yawRate+Math.sign(yawError)*yawAuthority*authority
  // Cut the old bank during an active reversal without raising the rate
  // of a sustained roll or changing the neutral stick response.
  const quick=airframes[a.jet].quickReversal
  const response=quick?1.14+.14*smooth((Math.hypot(x,y)-.035)/.10):1
  const pitchGain=Math.abs(yawError)<1e-4?4.2*response:clip(yawLimit/yawError,.38,4.2*response)
  const yawGain=Math.abs(pitchError)<1e-4?4.1*response:clip(pitchLimit/pitchError,.15,4.1*response)
  const normal=neutral+(pitchGain*pitchError-pitchRate)/ratePerG
  const rudder=clip((yawGain*yawError-yawRate)/yawAuthority,-authority,authority)

  // Unload on a reversal. As the wing comes back up, allow yaw to lead
  // and cancel its vertical component, without snapping the flight path.
  const opposing=-Math.sign(side)*bank
  // If the pilot is sweeping back rapidly, start unloading the turn
  // before the ring crosses the nose. Never extrapolate the sky target.
  const brake=quick&&target*bank>0
    ?(1-arc)*smooth((-Math.sign(bank)*c.sweep-.023)/.092)*smooth((Math.abs(bank)-.22)/.44):0
  // A manual push can leave a banked aircraft under negative load. A
  // normal mouse reversal assumes positive lift. Let the body-axis
  // controller track the new destination while that assumption recovers.
  const handoff=smooth((.92-a.directAge)/.25)
  // After a banked push the nose may already be travelling toward the
  // new ring while the path still lags behind. Ease the push sooner and
  // share the correction with the pedals as the wing comes back through.
  // Keep fine adjustments and an upward pull out of that extra unloading.
  const crossed=handoff*smooth((-a.alpha-.012)/.12)*smooth((opposing-.05)/.34)*smooth((Math.abs(x)-.038)/.085)
  const release=1-.8*handoff+crossed*(.28*smooth(1-y/.072)-.04)
  const reversal=release*Math.max(brake,(1-arc)*smooth((Math.abs(side)-.8)/2)*smooth(opposing*3))
  // As we unbank, yaw can lift the nose above the requested line.
  // Reserve enough pitch control to hold height through the crossover.
  const above=a.jet==='falcon'?smooth(-y/.017):0
  const level=smooth((upright-.6+.12*above)/.34)
  const levelRate=clip(((4.2+(a.jet==='falcon'?1.2*reversal:0))*y+bank*a.yawVelocity)/Math.max(.45,upright),-.4,.4)
  const support=clip(neutral+(levelRate-pitchRate)/ratePerG,-1-2.5*above,2.6)
  const unload=Math.max(.45,base)*(1-level)+support*level
  // Once the target has crossed the nose, share the reverse effort
  // between pitch and yaw as the wing comes through level.
  const counter=quick?
    (1-arc)*smooth((opposing-.04)/.44)*smooth((Math.abs(x)-.04)/.16):0
  // Release yaw a few ticks earlier as the returning wing approaches
  // level. The lead comes from roll already underway, never from the camera.
  const crossing=Math.max(0,Math.sign(side)*a.rollVelocity*upright)
  const nextBank=opposing-.055*counter*crossing*(1-.66*above)
  return {
    goal:target*(1-brake),arc,down,counter:counter*(1-handoff),handoff,pedal:crossed,
    normal:clip(normal+(unload-normal)*reversal*(1-.09*counter),low,high),
    rudder:rudder*(1+(x*rudder>0?.6*crossed:0))*(1-reversal*smooth((nextBank-.09)/.55)*(1-.38*counter))
  }
}

// Stick, boundary and terrain inputs retain a separate load demand. Ground
// recovery has priority even if the stored sky target is below the terrain.
function stickBank(side:number,vertical:number){
  const down=smooth((.94-vertical)/2.25)
  const lateralPriority=smooth((Math.abs(side)-1.45)/3.4)
  const uprightBias=1-down*(1-lateralPriority)
  const lowerWing=smooth((Math.abs(side)-3)/4)
  const turnSupport=Math.max(.94,vertical)+down*1.1
  const support=turnSupport+lowerWing*(Math.max(-2.5,vertical)-turnSupport)
  return Math.atan2(side,support)*uprightBias
}

// Keep the vertical component of lift in a level turn. When reversing, first
// unload the original wing: opposite roll cannot instantly reverse acceleration.
function instructor(a:Plane,c:Request,dt:number){
  const s=fleet[a.jet]
  if(a.jet==='falcon')a.directAge=c.direct?0:Math.min(1,a.directAge+dt)
  const bank=Math.sin(-a.bank),upright=Math.cos(a.bank)
  const cosPath=Math.hypot(a.vx,a.vz)/Math.max(1,a.speed)
  // The sprint airframe trades speed for extra pull at the top of its
  // envelope. This also applies to a banked turn and to program inputs.
  const {limit,negative}=loadEnvelope(a)
  const side=c.right*(limit-.1)*s.yaw
  const vertical=cosPath+c.up*(c.up>0?limit-1:1-negative)
  const bankControl=(!c.level&&c.bank!==0)||c.direct
  if(c.level||bankControl){a.rollRemaining=0;a.rollTimer=0}
  else if(Math.abs(c.flip)>.4&&a.rollTimer===0){
    a.rollRemaining=2*Math.PI
    a.rollDir=Math.sign(c.flip)
    a.rollTimer=420
  }
  if(a.rollTimer)a.rollTimer--
  if(a.rollRemaining>0){
    a.rollRemaining=Math.max(0,a.rollRemaining-a.rollDir*a.rollVelocity*dt)
    if(a.rollRemaining<.01||!a.rollTimer){a.rollRemaining=0;a.rollTimer=18}
  }
  a.rollHold=c.level?0:c.bank?10:a.mouseAim?0:Math.max(0,a.rollHold-1)
  a.bodyTicks=c.direct?12:a.mouseAim||c.level?0:Math.max(0,a.bodyTicks-1)
  const hands=bankControl||a.rollHold>0||a.bodyTicks>0||a.rollRemaining>0
  const pointing=a.mouseAim&&!hands&&!a.lowAssist&&!c.level
  // Relative steering still uses the same bank, pitch, rudder and G limits.
  // Never carry gestures or a mouse velocity estimate across a change of input.
  if(!pointing||!c.skyTarget)a.cursorPass=a.cursorSweep=0
  const track=pointing&&c.skyTarget||!pointerFilter.skyOnly
  if(!pointing||!track)a.cursorDrop=a.cursorArc=a.cursorDiagonal=0
  if(track)trackPointer(a,pointing?c:null,dt)
  else a.cursorRun=a.cursorIdle=a.cursorBrake=a.cursorVX=a.cursorVY=0
  const cursor=pointing?
    cursorDemand(a,side,bank,upright,cosPath,limit,negative,c):null
  const maxRoll=maxRollRate(a,bankControl||!!cursor)
  const bankGoal=cursor?.goal??stickBank(side,vertical)
  const rolling=!!(a.rollRemaining||a.rollHold||a.manual&&c.right)
  // While rolling a stationary sky cursor must not feed the rotated lift
  // estimate back as a pitch command. Retain the destination for roll-out.
  const pitch=rolling&&a.mouseAim&&!a.lowAssist?0:c.up
  const rollAlone=rolling&&Math.abs(c.rudder)<.01&&Math.abs(pitch)<.08&&!c.level
  const activelySteering=c.direct&&!a.manual||Math.abs(pitch)>.08||Math.abs(c.right)>.15&&!a.manual
  const release=activelySteering?22:7
  const target=rollAlone?1:0
  a.axialRoll+=(target-a.axialRoll)*(1-Math.exp(-dt*(rollAlone?24:release)))
  if(a.axialRoll<.0001)a.axialRoll=0
  // Cross the upright attitude on a reversal rather than taking a shortcut
  // through inverted flight. Preserve the short route out of a manual roll.
  // A deliberate downstroke can carry the wing across inverted. Include
  // roll already in progress when choosing which way around to go.
  const rollingThrough=cursor&&cursor.arc>.17&&Math.abs(a.bank-.15*a.rollVelocity)>1.1
  // A low sweep already describes the destination on the far side of
  // inverted. Wrapping that angle now would discard the chosen direction.
  const unwrapped=a.cursorPass!==0||Math.abs(a.bank)<2.2&&!rollingThrough
  const error=-bankGoal-a.bank
  let bankError=unwrapped?error:wrap(error)
  // At exactly 180 degrees, an uncommanded roll-out has two equally short
  // paths. Keep real roll momentum, or choose a fixed side at rest. Rounding
  // in the vertical loop must never decide between opposite full inputs.
  if(!unwrapped&&Math.abs(Math.abs(bankError)-Math.PI)<1e-10)
    bankError=a.rollVelocity>1e-6?-Math.PI:Math.PI
  let rollRate=hands?(a.manual?c.right:c.bank)*maxRoll:clip(-bankError*6.8,-maxRoll,maxRoll)
  if(cursor&&rollRate*a.bank>0){
    // A loaded wing rolling out of a dive can consume all yaw authority.
    // Keep some bank while incidence and sideslip unwind, so the cross
    // does not drift away again just before capture.
    const coupled=smooth((Math.abs(a.alpha)-.04)/.085)*smooth((Math.abs(a.bank)-.3)/.58)
    const slip=smooth(Math.sign(a.bank)*a.beta/.045)
    // The same load can develop without a second stroke. Use the remaining
    // descent of the flight path so recovery begins even with a still mouse.
    const descending=c.skyTarget?smooth((cursor.down-.07)/.04)*smooth((Math.abs(a.bank)-1.3)/.4):0
    // At high speed a small incidence can still carry substantial load.
    // A separate downstroke already has its own roll-out schedule above.
    const load=smooth((a.normalG-2.1)/3.6)*(1-smooth(a.cursorDrop/.05))
    const loaded=Math.max(smooth((a.alpha-.04)/.085),load)*descending
    rollRate*=1-.9*Math.max(coupled*smooth(a.cursorDrop/.08),loaded)*slip
    // Request more of the existing actuator travel when reversing.
    // The extra effort vanishes at the requested rate. The actual
    // moment, inertia and damage limits still apply in integrate().
    const gain=.85*cursor.counter*smooth(Math.abs(rollRate)/maxRoll)
    rollRate+=gain*(rollRate-a.rollVelocity)
    rollRate*=1-.54*cursor.handoff*smooth((Math.abs(a.alpha)-.03)/.15)
  }
  if(cursor&&a.jet==='falcon'&&rollRate*a.bank<=0){
    // Rolling into a new bank while pushing the nose down can swing it
    // away from the ring. Keep the wing quieter until incidence recovers.
    const dip=smooth((-a.alpha-.03)/.12)*(1-cursor.arc)*smooth((-a.lookY-.015)/.08)
    const limit=c.cursorLimit??1
    rollRate*=1-.73*dip
    cursor.normal+=.09*dip*(cosPath*upright-cursor.normal)
    cursor.rudder=clip(cursor.rudder*(1+.38*dip),-limit,limit)
  }
  if(a.rollRemaining)rollRate=a.rollDir*Math.min(maxRoll,a.rollRemaining*6.2)
  const base=cosPath*upright
  let command=base+pitch*(pitch>0?limit-base:base-negative)
  if(cursor)command=cursor.normal
  else if(!hands){
    const same=Math.max(0,side*bank)
    const push=1-smooth(Math.abs(bank)/.53)
    command=vertical*upright*(vertical<0?push:1)+same
    if(vertical>0&&upright>0&&same>0)command=Math.max(command,Math.min(1.4,vertical/upright))
  }
  // Actuator dynamics and the inertia tensor already limit angular response.
  // Only digital rudder input needs the extra ramp.
  if(cursor)a.rudder=clip(cursor.rudder+c.rudder)
  else {
    const rate=a.jet==='falcon'&&(c.rudder||Math.abs(a.pedal)>.001)?16:11*s.response
    a.rudder+=(c.rudder-a.rudder)*(1-Math.exp(-dt*rate))
  }
  // Use the same pedal travel as a key press during a loaded handoff.
  // Explicit input wins. Ordinary mouse steering still uses only trim.
  if(a.jet==='falcon'){
    const foot=c.rudder||(cursor&&a.rudder*a.lookX>0?cursor.pedal*a.rudder:0)
    a.pedal+=(foot-a.pedal)*(1-Math.exp(-dt*16))
    if(Math.abs(a.pedal)<1e-6)a.pedal=0
  }
  a.rollInput=clip(rollRate/maxRoll)
  a.turn=a.manual?a.rollInput:c.right
  a.lift=clip((command-base)/(command>base?limit:Math.abs(negative)))
  return {rollRate,normal:clip(command,negative,limit),direct:c.direct}
}

// Steady lift curves are fictional, with a gradual break past critical
// incidence. The different stall entry/exit angles prevent warning chatter.
function aerodynamics(alpha:number,beta:number,mach:number,damage:number,dragFactor:number,flap:number){
  const abs=Math.abs(alpha),separation=smooth((abs-critical)/(13*rad))
  const lift=(liftAtZero+.12*flap+(liftSlope+.6*flap)*clip(alpha,-critical,critical))*(1-.74*separation)
    *clip((Math.PI*.5-abs)/.8,0,1)*Math.cos(beta)**2
  const wave=smooth((mach-.78)/.29)-.56*smooth((mach-1.07)/.38)
  const drag=.022+.018*wave+(.099*dragFactor)*lift*lift+.41*separation+
    .74*Math.sin(beta)**2+.052*Math.sin(alpha)**2+.013*damage
  return {lift,drag}
}
function integrate(a:Plane,q:Quaternion,velocity:Vector3,command:ReturnType<typeof instructor>,dt:number){
  const spec=fleet[a.jet],bodySpec=airframes[a.jet]
  const oldX=velocity.x,oldY=velocity.y,oldZ=velocity.z
  const v=Math.max(1,velocity.length()),inv=q.clone().invert()
  const body=velocity.clone().applyQuaternion(inv)
  const alpha=Math.atan2(-body.y,-body.z)
  const beta=Math.atan2(body.x,Math.hypot(body.y,body.z))
  const ca=Math.cos(alpha),sa=Math.sin(alpha),cb=Math.cos(beta),sb=Math.sin(beta)
  const liftDir=new Vector3(0,ca,-sa).applyQuaternion(q)
  const sideDir=new Vector3(cb,sa*sb,ca*sb).applyQuaternion(q)
  const forward=new Vector3(0,0,-1).applyQuaternion(q)
  const density=densityRatio(a.y)
  const dynamic=.6125*density*velocity.lengthSq()
  const pressure=dynamic/loading(a)
  const mach=v/soundSpeed(a.y)
  const flap=flapLift(a)
  const {lift,drag}=aerodynamics(alpha,beta,mach,1.6*a.wing+.45*a.engine+.7*a.tail+1.9*a.hull,.72+.28*bodySpec.drag,flap)
  // During a pure axial roll the rudder and elevator share the support
  // load as the wings rotate. Both trim increments are limited by dynamic
  // pressure; a stalled or damaged aircraft can still sink. No pose reset.
  const trim=a.axialRoll*(1-smooth((Math.abs(alpha)-.15)/.14))*(1-.32*a.wing)
  // Project the trimmed air vector onto the rotating wing and fin. Holding
  // both incidence and sideslip at zero instead makes the nose trace a cone.
  const cruise=trimAngle(a,v)
  const wingIncidence=cruise*Math.cos(a.bank)
  const finIncidence=-cruise*Math.sin(a.bank)
  const pitchTrim=trim*clip(g*liftDir.y/Math.max(1,pressure)-liftAtZero-.12*flap-(liftSlope+.6*flap)*wingIncidence,-.42,.42)
  const yawTrim=trim*clip(g*sideDir.y/Math.max(1,pressure)+sideSlope*finIncidence,-.22,.22)
  // A commanded pedal also bends the path while sideslip builds. Limit the
  // contribution at speed, and keep the same response for every pilot.
  const pedal=(.058-.034*smooth((v-190)/125))*a.pedal*(1-.6*a.tail)
  const normal=(lift+pitchTrim)*pressure,lateral=(-sideSlope*sb+yawTrim+pedal)*pressure
  const power=clip((a.throttle+1)*.5,0,1)
  const thrust=(bodySpec.thrust*power**2.46+bodySpec.boostThrust*a.surge)*
    density**.74*thrustFraction(a.engine)/bodySpec.mass
  const heavyDrag=a.stock ? .001*heavyCount(a.stock) : a.missile==='comet' ? .00055*a.rockets : 0
  const stores=((a.gun==='pod'||hasPod(a.pack))?.0024:0)+heavyDrag
  // The Falcon can spend airspeed on a hard turn even at full throttle.
  // Extra drag depends on actual load, never on the lever or cursor.
  const pullDrag=a.jet==='falcon'
    ?(.055+.04*a.sustained)*smooth((v-182)/84)*smooth((Math.abs(normal)/g-3)/4)
    :bodySpec.pullDrag*smooth((Math.abs(normal)/g-4.5)/4.5)
  const brake=(a.returnTurn||a.returnDive)?.14*smooth((v-164)/112):0
  const flapDrag=a.flapPosition*(.032+.031*lift*lift)
  const resistance=pressure*(drag+stores+pullDrag+brake+flapDrag+.002*a.rollInput**2+pedal*pedal+.065*(pitchTrim**2+yawTrim**2)+.11*smooth((v/spec.top-.96)/.29))

  // Track commanded incidence with a damped angular response. The feed-forward
  // terms follow the rotating velocity vector even at large bank angles.
  const authority=clip(pressure/37,0,1)
  const incidence=clip((command.normal*g/Math.max(pressure,1)-liftAtZero-.12*flap-pitchTrim)/(liftSlope+.6*flap),
    command.direct?-.32:-.23,command.direct?.363:critical-.009)
  const alongLift=normal+sa*thrust-g*liftDir.y
  const across=lateral+ca*sb*thrust-g*sideDir.y
  const targetPitch=clip(alongLift/Math.max(55,v*cb)+
    incidenceGain*bodySpec.pitch*clip(incidence-alpha)+(1-trim)*a.rollVelocity*sb*ca,-.95,1.15)*authority*(1-.23*a.tail)
  const targetYaw=clip(across/Math.max(55,v)+(1-trim)*a.rollVelocity*sa+
    yawDamping*(beta-trim*finIncidence)+rudderRate*controlTravel(a)*a.rudder,-1.65,1.65)*authority*(1-.25*a.tail)
  // The instructor requests body rates. Only bounded moments and the
  // gyroscopic term can actually change them, also in direct control.
  const [mx,my,mz]=bodySpec.moments
  const [roll,aileron]=surfaceMoment(a.rollVelocity,command.rollRate*authority,mx,2.5,dynamic,0)
  const [pitch,elevator]=surfaceMoment(a.pitchVelocity,targetPitch,my,1.15,dynamic,1.45*sa)
  const [yaw,rudder]=surfaceMoment(a.yawVelocity,targetYaw,mz,.96,dynamic,-1.5*sb)
  a.surfaceRoll=aileron;a.surfacePitch=elevator;a.surfaceYaw=rudder
  // Off-centre loss of lift creates a moment toward the damaged side.
  // Remaining surfaces can oppose it, but have less travel to spare.
  // In a loaded turn the weak side sags further. Ease off and most of
  // the extra torque fades. Equal damage on both sides cancels the bias.
  const strain=smooth((Math.abs(normal)/g-1)/5)
  const imbalance=mx*wingBias(a)*(.088+.048*strain)*clip(dynamic/12500,0,1)
  rotateBody(q,a,[roll*(1-.74*a.wing)+imbalance,pitch*(1-.52*a.tail),yaw*(1-.62*a.tail)],bodySpec.inertia,dt)

  bendVelocity(velocity,liftDir,sideDir,normal,lateral,dt)
  velocity.setLength(Math.max(0,velocity.length()-resistance*dt)).addScaledVector(forward,thrust*dt)
  velocity.y-=g*dt
  a.x+=(oldX+velocity.x)*.5*dt
  a.y+=(oldY+velocity.y)*.5*dt
  a.z+=(oldZ+velocity.z)*.5*dt
  a.normalG=(normal*ca+lateral*sa*sb+resistance*sa*cb)/g
}

export function advanceFlight(a:Plane,c:Request,dt:number){
  moveFlaps(a,c.flaps===true,dt)
  const initial=a.speed
  const velocity=new Vector3(a.vx,a.vy,a.vz)
  const q=new Quaternion().setFromEuler(new Euler(a.pitch,a.yaw,a.bank,'YXZ'))
  const oldUp=new Vector3(0,1,0).applyEuler(new Euler(a.pitch,a.yaw,a.horizon,'YXZ'))
  const command=instructor(a,c,dt)
  // Keep the public 60 Hz clock. Two half steps cost no extra replay frames.
  for(let n=0;n<2;n++)integrate(a,q,velocity,command,dt*.5)
  exportPose(q,a)
  a.spin=0
  const local=velocity.clone().applyQuaternion(q.invert())
  a.alpha=Math.atan2(-local.y,-local.z)
  a.beta=Math.atan2(local.x,Math.hypot(local.y,local.z))
  a.stalled=Math.abs(a.alpha)>(a.stalled?12*rad:critical)
  a.stall=a.stalled?.4+.6*smooth((Math.abs(a.alpha)-critical)/.22):0
  a.speed=velocity.length()
  // A pilot should not alternate recovery and full pull several times a
  // second while the engine is struggling. This only records an observation.
  a.lowEnergy=a.speed<(a.lowEnergy?157:132)
  // Recent continuous turn, measured along the path instead of the Euler
  // heading (which flips at vertical). This is shared observation history,
  // never a control override. An axial roll contributes no turn.
  const horizontal=Math.hypot(velocity.x,velocity.z)
  const change=Math.atan2(a.vx*velocity.z-a.vz*velocity.x,a.vx*velocity.x+a.vz*velocity.z)
  // A bounded total arc can stay pegged for many seconds. Keep a
  // decaying signed history as a separate observation for replayable
  // pilot decisions. It never feeds back into the airframe itself.
  a.recentTurn=horizontal<.5*a.speed?0:a.recentTurn*Math.exp(-dt/10)+change
  if(horizontal<.5*a.speed){
    a.turnArc=a.straightTime=0
    a.postBreakArc=null
  }else if(Math.abs(change)>.12*dt){
    a.straightTime=0
    a.turnArc=clip(a.turnArc+change,-2*Math.PI,2*Math.PI)
    if(a.postBreakArc!==null)a.postBreakArc=clip(a.postBreakArc+change,-2*Math.PI,2*Math.PI)
  }else if(a.turnArc!==0){
    a.straightTime+=dt
    if(a.straightTime>5){
      a.turnArc=a.straightTime=0
      a.postBreakArc=null
    }
  }
  a.vx=velocity.x;a.vy=velocity.y;a.vz=velocity.z
  a.speedRate+=((a.speed-initial)/dt-a.speedRate)*.12
  const stress=clip((Math.abs(a.normalG)-1)/7.9,0,1.28)
  a.load+=(stress-a.load)*.17
  const heavy=smooth((Math.abs(a.normalG)-5.2)/2.4)
  a.sustained+=(heavy-a.sustained)*(1-Math.exp(-dt*(heavy>a.sustained?.46:.7)))
  const head=new Quaternion().setFromEuler(new Euler(a.pitch,a.yaw,0,'YXZ'))
  oldUp.applyQuaternion(head.invert())
  a.horizon=Math.atan2(-oldUp.x,oldUp.y)
  if(Math.abs(a.pitch)<1.37)a.horizon-=clip(a.horizon*.11,-.047,.047)
  if(Math.abs(a.horizon)<.0001)a.horizon=0
}
