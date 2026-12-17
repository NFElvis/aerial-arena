import type {Action} from './core.ts'

// Standard browser mapping only. Unknown controllers keep their own layout.
export type PadInput={
  right:number,up:number,yaw:number,power:number,
  fire:boolean,missile:boolean,flare:boolean,cycleStore:boolean,swapPod:boolean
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
  private swapPod=false

  clear(){
    this.index=-1
    this.current=undefined
    this.ready=this.missile=this.flare=this.cycleStore=this.swapPod=false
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
  poll(source:Navigator,invert:boolean,deadZone=.08){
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
    const yaw=Number(held(5))-Number(held(4))
    const lt=trigger(buttons[6]?.value),rt=trigger(buttons[7]?.value)
    const power=rt-lt
    const fire=held(0),missile=held(1),flare=held(13)
    const cycleStore=held(15),swapPod=held(14)
    const active=!!(right||up||yaw||power||fire||missile||flare||cycleStore||swapPod)
    // A held button must not fire on connection, resume or replay takeover.
    if(!this.ready){
      // Opposing inputs can cancel numerically without either being neutral.
      this.ready=!(active||lt||rt||held(3)||held(4)||held(5)||held(10)||held(11))
      return
    }
    const sample={right,up,yaw,power,fire,missile:missile&&!this.missile,flare:flare&&!this.flare,
      cycleStore:cycleStore&&!this.cycleStore,swapPod:swapPod&&!this.swapPod}
    this.cycleStore=cycleStore
    this.swapPod=swapPod
    this.missile=missile
    this.flare=flare
    return active?sample:undefined
  }
}
