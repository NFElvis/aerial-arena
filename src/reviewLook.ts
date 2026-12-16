import {angle,clamp} from './core.ts'
import {centerLook,type ViewAngles} from './chase.ts'

// Looking down brings the shoulder screens into the upper corners.
// Separate thresholds avoid shuffling controls during small corrections.
export function replayAtTop(pitch:number,wasAbove:boolean){
  return pitch<(wasAbove?.52:.42)
}

// A spectator can inspect a frozen cockpit with the mouse or a finger.
// This view is deliberately separate from live steering and the replay.
export class ReviewLook{
  angles:ViewAngles=[0,0]
  private distance=1
  private desired=1
  private external:boolean
  constructor(external=false){this.external=external}
  get pose():ViewAngles{
    return this.external?Object.assign([...this.angles] as [number,number],{distance:this.distance}):this.angles
  }
  restore(pose:ViewAngles){
    this.reset()
    this.angles=[pose[0],pose[1]]
    this.desired=this.distance=pose.distance??1
  }
  zoom(delta:number){
    if(this.external&&Number.isFinite(delta))
      this.desired=clamp(this.desired*Math.exp(clamp(delta,-200,200)*.0017),.62,2.6)
  }
  private drag?:{id:number,x:number,y:number,startX:number,startY:number,moved:boolean}
  private returning=false
  get dragging(){return this.drag!==undefined}
  reset(){
    this.drag=undefined;this.angles=[0,0];this.returning=false
    this.desired=this.distance=1
  }
  start(id:number,x:number,y:number){
    if(this.drag)return false
    this.drag={id,x,y,startX:this.angles[0],startY:this.angles[1],moved:false}
    this.returning=false
    return true
  }
  move(id:number,x:number,y:number,height:number){
    const d=this.drag
    if(!d||d.id!==id)return false
    const dx=x-d.x,dy=y-d.y
    if(!d.moved&&Math.hypot(dx,dy)<4)return false
    d.moved=true
    const scale=(this.external?3.95:3.6)/Math.max(440,height)
    this.angles=[angle(d.startX-dx*scale),clamp(d.startY+dy*scale,-1.46,1.39)]
    return true
  }
  end(id:number,cancel=false){
    if(!this.drag||this.drag.id!==id)return
    this.returning=!cancel&&!this.drag.moved
    if(this.returning)this.desired=1
    this.drag=undefined
  }
  step(dt:number){
    const moving=this.distance!==this.desired
    if(moving){
      this.distance+=(this.desired-this.distance)*(1-Math.exp(-18*dt))
      if(Math.abs(this.desired-this.distance)<.0005)this.distance=this.desired
    }
    if(!this.returning)return moving
    this.angles=centerLook(this.angles,dt)
    this.returning=!!(this.angles[0]||this.angles[1])
    return true
  }
}
