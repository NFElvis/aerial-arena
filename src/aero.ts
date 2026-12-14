// Game flight model. Axes are those of the renderer: right, up, nose = -Z.
// The instructor requests rates and loads. Only forces change velocity.
import {Euler,Quaternion,Vector3} from 'three'
import type {Plane} from './core.ts'
import {fleet} from './fleet.ts'
import {airframes,densityRatio,soundSpeed,surfaceMoment} from './airdata.ts'
import {bendVelocity,exportPose,rotateBody} from './rigidBody.ts'
import {thrustFraction,wingBias} from './damage.ts'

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
  stalled:false,rollRemaining:0,axialRoll:0,turnArc:0,straightTime:0,
  surfaceRoll:0,surfacePitch:0,surfaceYaw:0,lowEnergy:false
}
export type AeroState=typeof aeroRest
type Request={right:number,up:number,direct:boolean,level:boolean,bank:number,rudder:number,flip:number}
const liftSlope=4.85,liftAtZero=.12,critical=16*rad
function loading(a:Plane){
  const s=airframes[a.jet]
  return s.mass/(s.area*(1-.31*a.wing))
}
function pressurePerMass(a:Plane,v:number){
  return .6125*densityRatio(a.y)*v*v/loading(a)
}
export function stallSpeed(a:Plane){
  return Math.sqrt(g*loading(a)/(.6125*densityRatio(a.y)*(liftAtZero+liftSlope*critical)))
}
function trimAngle(a:Plane,v:number){
  return clip((g/Math.max(1,pressurePerMass(a,v))-liftAtZero)/liftSlope,-.08,critical)
}
export function trimStart(a:Plane){
  a.realistic=true
  a.lowEnergy=a.speed<132
  a.pitch=a.alpha=trimAngle(a,a.speed)
  a.vx=-Math.sin(a.yaw)*a.speed
  a.vz=-Math.cos(a.yaw)*a.speed
  a.vy=0
}

// A mouse command is an error in the sky. Lead the roll-out by the
// current path curvature. Tiny displacements still get fine rudder authority.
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
  const error=lateral-turn*lead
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

export function maxRollRate(a:Plane){
  return 2.32*fleet[a.jet].roll**.66*(a.gun==='pod'?.86:1)*(1-.46*a.wing)
}

export function loadEnvelope(a:Plane){
  const sprint=airframes[a.jet].extraLoad*smooth((a.speed-201)/129)
  const structure=(1-.32*a.wing)*(1-.22*a.tail)*(1-.28*a.hull)
  return {
    limit:(9.3+.8*(fleet[a.jet].pitch-1)+sprint)*(1-.17*a.sustained)*structure,
    negative:-3.75*(1-.12*a.sustained)*structure
  }
}

// Keep the vertical component of lift in a level turn. When reversing, first
// unload the original wing: opposite roll cannot instantly reverse acceleration.
function instructor(a:Plane,c:Request,dt:number){
  const s=fleet[a.jet]
  const bank=Math.sin(-a.bank),upright=Math.cos(a.bank)
  const cosPath=Math.hypot(a.vx,a.vz)/Math.max(1,a.speed)
  // The sprint airframe trades speed for extra pull at the top of its
  // envelope. This also applies to a banked turn and to program inputs.
  const {limit,negative}=loadEnvelope(a)
  const side=c.right*(limit-.1)*s.yaw
  const vertical=cosPath+c.up*(c.up>0?limit-1:1-negative)
  // A down command must not flip the bank solution through the inverted
  // quadrant. Finish the lateral arc, unload, then push as the wings level.
  // Otherwise a push on a banked wing steers away from the lateral target
  // and the same error keeps rolling the aircraft back into the turn.
  const down=smooth((.94-vertical)/2.25)
  const lateralPriority=smooth((Math.abs(side)-(a.mouseAim?1.95:1.45))/3.4)
  const uprightBias=1-down*(1-lateralPriority)
  const lowerWing=smooth((Math.abs(side)-3)/4)
  const turnSupport=Math.max(.94,vertical)+down*1.1
  const support=turnSupport+lowerWing*(Math.max(-2.5,vertical)-turnSupport)
  // A momentary pitch correction during a level sweep must not tip the
  // bank command through 90 degrees or force a second roll-in on exit.
  const pushOver=a.mouseAim?smooth((-(a.pitch+a.lookY)-.035)/.17):1
  const arc=Math.atan2(side,a.mouseAim?Math.max(.72,support):support)*uprightBias
  const bankGoal=arc*pushOver+(1-pushOver)*Math.atan2(side,Math.max(1,vertical))
  const maxRoll=maxRollRate(a)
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
  const bankError=Math.abs(a.bank)<2.2?-bankGoal-a.bank:wrap(-bankGoal-a.bank)
  let rollRate=hands?(a.manual?c.right:c.bank)*maxRoll:clip(-bankError*6.8,-maxRoll,maxRoll)
  if(a.rollRemaining)rollRate=a.rollDir*Math.min(maxRoll,a.rollRemaining*6.2)
  const base=cosPath*upright
  let command=base+pitch*(pitch>0?limit-base:base-negative)
  if(!hands){
    const same=Math.max(0,side*bank)
    const push=1-smooth(Math.abs(bank)/.53)
    command=vertical*upright*(vertical<0?push:1)+same
    if(a.mouseAim&&same>0){
      // During roll-in only the horizontal component helps a sideways request.
      // Ease into the pull as the wing comes round. Retain vertical authority
      // for diagonal inputs and full control for an intentional push-over.
      const cross=smooth((Math.abs(side)-1.35)/2.95)*(1-smooth((a.lookY-.044)/.085))
      const ready=smooth((Math.abs(bank)-.69)/.30)
      // Slow roll-in needs some support before it reaches the target bank.
      command-=cross*same*(1-ready)*Math.min(1,maxRoll/2.28)
      // A rudder nudge on an inclined wing also tilts the nose downward.
      command+=clip(-a.beta*bank*pressurePerMass(a,a.speed)*.32,0,1.7)*Math.max(0,upright)*(1-down)
    }
    // Keep the wings useful while rolling out, without adding a fictitious
    // horizontal acceleration. Small yaw is for final nose corrections only.
    if(vertical>0&&upright>0&&same>0)command=Math.max(command,Math.min(1.4,vertical/upright))
  }
  const fine=a.mouseAim&&!hands?clip(a.lookX*12-(10.1-.013*(a.speed-185))*a.beta,-.76,.76)*
    (1-smooth((Math.abs(a.lookX)-.086)/.27))*(1-smooth((Math.abs(a.bank)-.31)/1.09)):0
  // As the wings approach vertical a yaw input also moves the nose
  // down the screen. Share the requested descent between the two axes
  // while rolling, and fade it out before the aircraft reverses sides.
  const dip=a.mouseAim&&!hands?
    .76*bank*smooth((-a.lookY-.026)/.14)*smooth((Math.abs(bank)-.21)/.58)*smooth(side*bank/1.7):0
  a.rudder+=(c.rudder+clip(fine+dip,-.8,.8)-a.rudder)*(1-Math.exp(-dt*11*s.response))
  a.rollInput=clip(rollRate/maxRoll)
  a.turn=a.manual?a.rollInput:c.right
  a.lift=clip((command-base)/(command>base?limit:Math.abs(negative)))
  return {rollRate,normal:clip(command,negative,limit),direct:c.direct}
}

