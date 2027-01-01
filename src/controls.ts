import {Euler,Quaternion} from 'three'
import {angle,clamp,orientation,type Action,type Plane} from './core.ts'
import {pointerBank,SkyCursor} from './steering.ts'
import {centerFraction,centerLook,type ViewAngles} from './chase.ts'
import {applyTriggers,type PadInput} from './gamepad.ts'
import {isE8} from './e8/revision.ts'
import type {Binding} from './bindings.ts'

type Pair=[number,number]
const directionKeys:Binding[]=['pull','dive','yawLeft','yawRight']

// Human controls only. The sky target, viewing angles and stored throttle
// have independent lifetimes. Program inputs go straight to the simulation.
export class FlightControls {
  keys=new Set<Binding>()
  cursor:SkyCursor&{returning?:(a:Plane)=>void,preview?:(other:SkyCursor)=>SkyCursor,
    continuous?:boolean,enabled?:boolean,viewFrame?:(a:Plane)=>Quaternion,handoff?:(a:Plane)=>void}
  constructor(cursor=new SkyCursor()){
    this.cursor=cursor
    if(this.cursor.continuous)this.maneuverLook=false
  }
  direct:Pair=[0,0]
  // In assisted keyboard flight, pitch/yaw keys free the mouse to look around.
  // Pilots may instead opt into queuing a new direction on key release.
  maneuverLook=true
  lookSensitivity=1
  private handTravel?:Pair
  private queued=false
  private get directAim(){return this.cursor.continuous&&this.cursor.enabled}
  springStick=false
  private pending?:{x:number,y:number,h:number,w:number,first:boolean,body:boolean}
  private overlayCursor=new SkyCursor()
  get aimingAfterKeys(){return (!!this.pending||this.queued)&&this.cursor.active}
  // A held offset follows the rendered pose between ticks. Do not write the
  // interpolated camera's direction back to the next simulation step.
  displayCursor(a:Plane){
    const p=this.pending
    if(!p||!this.cursor.active)return this.cursor
    if(this.cursor.preview)this.overlayCursor=this.cursor.preview(this.overlayCursor)
    this.overlayCursor.offset(a,p.x,p.y,p.h,pointerBank(a,p.body?6:0,false),p.w,p.first)
    return this.overlayCursor
  }
  // Expert mode has a virtual stick. Unlike a direction in the sky its
  // deflection is fixed to the aircraft. A small centre zone prevents drift.
  get stick():Pair{
    const [x,y]=this.direct
    const r=Math.hypot(x,y)
    if(r<=.045)return [0,0]
    const d=(Math.min(r,1)-.045)/.955
    const gain=d*(.42+.58*d)/r
    return [x*gain,y*gain]
  }
  look:Pair=[0,0]
  touchLook=false
  touchBoost=false
  private trimHeld=0
  private trimTaps=0
  touchTrim(key:'left'|'right'|'level',held:boolean){
    const bit=key==='left'?1:key==='right'?2:4
    if(held){this.trimHeld|=bit;this.trimTaps|=bit}
    else this.trimHeld&=~bit
  }
  clearTrim(){this.trimHeld=this.trimTaps=0}
  private anchor?:Quaternion
  private relative?:Quaternion
  private returningView=false
  // A key hold alone should follow the aircraft. Start a world-anchored
  // glance only after deliberate mouse travel, independently of sensitivity.
  private lookIntent?:Pair
  private axisTaps=new Set<Binding>()
  lever=0
  private taps=0

