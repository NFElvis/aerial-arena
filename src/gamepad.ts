import type {Action} from './core.ts'

// The launch notice, HUD and mapping page describe the same stick clicks.
export const padFlareChord='同按 L3 + R3'
export const padLaunchHint='↑ 装填 · ↓ 襟翼 · X 换组 · ← 双岚联动 · '+padFlareChord+' 释放诱饵 · Start 暂停'

// Standard browser mapping only. Unknown controllers keep their own layout.
export type PadInput={
  right:number,up:number,yaw:number,power:number,
  fire:boolean,missile:boolean,flare:boolean,cycleStore:boolean,swapPod:boolean,level:boolean
  toggleFlaps:boolean,reload:boolean
}

function axis(value=0,dead=.08){
  if(!Number.isFinite(value))return 0
  const x=Math.sign(value)*Math.min(1,Math.max(0,Math.abs(value)-dead)/(1-dead))
  return .35*x+.65*x*x*x
}
const trigger=(value=0)=>Number.isFinite(value)?Math.min(1,Math.max(0,value-.05)/.95):0

export function pads(source:Navigator){
  try{return source.getGamepads?.()??[]}
  catch{return []}
}
export function standardPad(source:Navigator,index=-1){
  return pads(source).find(p=>p?.connected&&p.mapping==='standard'&&(index<0||index===p.index))
}

// Shift and full right trigger use the same spool threshold. Preserve the
// selected setting separately so a replay can restore it after release.
export function applyTriggers(action:Action,power:number,throttle:number){
  if(!power)return
  const selected=action.savedLever??action.lever??0
  action.savedLever=selected
  if(power>.9){
    action.lever=1
    action.boost=throttle>=.99
  }else{
    action.lever=selected+power*(power>0?1-selected:1+selected)
  }
}

export class FlightPad {
  index=-1
  ready=false
  current?:Gamepad
  private missile=false
  private flare=false
  private cycleStore=false
  private dpad=false
  private shoulder=0
  private yawAt=0
  private chord=false

  // Use wall time: a batch of catch-up steps must not spend the chord window.
  // Suppress the trailing shoulder until both buttons are released.
  private pedals(left:boolean,right:boolean,now:number){
    const side=Number(right)-Number(left)
    if(this.chord||left&&right){
      this.shoulder=this.yawAt=0
      this.chord=left||right
      return 0
    }
    if(!side){
      // A single quick tap still gets one step, like a tapped Q/E.
      const tap=this.yawAt?this.shoulder:0
      this.shoulder=this.yawAt=0
      return tap
    }
    if(side!==this.shoulder){
      this.shoulder=side
      this.yawAt=now+60
    }
    if(now<this.yawAt)return 0
    this.yawAt=0
    return side
  }

  clear(){
    this.index=-1
    this.current=undefined
    this.shoulder=this.yawAt=0
    this.chord=false
    this.ready=this.missile=this.flare=this.cycleStore=this.dpad=false
  }

  // Select only on start/resume. Plugging in a second controller must
  // neither steal the seat nor turn a disconnect into a handover.
  connect(source:Navigator){
    this.clear()
    this.index=standardPad(source)?.index??-1
    return this.index>=0
  }

  // Read once per human simulation step. An unavailable API (including a
  // blocked iframe) must leave keyboard, mouse and touch controls usable.
  poll(source:Navigator,invert:boolean,deadZone=.08,now=performance.now()){
    const pad=standardPad(source,this.index)
    if(!pad){this.clear();return}
    if(pad.index!==this.index){
      this.clear()
      this.index=pad.index
    }
    this.current=pad
    const buttons=pad.buttons
    const held=(i:number)=>!!buttons[i]?.pressed
    const dead=Number.isFinite(deadZone)?Math.min(.3,Math.max(.02,deadZone)):.08
    const right=axis(pad.axes[0],dead),up=axis(pad.axes[1],dead)*(invert?-1:1)
    const lb=held(4),rb=held(5)
    const lt=trigger(buttons[6]?.value),rt=trigger(buttons[7]?.value)
    const power=rt-lt
    // Flares stay on the original L3+R3 chord, the common console convention.
    const fire=held(0),missile=held(1),flare=held(10)&&held(11)
    const reload=held(12),flaps=held(13),swapPod=held(14),next=held(15)
    const directions=Number(reload)+Number(flaps)+Number(swapPod)+Number(next)
    const active=!!(right||up||lb||rb||power||fire||missile||flare||held(2)||directions)
    // A held button must not fire on connection, resume or replay takeover.
    if(!this.ready){
      // Opposing inputs can cancel numerically without either being neutral.
      this.ready=!(active||lt||rt||held(3)||held(9)||held(10)||held(11))
      return
    }
    const yaw=this.pedals(lb,rb,now)
    // A rolling thumb can close two contacts. Accept a single direction
    // once, and require a neutral D-pad before accepting another command.
    const press=directions===1&&!this.dpad
    const cycleStore=held(2)||next
    const sample={right,up,yaw,power,level:lb&&rb,fire,missile:missile&&!this.missile,flare:flare&&!this.flare,
      cycleStore:(held(2)||press&&next)&&!this.cycleStore,swapPod:press&&swapPod,
      toggleFlaps:press&&flaps,reload:press&&reload}
    this.cycleStore=cycleStore
    this.dpad=directions>0
    this.missile=missile
    this.flare=flare
    return active||yaw?sample:undefined
  }
}
