import {Euler,Quaternion} from 'three'
import {angle,assist,clamp,orientation,relative,type Action,type Plane} from './core.ts'
import {inSight} from './sight.ts'
import {pointerBank,SkyCursor} from './steering.ts'
import {centerFraction,centerLook,type ViewAngles} from './chase.ts'
import {applyTriggers,type PadInput} from './gamepad.ts'
import type {Binding} from './bindings.ts'
import {EASE_LIMIT} from './flight.ts'

type Pair=[number,number]
const directionKeys:Binding[]=['pull','dive','yawLeft','yawRight']

// Both the follow button and the target camera require line of sight.
// Steering reads a simulation step, the camera reads its interpolated pair.
export function followVisible(a:Plane,b:Plane){
  return b.life>0&&inSight(a,b)?assist(relative(a,b)):undefined
}

// Human controls only. The sky target, viewing angles and stored throttle
// have independent lifetimes. Program inputs go straight to the simulation.
export class FlightControls {
  keys=new Set<Binding>()
  cursor=new SkyCursor()
  direct:Pair=[0,0]
  look:Pair=[0,0]
  private anchor?:Quaternion
  private relative?:Quaternion
  private returningView=false
  private axisTaps=new Set<Binding>()
  following=false
  lever=0
  private taps=0

  clear(){
    this.keys.clear()
    this.axisTaps.clear()
    this.resetAim()
    this.resetLook()
    this.taps=0
    this.following=false
  }
  resetAim(){
    this.cursor.reset()
    this.direct=[0,0]
  }
  resetLook(){
    this.anchor=this.relative=undefined
    this.returningView=false
    this.look=[0,0]
  }
  viewAngles(a:Plane):ViewAngles{
    if(this.anchor){
      const drag=new Quaternion().setFromEuler(new Euler(-this.look[1],this.look[0],0,'YXZ'))
      this.relative=orientation(a,a.horizon).invert().multiply(this.anchor).multiply(drag)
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
  looking(expert:boolean){
    return this.keys.has('look')||this.override(expert)
  }
  down(code:Binding,expert:boolean){
    if(this.keys.has(code))return
    this.keys.add(code)
    if(directionKeys.includes(code)||code==='bankLeft'||code==='bankRight')this.axisTaps.add(code)
    if(this.looking(expert))this.returningView=false
    if(this.override(expert))this.resetAim()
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
  pointer(a:Plane,dx:number,dy:number,height:number,sens:number,bank:number,expert:boolean,chase=true,width=height*16/9){
    if(!dx&&!dy)return
    if(this.looking(expert)){
      // A rightward drag looks right. Wrap at the rear instead of hitting
      // a hard stop. Keep the vertical axis just short of the poles.
      const scale=3.95*sens/Math.max(440,height)
      if(chase){
        // Hold the observed direction in the sky, even while the pilot is
        // pulling up. With no mouse movement the normal chase view remains.
        if(!this.anchor){
          this.anchor=orientation(a,a.horizon)
          if(this.relative)this.anchor.multiply(this.relative)
          this.look=[0,0]
        }
        this.look[0]=angle(this.look[0]-dx*scale)
        this.look[1]=clamp(this.look[1]+dy*scale,-1.555,1.555)
        this.viewAngles(a)
      }else{
        this.look[0]=angle(this.look[0]-dx*scale)
        this.look[1]=clamp(this.look[1]+dy*scale,-1.49,1.49)
      }
      return
    }
    if(a.returnTurn||a.returnDive||this.keys.has('level')||(this.keys.has('follow')&&this.following))return
    // A new mouse sample after a sub-tick key tap wins. A tap that has
    // no later steering input still reaches one simulation step.
    if(!expert&&this.axisTaps.size)for(const k of directionKeys)this.axisTaps.delete(k)
    if(expert){
      const scale=16.2*sens/Math.max(440,height)*(1-.58*a.zoom)
      this.direct[0]=clamp(this.direct[0]+dx*scale)
      this.direct[1]=clamp(this.direct[1]-dy*scale)
    }else this.cursor.move(a,dx,dy,height,sens,chase?pointerBank(a,0,false):bank,width,!chase)
  }
  center(dt:number,expert:boolean){
    if(this.looking(expert)){this.returningView=false;return}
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
  steer(a:Plane,expert:boolean,stick:Pair,follow?:Action,pad?:PadInput):Action{
    // Stick movement or yaw takes over steering. Triggers and face buttons
    // alone leave the sky cursor and assisted follow untouched.
    const steering=!!pad&&!!(pad.right||pad.up||pad.yaw)
    if(steering){
      this.resetAim()
      stick=[pad.right,pad.up]
    }
    const rudder=clamp(this.axis('yawRight','yawLeft')+(pad?.yaw??0))
    const vertical=this.axis('pull','dive')
    const bankKey=this.axis('bankRight','bankLeft')
    const level=this.keys.has('level')
    const keyboard=this.override(expert)||(!expert&&this.axisTaps.size>0&&directionKeys.some(k=>this.axisTaps.has(k)))
    this.axisTaps.clear()
    this.following=!!follow&&!keyboard&&!level&&!steering
    const returning=a.returnTurn||a.returnDive
    if(this.following||level||keyboard||returning)this.resetAim()
    else if(expert||stick[0]||stick[1])this.cursor.reset()
    let guide:Action
    if(this.following)guide=follow!
    else if(expert){
      guide={right:bankKey+stick[0]+this.direct[0],up:vertical+stick[1]+this.direct[1]}
      this.direct[0]*=.89;this.direct[1]*=.89
    }else if(this.cursor.active)guide=this.cursor.guide(a)
    else guide={right:stick[0],up:vertical+stick[1]}
    const manual=expert&&!this.following
    let yaw=this.following?0:rudder
    // Classic flight applies yaw directly. Split only a player's pointer
    // command here so that the original authored tours retain their timing.
    if(!a.realistic&&this.cursor.active&&!this.following&&!bankKey&&guide.cursorX!==undefined){
      const t=clamp((Math.abs(guide.cursorX)-.017)/.38,0,1)
      const bank=t*t*(3-2*t)
      const effort=guide.right??0
      yaw=clamp(effort*1.31/.88,-.72,.72)*(1-bank)
      guide.right=effort*bank
    }
    const demand=Math.hypot(manual?0:guide.right??0,guide.up??0,.65*yaw)
    const scale=this.keys.has('ease')&&!level&&demand>EASE_LIMIT?EASE_LIMIT/demand:1
    // Limit the pull at the input layer. Do not shorten a mouse destination,
    // reduce expert roll authority, or alter throttle and ground recovery.
    if(scale<1)guide={...guide,right:manual?guide.right:(guide.right??0)*scale,up:(guide.up??0)*scale}
    if(scale<1&&a.realistic&&guide.cursorX!==undefined)guide.cursorLimit=EASE_LIMIT
    // A shoulder button alone behaves like Q/E, even while banked. Do
    // not take away assisted steering when the left stick is also in use.
    const pedalsOnly=!!pad?.yaw&&!pad.right&&!pad.up
    const action:Action={...guide,bankKey,rudder:yaw*scale,bodyAxes:keyboard||(!expert&&pedalsOnly),level,manual,
      lever:this.throttle(),boost:false}
    applyTriggers(action,this.keys.has('boost')?1:pad?.power??0,a.throttle)
    return action
  }
}
