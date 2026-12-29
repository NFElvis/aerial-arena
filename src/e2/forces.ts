import {isE7} from '../e7/revision.ts'
import {aircraft,rollAuthority} from '../e7/aircraft.ts'
import {Vector3,type Quaternion} from 'three'
import {airframes,densityRatio,soundSpeed,surfaceMoment} from '../airdata.ts'
import type {Plane} from '../core.ts'
import {wingBias} from '../damage.ts'
import {rotateBody,bendVelocity,type Triplet} from '../rigidBody.ts'
import {g,designFor,loadEnvelope,loading,trimAngle,liftSlope,liftAtZero,flapLift,wing,acceleration,inertiaOf} from './model.ts'

export const incidenceGain=6.7,yawDamping=6.2,rudderRate=.48,sideSlope=1.9
const clip=(x:number,l=-1,h=1)=>Math.min(h,Math.max(l,x))
const smooth=(x:number)=>{const t=clip(x,0,1);return t*t*(3-2*t)}
export function controlTravel(a:Plane){
  return a.jet==='falcon'&&a.mouseAim?1+.23*smooth((a.speed-180)/80):1
}
type Command={normal:number,rollRate:number,direct:boolean}

// Optional feedback changes rate requests only. E2 passes no controller.
// Variants share the force solver, surface stops and inertia. The E4
// pilot also gets a neutral-stick damper and a mass-dependent load limit.
export type RateControl={
  rudderGain:(a:Plane)=>number
  center?:(a:Plane,goal:number,base:number,error:number,alpha:number,inertia:Triplet,perG:number)=>number
  yaw?:(a:Plane,rate:number,coordinated:number,inertia:Triplet)=>number
  roll:(a:Plane,rate:number)=>number
  pitch:(a:Plane,rate:number,error:number,perG:number,alphaRate:number,load:number,inertia:Triplet)=>number
}

