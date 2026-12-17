import {Matrix4,Quaternion,Vector3,type PerspectiveCamera} from 'three'
import {clamp,position,type Plane} from './core.ts'
import {inSight} from './sight.ts'
import {clearBoom} from './chase.ts'
import {fleet} from './fleet.ts'

// Both Y gestures share one clock. A release after the threshold is never
// a tap, even when no frame was drawn while the button was held.
const holdMs=220
export class ViewHold {
  private pad=-1
  private since:number|null=null
  private ready=false
  cycleTarget=false
  active=false
  reset(){
    this.pad=-1
    this.since=null
    this.ready=this.cycleTarget=this.active=false
  }
  held(pad:Gamepad|null|undefined,now:number){
    if(!pad){this.reset();return false}
    if(this.pad!==pad.index){this.reset();this.pad=pad.index}
    this.cycleTarget=false
    if(!pad.buttons[3]?.pressed){
      this.cycleTarget=this.since!==null&&now-this.since<holdMs
      this.ready=true
      this.since=null
    }else if(this.ready)this.since??=now
    this.active=this.since!==null&&now-this.since>=holdMs
    return this.active
  }
}

const sky=new Vector3(0,1,0)
const origin=new Vector3()

// Render-only orbit. The input planes are the same interpolated pair
// used for the two meshes. Reading the next physics tick here shakes the
// aircraft in the frame, even when the camera distance is constant.
export class TargetView {
  active=false
  private last=0
  private blend=0
  private rotation=new Quaternion()
  private up=sky.clone()
  private framing=new Vector3()

  reset(){
    this.active=false
    this.blend=0
    this.up.copy(sky)
  }

  // Start from the regular chase pose on each draw. Interpolate the camera
  // orientation and its LOCAL offset, never the absolute position in space.
  apply(cam:PerspectiveCamera,a:Plane,b:Plane,time:number,held:boolean,visible=held&&inSight(a,b)){
    held=held&&visible
    if(!held&&!this.active)return
    const own=position(a)
    if(!this.active){
      this.rotation.copy(cam.quaternion)
      this.last=time
      this.active=true
    }
    const dt=clamp(time-this.last,0,.05)
    this.last=time
    this.blend=clamp(this.blend+(held?1:-1)*dt*6,0,1)
    const mix=this.blend**2*(3-2*this.blend)
    const chase=cam.quaternion.clone()
    const offset=cam.position.clone().sub(own).applyQuaternion(chase.clone().invert())
    // Losing sight uses only our own chase pose and the last visible
    // framing. Never update the orbit from a hidden opponent's position.
    let goal=chase
    if(held){
      const toward=position(b).sub(own)
      if(toward.lengthSq()<.0001){this.reset();return}
      goal=this.frame(cam,a,toward,dt)
    }
    this.rotation.rotateTowards(goal,dt*10)
    if(!held&&!mix&&this.rotation.angleTo(chase)<1e-6){this.reset();return}
    cam.quaternion.copy(this.rotation)
    offset.lerp(this.framing,mix)
    cam.position.copy(own).add(offset.applyQuaternion(cam.quaternion))
    cam.up.copy(sky).applyQuaternion(cam.quaternion)
    clearBoom(cam,a,3.4)
  }

  private frame(cam:PerspectiveCamera,a:Plane,toward:Vector3,dt:number){
    const range=toward.length(),forward=toward.multiplyScalar(1/range)
    // Transport up through vertical passes instead of flipping a world-up
    // lookAt at the pole. Gently level the horizon away from the pole.
    this.up.projectOnPlane(forward)
    if(this.up.lengthSq()<1e-8){
      if(Math.abs(forward.y)>.9)this.up.set(0,0,1)
      else this.up.copy(sky)
      this.up.projectOnPlane(forward)
    }
    this.up.normalize()
    const right=forward.clone().cross(this.up)
    const roll=Math.atan2(right.y,this.up.y)
    this.up.applyAxisAngle(forward,clamp(roll,-dt,dt)*(1-forward.y**2))

    // Keep our aircraft below centre and the other aircraft on centre.
    // In camera space the vector between them then has vertical part h.
    // Compensate for zoom and changes of lens so the wings stay in frame.
    const halfHeight=18.5*fleet[a.jet].distance*Math.max(1,1.34/cam.aspect)
    const distance=halfHeight/Math.tan(cam.fov*Math.PI/360)
    const h=Math.min(range*.3,halfHeight*.45)
    const ray=forward.multiplyScalar(Math.sqrt(1-(h/range)**2)).addScaledVector(this.up,-h/range)
    this.framing.set(0,h,distance)
    return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(origin,ray,this.up))
  }
}
