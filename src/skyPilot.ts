import {Vector3 as V} from 'three'
import {angle,clamp,orientation,recoveryMargin,type Plane,type Action} from './core.ts'
import {airframes} from './airdata.ts'
import {maxRollRate,aimRequest} from './aero.ts'
import {loading,pressure,g,liftAtZero,liftSlope,flapLift,loadEnvelope,designFor} from './e2/model.ts'
import {recovery} from './e2/recovery.ts'
import {smooth} from './e4/limits.ts'
import {rollGain} from './e5/control.ts'
import {aircraft} from './e7/aircraft.ts'
import {ground} from './terrain.ts'
import {motion13} from './skyEdition.ts'

// Human guidance ends at the original stick and pedal channels. Recorder
// saves these axes as usual. No actuator, aircraft, opponent or ground
// position is changed here. All time constants below run at 60 Hz.
export class SkyPilot{
  private readonly pathAware:boolean
  constructor(pathAware=motion13){this.pathAware=pathAware}
  private last?:V
  private pan=new V()
  private stopped=0
  private dive=0
  private fastDiagonal=false
  private travel=0
  private lean=0
  private liftAxis?:V
  private rollSide=0
  private sweep=0
  private turnV=new V()
  reset(){
    this.last=this.liftAxis=undefined
    this.fastDiagonal=false
    this.pan.set(0,0,0);this.turnV.set(0,0,0)
    this.stopped=this.dive=this.lean=this.travel=this.rollSide=this.sweep=0
  }
  private trend(target:V){
    const step=this.last?target.clone().sub(this.last):new V()
    this.last=target.clone()
    const d=step.length()
    this.travel=d>.001 ? .65*d+.35*this.travel : 0
    if(d>.024)this.pan.set(0,0,0)
    else this.pan.lerp(step.multiplyScalar(60),.19)
    this.stopped=d<1e-7?this.stopped+1:0
    if(this.stopped>3)this.pan.multiplyScalar(.63)
    return this.pan.clone().clampLength(0,.34)
  }
  command(a:Plane,target:V,protect:boolean):Action{
    const q=orientation(a).invert()
    const local=target.clone().applyQuaternion(q)
    const level=orientation(a,0)
    const inv=level.clone().invert()
    const horizon=target.clone().applyQuaternion(inv)
    const arc=Math.acos(clamp(-local.z)),s=Math.hypot(local.x,local.y)
    const gain=arc/Math.max(1e-8,s),x=horizon.x*gain,y=horizon.y*gain
    const v=Math.max(55,a.speed),slip=a.beta
    const cosPath=Math.hypot(a.vx,a.vz)/v
    const p=pressure(a.y,a.speed)/loading(a)
    const lift=liftSlope(a)
    const {limit,negative}=loadEnvelope(a)
    const base=Math.cos(a.bank)*cosPath
    const drift=this.trend(target)
    const vel=drift.clone().applyQuaternion(q)

    const course=new V(a.vx,a.vy,a.vz).normalize().applyQuaternion(inv)
    const lateral=x-course.x
    // The target tangent sets the rolling plane. Estimate a sustained turn
    // separately, so minute aiming nudges don't require banking.
    const verticalPath=y-course.y
    const depth=Math.max(0,-verticalPath)
    const span=Math.hypot(lateral,verticalPath)
    const wide=smooth(arc,.13,.30)
    const lat=lateral*(1-wide)+x*wide
    const vert=verticalPath*(1-wide)+y*wide
    const slope=Math.abs(lat)/Math.max(.00001,-vert)
    if(vert>-.02||span<.064){this.dive=0;this.fastDiagonal=false}
    // Push for a short downward correction. Roll to pull through a deep
    // turn when negative lift would take longer. Preserve the chosen side
    // through the move, particularly when aiming straight down.
    const pushRoom=(.12-negative*g/Math.max(1,p))/lift
    const reserve=a.jet==='orca'?.04:a.jet==='volt'?-.015:0
    const straight=.36*(1-smooth(slope,.22,.5))
    const threshold=clamp((.175+1.16*pushRoom+reserve)*1.08,.24,.5)+straight
    const demand=span+Math.min(.17,1.3*this.travel)
    // The Falcon has a dedicated high-speed diagonal roll-in in E8.
    // Decide on entry only. No arm/disarm flicker as airspeed changes.
    if(!this.dive&&vert<-.045){
      this.fastDiagonal=a.jet==='falcon'&&v>205&&slope>.34&&slope<1.85&&Math.abs(a.bank)<.65
      this.dive=!this.fastDiagonal&&slope<.85&&demand<threshold+.08&&Math.abs(a.bank)<1.1?-1:1
    }
    if(demand>threshold+.1&&this.dive<0&&span>.16)this.dive=1
    const pushing=this.dive<0&&vert<0
    const bankMix=smooth(Math.max(Math.abs(lateral),Math.abs(x))+.035*smooth(this.travel,.007,.025),.047,.134)
    const positive=Math.atan2(lat,vert+.015)
    if(!this.rollSide||Math.abs(positive)<2.3||Math.abs(lat)>.09)
      this.rollSide=Math.sign(lat)||Math.sign(-a.bank)||1
    const push=Math.atan2(-lat,Math.max(.022,-vert))
    const tilt=pushing?push:Math.abs(positive)>2.35&&positive*this.rollSide<0?positive+this.rollSide*2*Math.PI:positive
    const deep=pushing?smooth(depth,.05,.145):smooth(depth,.11,.2)
    const mix=Math.max(bankMix,deep)
    this.turnV.lerp(drift,.105)
    const moving=this.turnV.clone().applyQuaternion(inv)
    const panRate=moving.x
    const swing=Math.abs(panRate)
    this.sweep+=((panRate*lat>0?1:0)-this.sweep)*.065
    const tracking=smooth(swing,.04,.10)*smooth(this.sweep,.28,.73)
    let follow:number,bankGoal:number
    if(this.pathAware){
      // A descending sight line needs less upward lift, and can even
      // require an inverted bank. A level-turn estimate here would fight
      // the geometric turn every time pitch error crossed its threshold.
      // Project the smoothed line-of-sight rate into both axes, adding
      // gravity normal to the flight path. Only fade over total distance
      // from the sight and blend across the shorter roll arc.
      follow=pushing?0:tracking*(1-smooth(arc,.12,.25))
      const strength=smooth(Math.hypot(swing,2*moving.y),.032,.205)**.34
      const turning=Math.atan2(v*panRate,g*cosPath+v*moving.y)*strength
      bankGoal=tilt*mix+angle(turning-tilt*mix)*(follow*.84)
    }else{
      follow=tracking*(1-smooth(arc,.04,.135))*
        (1-smooth(Math.abs(y),.028,.09))*(1-smooth(swing,.27,.34))*(pushing?0:1)
      const turning=Math.atan2(panRate*v,g)*smooth(swing,.032,.205)**.34
      bankGoal=tilt*mix+(turning-tilt*mix)*Math.min(1,follow*.84)
    }
    // Transport the chosen lift axis between ticks. Heading changes by
    // half a revolution across the zenith, while the wing hardly moves.
    if(this.liftAxis){
      const prior=this.liftAxis.applyQuaternion(inv)
      this.lean=Math.atan2(prior.x,prior.y)
    }else this.lean=-a.bank
    const change=angle(bankGoal-this.lean)
    this.lean=angle(this.lean+clamp(change*(.30+.25*wide),-.24-.24*wide,.24+.24*wide))
    this.liftAxis=new V(Math.sin(this.lean),Math.cos(this.lean),0).applyQuaternion(level)
    const bankError=angle(this.lean+a.bank)
    const rate=maxRollRate(a,true)*rollGain(a)
    const bankKey=clamp((bankError*(8.7+2.1*wide)-a.rollVelocity*(0.21+follow*0.32))/rate)
    if(this.fastDiagonal&&(Math.abs(a.bank)>1.48||arc>.78||Math.abs(a.pitch)>.85||slope<.25||slope>2.3))
      this.fastDiagonal=false
    if(this.fastDiagonal&&depth>.08&&Math.abs(x)>.05&&arc>.10&&x*lat>0){
      const cmd=aimRequest(a,angle(a.yaw-Math.atan2(-target.x,-target.z)),Math.asin(clamp(target.y))-a.pitch,true)
      return {...cmd,skyTarget:true}
    }
    const roll=Math.sin(-a.bank)
    // Convert desired nose rates into lift and rudder requests after
    // accounting for rotation already in the jet and the changing path.
    const normalRate=(a.normalG-base)*g/v+a.rollVelocity*slip
    const neutral=(liftAtZero+.12*flapLift(a)+lift*a.alpha)*p/g
    const perG=6.7*airframes[a.jet].pitch*aircraft[a.jet].pitch*g/(Math.max(1,p)*lift)
    const localX=local.x*gain,localY=local.y*gain
    const rollIn=smooth(Math.abs(bankError),.24,1.27)*mix*(pushing?0:1)
    const vertical=localY*(1-(localY<0?.9:.33)*rollIn)
    const pitchTarget=clamp(vertical*6.65+1.08*vel.y-.14*a.pitchVelocity,-.87,1.05)
    // A mouse command requests a turn, not a post-stall manoeuvre. The
    // airframe can run out of aerodynamic lift long before its G limit.
    const critical=designFor(a).critical
    const cap=(liftAtZero+.12*flapLift(a))*p/g
    const margin=.91*critical*p*lift/g
    const high=Math.min(limit,cap+margin)
    const low=Math.max(negative,cap-margin)
    const normal=clamp(neutral+(pitchTarget-normalRate)/perG,low,high)
    const up=clamp((normal-base)/Math.max(.5,normal>base?limit-base:base-negative))
    const coordinated=(-1.9*slip*p+roll*cosPath*g)/v+6.2*slip+a.rollVelocity*a.alpha
    const yawTarget=clamp((localX*5.95+1.05*vel.x)*(1-0.28*rollIn)-a.yawVelocity*.22,-.62,.62)
    const yaw=clamp((yawTarget-coordinated)/.48)
    const rudder=clamp(yaw+(yaw-a.rudder)*.96)
    if(protect){
      // Return authority to the stock low-altitude instructor for terrain
      // conflicts. Manual keys and a disabled assist never take this path.
      const clearance=a.y-ground(a.x,a.z,a.map)
      const near=clamp((recoveryMargin(a)-clearance)/23-4.35*a.pitch-.26*a.lift)
      const guard=recovery(a,maxRollRate(a),bankKey,up,near)
      if(guard.active||a.lowAssist){
        const cmd=aimRequest(a,angle(a.yaw-Math.atan2(-target.x,-target.z)),
          Math.atan2(target.y,Math.hypot(target.x,target.z))-a.pitch,true)
        return {...cmd,skyTarget:false}
      }
    }
    return {bodyAxes:true,bankKey,rudder,up,right:0}
  }
}