// Preserve the 120 Hz force and rigid body integration. Air-relative forces
// curve velocity, then drag, thrust and gravity do longitudinal work.
export function integrate(a:Plane,q:Quaternion,velocity:Vector3,command:Command,dt:number,control?:RateControl){
  const bodySpec=airframes[a.jet]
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
  const {lift,separation}=wing(a,alpha,beta)
  const {critical}=designFor(a)
  // During a pure axial roll the rudder and elevator share the support
  // load as the wings rotate. Both trim increments are limited by dynamic
  // pressure; a stalled or damaged aircraft can still sink. No pose reset.
  const trim=a.axialRoll*(1-smooth((Math.abs(alpha)-.15)/.14))*(1-.32*a.wing)
  // Project the trimmed air vector onto the rotating wing and fin. Holding
  // both incidence and sideslip at zero instead makes the nose trace a cone.
  const cruise=trimAngle(a,v)
  const wingIncidence=cruise*Math.cos(a.bank)
  const finIncidence=-cruise*Math.sin(a.bank)
  const pitchTrim=trim*clip(g*liftDir.y/Math.max(1,pressure)-liftAtZero-.12*flap-liftSlope(a)*wingIncidence,-.42,.42)
  const yawTrim=trim*clip(g*sideDir.y/Math.max(1,pressure)+sideSlope*finIncidence,-.22,.22)
  // A commanded pedal also bends the path while sideslip builds. Limit the
  // contribution at speed, and keep the same response for every pilot.
  const pedal=(.058-.034*smooth((v-190)/125))*a.pedal*(1-.6*a.tail)
  const normal=(lift+pitchTrim)*pressure,lateral=(-sideSlope*sb+yawTrim+pedal)*pressure
  const {thrust,resistance}=acceleration(a,dynamic,v,density,mach,lift+pitchTrim,beta,separation,pedal,yawTrim)

  // Resolve the requested body-normal load into a wing lift target. Drag
  // already contributes a component on that axis, especially at high AoA.
  const wingDemand=(command.normal*g-resistance*sa*cb-lateral*sa*sb)/Math.max(.65,ca)
  const incidence=clip((wingDemand/Math.max(pressure,1)-liftAtZero-.12*flap-pitchTrim)/liftSlope(a),
    command.direct?-.32:-.23,command.direct?critical+.08:critical-.009)
  const alongLift=normal+sa*thrust-g*liftDir.y
  const across=lateral+ca*sb*thrust-g*sideDir.y
  const pathRate=alongLift/Math.max(55,v*cb)+(1-trim)*a.rollVelocity*sb*ca
  const alphaRate=a.pitchVelocity-pathRate
  // Ease the elevator while approaching the angle stop. Feed-forward follows
  // the bending flight path; only the real servo loses authority at low q.
  const limit=loadEnvelope(a).limit
  const perG=g/(Math.max(1,pressure)*liftSlope(a))
  const stop=(limit*perG-(liftAtZero+.12*flap+pitchTrim)/liftSlope(a))
  const guard=smooth((alpha-stop+2.6*perG)/(2.15*perG))
  const stallGuard=command.direct?0:smooth((alpha-critical+.16)/.105)
  const damping=Math.max(.60*stallGuard,.42*guard)*Math.max(0,alphaRate)
  const inertia=inertiaOf(a)
  const response=isE7(a)?aircraft[a.jet].pitch:1
  const rate=incidenceGain*bodySpec.pitch*response*clip(incidence-alpha)
  const demand=control?control.pitch(a,rate,incidence-alpha,perG,alphaRate,command.normal,inertia):rate
  const requested=clip(pathRate+demand-damping,-.95,1.15)
  const pitchRate=control?.center
    ?control.center(a,requested,clip(pathRate+rate-damping,-.95,1.15),incidence-alpha,alpha,inertia,perG)
    :requested
  const targetPitch=pitchRate*(1-.23*a.tail)
  const travel=controlTravel(a)*(control?control.rudderGain(a):1)
  const targetYaw=clip(across/Math.max(55,v)+(1-trim)*a.rollVelocity*sa+
    yawDamping*(beta-trim*finIncidence)+rudderRate*travel*a.rudder,-1.65,1.65)*(1-.25*a.tail)
  const authority=clip(pressure/37,0,1)
  // The instructor requests body rates. Only bounded moments and the
  // gyroscopic term can actually change them, also in direct control.
  const [mx,my,mz]=bodySpec.moments
  const outer=isE7(a)?rollAuthority(a,alpha,dynamic):1
  const rollRate=command.rollRate*authority*Math.min(1,outer)
  const [roll,aileron]=surfaceMoment(a.rollVelocity,control?control.roll(a,rollRate):rollRate,mx*outer,2.5,dynamic,0)
  const [pitch,elevator]=surfaceMoment(a.pitchVelocity,targetPitch,my,1.15,dynamic,1.45*sa)
  const [yaw,rudder]=surfaceMoment(a.yawVelocity,control?.yaw?control.yaw(a,targetYaw,
    (-g*sideDir.y/Math.max(55,v)+(1-trim)*a.rollVelocity*sa)*(1-.25*a.tail),inertia):targetYaw,mz,.96,dynamic,-1.5*sb)
  a.surfaceRoll=aileron;a.surfacePitch=elevator;a.surfaceYaw=rudder
  // Off-centre loss of lift creates a moment toward the damaged side.
  // Remaining surfaces can oppose it, but have less travel to spare.
  // In a loaded turn the weak side sags further. Ease off and most of
  // the extra torque fades. Equal damage on both sides cancels the bias.
  const strain=smooth((Math.abs(normal)/g-1)/5)
  const imbalance=mx*wingBias(a)*(.088+.048*strain)*clip(dynamic/12500,0,1)
  rotateBody(q,a,[roll*(1-.74*a.wing)+imbalance,pitch*(1-.52*a.tail),yaw*(1-.62*a.tail)],inertia,dt)

  bendVelocity(velocity,liftDir,sideDir,normal,lateral,dt)
  velocity.setLength(Math.max(0,velocity.length()-resistance*dt)).addScaledVector(forward,thrust*dt)
  velocity.y-=g*dt
  a.x+=(oldX+velocity.x)*.5*dt
  a.y+=(oldY+velocity.y)*.5*dt
  a.z+=(oldZ+velocity.z)*.5*dt
  a.normalG=(normal*ca+lateral*sa*sb+resistance*sa*cb)/g
}