  clear(){
    this.keys.clear()
    this.touchBoost=false
    this.clearTrim()
    this.axisTaps.clear()
    this.resetAim()
    this.resetLook()
    this.taps=0
  }
  resetAim(){
    this.handTravel=undefined;this.queued=false
    this.pending=undefined
    this.cursor.reset()
    this.direct=[0,0]
  }
  resetLook(){
    this.touchLook=false
    this.lookIntent=this.maneuverLook&&this.override(false)?[0,0]:undefined
    this.anchor=this.relative=undefined
    this.returningView=false
    this.look=[0,0]
  }
  viewAngles(a:Plane):ViewAngles{
    if(this.anchor){
      const drag=new Quaternion().setFromEuler(new Euler(-this.look[1],this.look[0],0,'YXZ'))
      const mount=orientation(a,a.horizon)
      this.relative=mount.clone().invert().multiply(this.anchor).multiply(drag)
      if(this.directAim&&this.cursor.viewFrame)this.relative.multiply(this.cursor.viewFrame(a).invert()).multiply(mount)
    }
    if(!this.relative&&!this.returningView)return this.look
    return Object.assign([...this.look] as Pair,{relative:this.relative,returning:this.returningView})
  }
  private axis(pos:Binding,neg:Binding){
    const held=this.keys.has(pos)||this.keys.has(neg)
    const sample=held?this.keys:this.axisTaps
    return Number(sample.has(pos))-Number(sample.has(neg))
  }
  override(expert:boolean){
    return !expert&&directionKeys.some(k=>this.keys.has(k))
  }
  get freeLook(){return this.touchLook||this.keys.has('look')}
  looking(expert:boolean){return this.freeLook||this.maneuverLook&&this.override(expert)}
  down(code:Binding,expert:boolean){
    if(this.keys.has(code))return
    const overriding=this.override(expert)
    this.keys.add(code)
    if(directionKeys.includes(code)||code==='bankLeft'||code==='bankRight')this.axisTaps.add(code)
    if(this.looking(expert))this.returningView=false
    if(!overriding&&this.override(expert)&&this.maneuverLook&&!(this.freeLook&&this.anchor)){
      this.lookIntent=[0,0]
      this.anchor=undefined
    }
    if(!overriding&&this.override(expert)&&this.directAim){
      this.handTravel=[0,0];this.queued=false
    }else if(code==='centerAim'||(!overriding&&this.override(expert)))this.resetAim()
    // Include taps shorter than one simulation step without relying on OS repeat.
    if(code==='powerUp')this.taps|=1
    if(code==='powerDown')this.taps|=2
  }
  wheel(deltaY:number){
    if(deltaY)this.lever=clamp(this.lever-Math.sign(deltaY)*.1)
  }
  resumePower(a:Plane){
    this.lever=a.savedLever??a.lever
  }
  throttle(){
    const up=this.keys.has('powerUp')||!!(this.taps&1)
    const down=this.keys.has('powerDown')||!!(this.taps&2)
    this.taps=0
    // One percentage point per 60 Hz tick. Shift never writes to this lever.
    if(up!==down)this.lever=clamp(this.lever+(up ? .02 : -.02))
    return this.lever
  }
  // Only the camera reads a glance. Wrap at the rear instead of hitting a
  // hard stop. Hold a sky direction through a turn in the chase view.
  glance(a:Plane,horizontal:number,vertical:number,chase:boolean){
    if(chase&&!this.anchor){
      const mount=orientation(a,a.horizon)
      if(this.directAim&&this.cursor.viewFrame){
        this.anchor=this.cursor.viewFrame(a)
        if(this.relative)this.anchor.premultiply(mount.clone().multiply(this.relative).multiply(mount.invert()))
      }else{
        this.anchor=mount
        if(this.relative)this.anchor.multiply(this.relative)
      }
      this.look=[0,0]
    }
    this.returningView=false
    const limit=chase?1.555:1.49
    this.look[0]=angle(this.look[0]-horizontal)
    this.look[1]=clamp(this.look[1]+vertical,-limit,limit)
    if(chase)this.viewAngles(a)
  }
  // While a pitch/yaw key is down, keyboard commands alone reach physics.
  // Deliberate mouse travel prepares a visible offset for release. It
  // follows the nose instead of accumulating a stale direction through a loop.
  private preview(a:Plane){
    const p=this.pending
    if(!p)return
    if(Math.hypot(p.x,p.y)<Math.max(5,p.h*.008)){
      this.cursor.reset()
      return
    }
    const bank=pointerBank(a,p.body?6:0,false)
    Object.assign(p,this.cursor.offset(a,p.x,p.y,p.h,bank,p.w,p.first))
  }
  pointer(a:Plane,dx:number,dy:number,height:number,sens:number,bank:number,expert:boolean,chase=true,width=height*16/9,body=false){
    if((!dx&&!dy)||this.keys.has('centerAim'))return
    if(this.looking(expert)){
      if(this.lookIntent&&!this.freeLook){
        this.lookIntent[0]+=dx;this.lookIntent[1]+=dy
        const [x,y]=this.lookIntent
        const distance=Math.hypot(x,y),threshold=clamp(height*.008,5,12)
        if(distance<=threshold)return
        // Consume the dead zone only once. A slow drag and a single large
        // event produce the same motion without a jump at the threshold.
        dx=x*(1-threshold/distance);dy=y*(1-threshold/distance)
      }
      this.lookIntent=undefined
      const scale=this.cursor.continuous ? .11*Math.PI/180*this.lookSensitivity : 3.95*sens/Math.max(440,height)
      this.glance(a,dx*scale,dy*scale,chase)
      return
    }
    if(a.returnTurn||a.returnDive||this.keys.has('level'))return
    if(this.override(expert)){
      if(this.directAim&&isE8(a)){
        // Keyboard owns the control surfaces. Deliberate mouse motion edits
        // the same world target that will guide the aircraft on key release.
        if(this.handTravel){
          this.handTravel[0]+=dx;this.handTravel[1]+=dy
          if(Math.hypot(...this.handTravel)<4)return
          dx=this.handTravel[0];dy=this.handTravel[1]
          this.handTravel=undefined
        }
        this.queued=true
        this.cursor.move(a,dx,dy,height,sens,chase?pointerBank(a,0,false):bank,width,!chase)
        return
      }
      const {x,y}=this.pending??{x:0,y:0}
      this.pending={x:x+dx*sens,y:y+dy*sens,h:height,w:width,first:!chase,body}
      this.preview(a)
      return
    }
    if(this.pending){this.preview(a);this.pending=undefined}
    // A new mouse sample after a sub-tick key tap wins. A tap that has
    // no later steering input still reaches one simulation step.
    if(!expert&&this.axisTaps.size)for(const k of directionKeys)this.axisTaps.delete(k)
    if(expert){
      const scale=(this.springStick?16.2:8)*sens/Math.max(440,height)*(1-.58*a.zoom)
      const x=this.direct[0]+dx*scale,y=this.direct[1]-dy*scale
      if(this.springStick)this.direct=[clamp(x),clamp(y)]
      else{
        const r=Math.max(1,Math.hypot(x,y))
        this.direct=[x/r,y/r]
      }
    }else this.cursor.move(a,dx,dy,height,sens,chase?pointerBank(a,0,false):bank,width,!chase)
  }
  center(dt:number,expert:boolean){
    if(!this.looking(expert))this.lookIntent=undefined
    else if(!this.lookIntent||this.freeLook){this.returningView=false;return}
    this.anchor=undefined
    const steering=this.cursor.active&&!expert
    if(this.relative){
      const home=new Quaternion(),r=this.relative.angleTo(home)
      const remaining=centerFraction(r,dt,steering)
      if(!remaining){this.resetLook();return}
      this.relative.slerp(home,1-remaining)
    }
    if(this.look[0]||this.look[1])this.look=centerLook(this.look,dt,steering)
    this.returningView=!!(this.relative||this.look[0]||this.look[1])
  }
  steer(a:Plane,expert:boolean,stick:Pair,pad?:PadInput):Action{
    // Stick movement or yaw takes over steering. Triggers and face buttons
    // alone leave the sky cursor untouched.
    const steering=!!pad&&!!(pad.right||pad.up||pad.yaw)
    if(steering){
      this.resetAim()
      stick=[pad.right,pad.up]
    }
    // Touch pedals belong to expert steering and never release a physical
    // Q/E key. Keep a quick tap even if both edges fall between two steps.
    const trim=expert?this.trimHeld|this.trimTaps:0
    this.trimTaps=0
    const rudder=clamp(this.axis('yawRight','yawLeft')+(pad?.yaw??0)+Number(!!(trim&2))-Number(!!(trim&1)))
    const vertical=this.axis('pull','dive')
    const bankKey=this.axis('bankRight','bankLeft')
    const level=this.keys.has('level')||!!pad?.level||!!(trim&4)
    if(level)expert=false
    const held=this.override(expert)
    const keyboard=held||(!expert&&this.axisTaps.size>0&&directionKeys.some(k=>this.axisTaps.has(k)))
    this.axisTaps.clear()
    const returning=a.returnTurn||a.returnDive
    if(!keyboard||returning||expert||stick[0]||stick[1]){this.handTravel=undefined;this.queued=false}
    if(returning&&!level&&!this.keys.has('centerAim')&&this.cursor.returning){
      this.pending=undefined;this.direct=[0,0];this.cursor.returning(a)
    }else if(level||returning||this.keys.has('centerAim'))this.resetAim()
    else if(expert||stick[0]||stick[1]){
      this.pending=undefined;this.cursor.reset()
    }else if(this.pending){
      this.preview(a)
      if(!held)this.pending=undefined
    }else if(keyboard&&this.directAim&&this.cursor.handoff){
      if(!this.queued)this.cursor.handoff(a)
    }else if(keyboard)this.resetAim()
    let guide:Action
    if(expert){
      const [roll,pitch]=this.springStick?this.direct:this.stick
      guide={right:bankKey||stick[0]||roll,up:vertical||stick[1]||pitch}
      if(this.springStick){this.direct[0]*=.89;this.direct[1]*=.89}
    }else if(!returning&&!keyboard&&this.cursor.active)guide=this.cursor.guide(a)
    else guide={right:stick[0],up:vertical+stick[1]}
    let yaw=rudder
    // Classic flight applies yaw directly. Split only a player's pointer
    // command here so that the original authored tours retain their timing.
    if(!a.realistic&&this.cursor.active&&!bankKey&&guide.cursorX!==undefined){
      const t=clamp((Math.abs(guide.cursorX)-.017)/.38,0,1)
      const bank=t*t*(3-2*t)
      const effort=guide.right??0
      yaw=clamp(effort*1.31/.88,-.72,.72)*(1-bank)
      guide.right=effort*bank
    }
    // A shoulder button alone behaves like Q/E, even while banked. Do
    // not take away assisted steering when the left stick is also in use.
    const pedalsOnly=!!pad?.yaw&&!pad.right&&!pad.up
    const action:Action & {mouseAssist?:boolean}={...guide,bankKey:bankKey||guide.bankKey||0,rudder:yaw||guide.rudder||0,bodyAxes:!!guide.bodyAxes||keyboard||(!expert&&pedalsOnly),level,manual:expert,
      lever:this.throttle(),boost:false}
    // Keep this hint on live E8 sky targets only. Fixed-width comparison
    // runs and program pointer commands keep their own control law.
    if(guide.skyTarget&&this.cursor.wide&&!bankKey&&isE8(a))action.mouseAssist=true
    applyTriggers(action,this.touchBoost||this.keys.has('boost')?1:pad?.power??0,a.throttle)
    return action
  }
}