// Steady lift curves are fictional, with a gradual break past critical
// incidence. The different stall entry/exit angles prevent warning chatter.
function aerodynamics(alpha:number,beta:number,mach:number,damage:number,dragFactor:number){
  const abs=Math.abs(alpha),separation=smooth((abs-critical)/(13*rad))
  const lift=(liftAtZero+liftSlope*clip(alpha,-critical,critical))*(1-.74*separation)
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
  const {lift,drag}=aerodynamics(alpha,beta,mach,1.6*a.wing+.45*a.engine+.7*a.tail+1.9*a.hull,.72+.28*spec.drag)
  // During a pure axial roll the rudder and elevator share the support
  // load as the wings rotate. Both trim increments are limited by dynamic
  // pressure; a stalled or damaged aircraft can still sink. No pose reset.
  const trim=a.axialRoll*(1-smooth((Math.abs(alpha)-.15)/.14))*(1-.32*a.wing)
  // Project the trimmed air vector onto the rotating wing and fin. Holding
  // both incidence and sideslip at zero instead makes the nose trace a cone.
  const cruise=trimAngle(a,v)
  const wingIncidence=cruise*Math.cos(a.bank)
  const finIncidence=-cruise*Math.sin(a.bank)
  const pitchTrim=trim*clip(g*liftDir.y/Math.max(1,pressure)-liftAtZero-liftSlope*wingIncidence,-.42,.42)
  const yawTrim=trim*clip(g*sideDir.y/Math.max(1,pressure)+1.9*finIncidence,-.22,.22)
  const normal=(lift+pitchTrim)*pressure,lateral=(-1.9*sb+yawTrim)*pressure
  const power=clip((a.throttle+1)*.5,0,1)
  const thrust=(bodySpec.thrust*power**2.46+bodySpec.boostThrust*a.surge)*
    density**.74*thrustFraction(a.engine)/bodySpec.mass
  const stores=(a.gun==='pod'?.003:0)+(a.missile==='comet'?.00055*a.rockets:0)
  const pullDrag=bodySpec.pullDrag*smooth((Math.abs(normal)/g-4.5)/4.5)
  const brake=(a.returnTurn||a.returnDive)?.14*smooth((v-164)/112):0
  const resistance=pressure*(drag+stores+pullDrag+brake+.002*a.rollInput**2+.065*(pitchTrim**2+yawTrim**2)+.11*smooth((v/spec.top-.96)/.29))

  // Track commanded incidence with a damped angular response. The feed-forward
  // terms follow the rotating velocity vector even at large bank angles.
  const authority=clip(pressure/37,0,1)
  const incidence=clip((command.normal*g/Math.max(pressure,1)-liftAtZero-pitchTrim)/liftSlope,
    command.direct?-.32:-.23,command.direct?.363:critical-.009)
  const alongLift=normal+sa*thrust-g*liftDir.y
  const across=lateral+ca*sb*thrust-g*sideDir.y
  const targetPitch=clip(alongLift/Math.max(55,v*cb)+
    6.7*spec.pitch*clip(incidence-alpha)+(1-trim)*a.rollVelocity*sb*ca,-.95,1.15)*authority*(1-.23*a.tail)
  const targetYaw=clip(across/Math.max(55,v)+(1-trim)*a.rollVelocity*sa+
    6.2*(beta-trim*finIncidence)+.48*a.rudder,-1.65,1.65)*authority*(1-.25*a.tail)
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
  if(horizontal<.5*a.speed){
    a.turnArc=a.straightTime=0
  }else if(Math.abs(change)>.12*dt){
    a.straightTime=0
    a.turnArc=clip(a.turnArc+change,-2*Math.PI,2*Math.PI)
  }else if(a.turnArc!==0){
    a.straightTime+=dt
    if(a.straightTime>5)a.turnArc=a.straightTime=0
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
