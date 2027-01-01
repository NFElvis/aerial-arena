import {Quaternion,Vector3 as V} from 'three'
import {ahead,clamp,orientation,type Action,type Plane} from './core.ts'
import {SkyCursor} from './steering.ts'
import {smooth} from './e4/limits.ts'
import {isE8} from './e8/revision.ts'
import {SkyPilot} from './skyPilot.ts'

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
export function windowAxis(at:number,delta:number,size:number,height:number){
  const r=size*.5,x=at-r,prev=x-delta
  if(!delta||r<90||Math.max(Math.abs(x),Math.abs(prev))>r)return delta
  const extra=Math.max(0,compress(far)/sensitivity(height,0)-r*.94)
  const curve=(v:number)=>Math.sign(v)*Math.max(0,(Math.abs(v)/r-.59)/.35)**2
  return delta+extra*(curve(x)-curve(prev))
}

// E8 practice and the current raid build opt in at the human input boundary.
// Ordinary recordings, official cup seats and tours retain SkyCursor.
export class SkyDirection extends SkyCursor{
  enabled=true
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
  setDirection(d:V){
    this.active=true
    this.yaw=Math.atan2(-d.x,-d.z)
    this.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z))
  }
  preview(other:SkyCursor){
    const twin=other instanceof SkyDirection?other:new SkyDirection()
    twin.enabled=this.enabled
    twin.ride=this.ride
    return twin
  }
  override reset(){
    super.reset()
    this.auto=false;this.lastSwing=undefined;this.pilot.reset()
  }
  override resume(a:Plane){
    this.reset()
    super.resume(a)
  }
  // When return-to-arena takes the controls, let the cue and the orbit
  // converge together. Don't leave a hidden command waiting at handback.
  returning(a:Plane){
    if(!this.using(a)||!this.active){this.reset();return}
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
    this.pilot.reset();this.lastSwing=undefined
    this.setDirection(spherePoint(orientation(after,bank(after)),p.x,p.y))
  }
  override move(a:Plane,dx:number,dy:number,height:number,sens:number,roll=0,width=height*16/9,first=false){
    if(!this.using(a))return super.move(a,dx,dy,height,sens,roll,width,first)
    if(!Number.isFinite(dx+dy)||(!dx&&!dy))return
    if(this.auto){this.reset()}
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
    const f=sensitivity(height,a.zoom)
    const k=Math.min(1,compress(far)/Math.max(.00001,Math.hypot(x,y)*f))
    this.placeDirection(orientation(a,first?roll:a.horizon),x*f*k,-y*f*k)
    return {x:x*k,y:y*k}
  }
  override guide(a:Plane):Action{
    if(!this.using(a))return super.guide(a)
    if(this.auto){this.reset();return {}}
    if(!this.active)return {}
    const d=this.direction
    this.lastSwing=this.sightRotation(ahead(a),d)
    return this.pilot.command(a,d,this.protect)
  }
  get automatic(){return this.auto}
}
export function orbital(cursor:SkyCursor|null|undefined,a:Plane):cursor is SkyDirection{
  return cursor instanceof SkyDirection&&cursor.active&&cursor.using(a)
}
