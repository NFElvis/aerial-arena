import {Quaternion,Vector3 as V} from 'three'
import {ahead,clamp,orientation,type Action,type Plane} from './core.ts'
import {SkyCursor} from './steering.ts'
import {smooth} from './e4/limits.ts'
import {isE8} from './e8/revision.ts'
import {SkyPilot} from './skyPilot.ts'

declare const R122_EDITION:boolean
export const continuousAim=typeof R122_EDITION!=='undefined'&&R122_EDITION
// Preserve R12.1's small-command scale at 1080p at every viewport size.
// The physical gesture for an angle is independent of nose error, FOV
// animation, window bounds and device report frequency.
export const aimRadians=1.24/1080
function directScale(zoom:number){return aimRadians*(1-.58*zoom)}
const forward=()=>new V(0,0,-1)
function turn(x:number,y:number){
  const arc=Math.hypot(x,y)
  if(!arc)return new Quaternion()
  const f=Math.sin(.5*arc)/arc
  return new Quaternion(y*f,-x*f,0,Math.cos(.5*arc))
}

// One angular chart for every aspect ratio. A target on the sky has no
// depth. Neither the landscape, a selected target nor the sight ray casts
// can edit it. Round trips use great-circle distance from the nose.
const far=171*Math.PI/180
const start=.385,stretch=20,speed=5.6
const knee=(speed-1)/(2*stretch)
const joint=start+knee+stretch*knee*knee
function expand(r:number){
  // Match both value and slope at the joins. Small strokes stay linear.
  // A bounded far-field gain prevents a tiny nudge becoming a huge pan.
  if(r>start+knee)return joint+(r-start-knee)*speed
  const d=Math.max(0,r-start)
  return r+stretch*d*d
}
function compress(r:number){
  if(r<=start)return r
  if(r>joint)return start+knee+(r-joint)/speed
  return start+(Math.sqrt(1+4*stretch*(r-start))-1)/(2*stretch)
}
export function sphereOffset(q:Quaternion,d:V){
  const p=d.clone().applyQuaternion(q.clone().invert())
  const l=Math.hypot(p.x,p.y),arc=Math.atan2(l,-p.z)
  return {x:l>1e-10?p.x*arc/l:arc,y:l>1e-10?p.y*arc/l:0,arc}
}
export function spherePoint(q:Quaternion,x:number,y:number){
  const r=Math.hypot(x,y),k=r>1e-12?Math.sin(r)/r:1
  return new V(x*k,y*k,-Math.cos(r)).applyQuaternion(q).normalize()
}
export function skyFrom(yaw:number,pitch:number){
  return new V(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
}
const sensitivity=(h:number,zoom:number)=>(1-.58*zoom)*1.24/Math.max(340,h)

// Without pointer lock the short edge of a window used to end a vertical
// gesture. Expand only the outer part on each axis. Compute differences
// of two endpoints, so splitting a drag into more events adds no motion.
export function windowAxis(at:number,delta:number,size:number,height:number,direct=continuousAim){
  if(direct)return delta
  const r=size*.5,x=at-r,prev=x-delta
  if(!delta||r<90||Math.max(Math.abs(x),Math.abs(prev))>r)return delta
  const extra=Math.max(0,compress(far)/sensitivity(height,0)-r*.94)
  const curve=(v:number)=>Math.sign(v)*Math.max(0,(Math.abs(v)/r-.59)/.35)**2
  return delta+extra*(curve(x)-curve(prev))
}

// E8 practice and the current raid build opt in at the human input boundary.
// Ordinary recordings, official cup seats and tours retain SkyCursor.
export class SkyDirection extends SkyCursor{
  continuous=continuousAim
  enabled=true
  // The sight has its own up and right vectors. Parallel transport them
  // along the pointer's great circle, even for a stroke through a pole.
  // The airframe catching up must never scale a later mouse sample.
  private bearing?:Quaternion
  private still=0
  private easing?:Quaternion
  private lensCap=.21
  private tangent?:V
  private frame(a:Plane,d:V){
    const q=this.bearing
    if(!q)return new Quaternion().setFromUnitVectors(ahead(a),d).multiply(orientation(a,a.horizon))
    // A pause, replay hand-off or external reset can set yaw/pitch directly.
    return new Quaternion().setFromUnitVectors(forward().applyQuaternion(q),d).multiply(q)
  }
  // Use the same pre-glance frame for free look and camera orbit. The cap
  // is a lens property and can affect observation only, never guidance.
  viewFrame(a:Plane,d=this.direction,cap=this.lensCap){
    if(!this.active||!this.using(a))return orientation(a,a.horizon)
    this.lensCap=cap
    const nose=ahead(a),axis=nose.clone().cross(d),arc=Math.atan2(axis.length(),nose.dot(d))
    const rim=.55*cap,edge=Math.PI-arc
    const residual=arc<=rim?arc:(rim+(cap-rim)*Math.tanh((arc-rim)/(cap-rim)))*Math.sin(Math.min(Math.PI/2,edge*.76))
    const frame=this.frame(a,d)
    if(axis.lengthSq()>1e-15)frame.premultiply(new Quaternion().setFromAxisAngle(axis.normalize(),-residual))
    return frame
  }
  // With keyboard-only manoeuvres the old direction must not steer the jet
  // after release. Reacquire the nose softly, unless new mouse travel arrives.
  handoff(a:Plane){
    if(!this.continuous||!this.using(a)||!this.active){this.reset();return}
    const mount=orientation(a,a.horizon)
    if(!this.easing){
      this.pilot.reset()
      this.easing=mount.clone().invert().multiply(this.frame(a,this.direction))
    }
    const home=new Quaternion(),r=this.easing.angleTo(home)
    if(r<.002){this.reset();return}
    this.easing.slerp(home,Math.min(.22,.115/r))
    this.bearing=mount.multiply(this.easing)
    this.setDirection(forward().applyQuaternion(this.bearing))
  }
  private pan(a:Plane,x:number,y:number,roll:number,first:boolean,relative=false){
    const q=!relative&&this.active?this.frame(a,this.direction):orientation(a,a.horizon)
    const delta=first?roll-a.horizon:0
    const u=x*Math.cos(delta)-y*Math.sin(delta),v=y*Math.cos(delta)+x*Math.sin(delta)
    // Keep the turn side at exact six o'clock, including a single large
    // event from straight ahead. No shortest-yaw branch at the zenith.
    if(!this.active||relative)this.tangent=new V(u,v,0).applyQuaternion(q).normalize()
    this.bearing=q.multiply(turn(u,v)).normalize()
    this.easing=undefined;this.still=0
    this.setDirection(forward().applyQuaternion(q))
  }
  private followFrame(a:Plane,d:V){
    const q=this.frame(a,d),nose=ahead(a),dot=clamp(nose.dot(d))
    // The transported frame can accumulate roll over a closed loop. Ease
    // it back to the chase horizon, only as the nose returns to the sight.
    // Never level a moving pointer under the hand.
    if(this.still>8&&dot>.24){
      const home=new Quaternion().setFromUnitVectors(nose,d).multiply(orientation(a,a.horizon))
      const err=q.angleTo(home)
      if(err>1e-8)q.slerp(home,smooth(dot,.24,.94)*Math.min(.13,.035/err))
    }
    this.bearing=q
    this.still++
    const actual=d.clone().addScaledVector(nose,-dot)
    if(dot>-.963||!this.tangent){
      if(actual.lengthSq()>1e-12)this.tangent=actual.normalize()
      return d
    }
    // At the antipode a one-count correction must not choose a new
    // rolling plane. Complete this part of the turn on the entry side.
    const t=this.tangent.clone().addScaledVector(nose,-nose.dot(this.tangent))
    if(t.lengthSq()<1e-10)return d
    t.normalize()
    if(actual.dot(t)>.01)return d
    return t.multiplyScalar(.08).sub(nose).normalize()
  }
  protect=true
  ride=1
  private pilot=new SkyPilot()
  private lastSwing?:Quaternion
  // Near directly aft a shortest rotation is ill-conditioned. Carry the
  // previous viewing plane through that region and pay off any roll over
  // the way back. Render frames can read it but cannot advance its clock.
  sightRotation(nose:V,dest:V){
    const dot=clamp(nose.dot(dest))
    const free=new Quaternion().setFromUnitVectors(nose,dest)
    if(!this.lastSwing)return free
    const from=nose.clone().applyQuaternion(this.lastSwing)
    const aligned=new Quaternion().setFromUnitVectors(from,dest).multiply(this.lastSwing)
    const diff=aligned.angleTo(free)
    if(diff<.03)return free
    const weight=smooth(dot,-.992,-.88)
    const step=.056+.058*smooth(dot,-.9,.65)
    return aligned.slerp(free,weight*Math.min(1,step/diff))
  }
  private auto=false
  private heldX=0
  private heldY=0
  using(a:Plane){return this.enabled&&isE8(a)}
  get direction(){return skyFrom(this.yaw,this.pitch)}
  savePoint(){
    const point={yaw:this.yaw,pitch:this.pitch}
    if(!this.continuous)return point
    // Yaw and pitch alone lose the tangent frame after a vertical pass.
    return {...point,bearing:this.bearing?.clone(),tangent:this.tangent?.clone(),
      easing:this.easing?.clone(),still:this.still}
  }
  setDirection(d:V){
    this.active=true
    this.yaw=Math.atan2(-d.x,-d.z)
    this.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z))
  }
  preview(other:SkyCursor){
    const twin=other instanceof SkyDirection?other:new SkyDirection()
    twin.enabled=this.enabled;twin.continuous=this.continuous
    twin.ride=this.ride
    return twin
  }
  override reset(){
    super.reset()
    this.auto=false;this.lastSwing=this.bearing=this.tangent=this.easing=undefined
    this.still=0;this.pilot.reset()
  }
  override resume(a:Plane){
    this.reset()
    super.resume(a)
  }
  // When return-to-arena takes the controls, let the cue and the orbit
  // converge together. Don't leave a hidden command waiting at handback.
  returning(a:Plane){
    if(!this.using(a)||!this.active){this.reset();return}
    if(this.continuous){this.auto=true;this.handoff(a);return}
    const q=orientation(a,a.horizon)
    if(!this.auto){
      const p=sphereOffset(q,this.direction)
      this.heldX=p.x;this.heldY=p.y
      this.pilot.reset();this.auto=true
    }
    const r=Math.hypot(this.heldX,this.heldY)
    if(r<.0006){this.reset();return}
    const f=1-Math.min(.082/r,.158)
    this.heldX*=f;this.heldY*=f
    this.setDirection(spherePoint(q,this.heldX,this.heldY))
    this.lastSwing=this.sightRotation(ahead(a),this.direction)
  }
  override rebase(before:Plane,after:Plane,w:number,h:number,mode:number,steady:boolean){
    if(!this.using(after))return super.rebase(before,after,w,h,mode,steady)
    if(!this.active)return
    const bank=(a:Plane)=>steady?a.horizon:mode===6?a.bank+a.spin:
      a.horizon+a.cameraBank*(1-.51*a.zoom)*Math.min(1,w/h)*.62*clamp(this.ride,0,1.35)
    const p=sphereOffset(orientation(before,bank(before)),this.direction)
    if(this.continuous){
      const delta=orientation(after,bank(after)).multiply(orientation(before,bank(before)).invert())
      // The eye applies cockpit roll after the sky frame. On respawn its
      // new bank is usually zero; retain the old screen-relative tilt once,
      // instead of rotating the cue a second time around the sight axis.
      const roll=bank(before)-before.horizon-bank(after)+after.horizon
      this.bearing=this.frame(before,this.direction).premultiply(delta)
        .multiply(new Quaternion().setFromAxisAngle(new V(0,0,1),roll))
      this.tangent?.applyQuaternion(delta)
      if(this.easing)this.easing=orientation(after,after.horizon).invert().multiply(this.bearing)
    }
    this.pilot.reset();this.lastSwing=undefined
    this.setDirection(spherePoint(orientation(after,bank(after)),p.x,p.y))
  }
  override move(a:Plane,dx:number,dy:number,height:number,sens:number,roll=0,width=height*16/9,first=false){
    if(!this.using(a))return super.move(a,dx,dy,height,sens,roll,width,first)
    if(!Number.isFinite(dx+dy)||(!dx&&!dy))return
    if(this.auto){
      if(this.continuous)this.auto=false
      else this.reset()
    }
    if(this.continuous){
      const k=directScale(a.zoom)*sens
      this.pan(a,dx*k,-dy*k,roll,first)
      return
    }
    const q=orientation(a,first?roll:a.horizon)
    const d=this.active?this.direction:ahead(a)
    const p=sphereOffset(q,d)
    const scale=sensitivity(height,a.zoom)*sens
    const f=p.arc?compress(p.arc)/p.arc:1
    const x=p.x*f+dx*scale,y=p.y*f-dy*scale
    this.placeDirection(q,x,y,p.arc)
  }
  private placeDirection(q:Quaternion,x:number,y:number,old=0){
    const r=Math.hypot(x,y)
    // Preserve a point carried beyond the drag stop by the airframe.
    // Leave a small margin at the antipode, where a turn has no unique side.
    const k=r?Math.min(Math.max(far,old),expand(r))/r:1
    this.setDirection(spherePoint(q,x*k,y*k))
  }
  override offset(a:Plane,x:number,y:number,height:number,roll:number,width:number,first:boolean){
    if(!this.using(a))return super.offset(a,x,y,height,roll,width,first)
    if(this.continuous){
      const k=directScale(a.zoom)
      this.pan(a,x*k,-y*k,roll,first,true)
      return {x,y}
    }
    const f=sensitivity(height,a.zoom)
    const k=Math.min(1,compress(far)/Math.max(.00001,Math.hypot(x,y)*f))
    this.placeDirection(orientation(a,first?roll:a.horizon),x*f*k,-y*f*k)
    return {x:x*k,y:y*k}
  }
  override guide(a:Plane):Action{
    if(!this.using(a))return super.guide(a)
    if(this.auto){
      if(!this.continuous){this.reset();return {}}
      this.auto=false
    }
    if(!this.active)return {}
    if(this.easing){this.handoff(a);return {}}
    const d=this.direction
    if(this.continuous)return this.pilot.command(a,this.followFrame(a,d),this.protect)
    this.lastSwing=this.sightRotation(ahead(a),d)
    return this.pilot.command(a,d,this.protect)
  }
  get automatic(){return this.auto}
}
export function orbital(cursor:SkyCursor|null|undefined,a:Plane):cursor is SkyDirection{
  return cursor instanceof SkyDirection&&cursor.active&&cursor.using(a)
}
