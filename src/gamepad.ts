import type {Action} from './core.ts'

// Standard browser mapping only. Unknown controllers keep their own layout.
export type PadInput={
  right:number,up:number,yaw:number,power:number,
  fire:boolean,missile:boolean,flare:boolean
}

function axis(value=0){
  const x=Math.sign(value)*Math.min(1,Math.max(0,Math.abs(value)-.08)/.92)
  return .35*x+.65*x*x*x
}
const trigger=(value=0)=>Math.min(1,Math.max(0,value-.05)/.95)

export function standardPad(source:Navigator){
  try{return source.getGamepads?.().find(p=>p?.connected&&p.mapping==='standard')}
  catch{return undefined}
}

// Both triggers are temporary. Keep the player's wheel setting intact.
export function applyTriggers(action:Action,power:number,throttle:number){
  const selected=action.lever??0
  if(power>.9){
    action.lever=1
    action.boost=throttle>=.99
  }else if(power){
    action.lever=selected+power*(power>0?1-selected:1+selected)
  }
}

export class FlightPad {
  index=-1
  ready=false
  private missile=false
  private flare=false

  clear(){
    this.index=-1
    this.ready=this.missile=this.flare=false
  }

  // Read once per human simulation step. An unavailable API (including a
  // blocked iframe) must leave keyboard, mouse and touch controls usable.
  poll(source:Navigator,invert:boolean){
    const pad=standardPad(source)
    if(!pad){this.clear();return}
    if(pad.index!==this.index){
      this.clear()
      this.index=pad.index
    }
    const buttons=pad.buttons
    const held=(i:number)=>!!buttons[i]?.pressed
    const right=axis(pad.axes[0]),up=axis(pad.axes[1])*(invert?-1:1)
    const yaw=Number(held(5))-Number(held(4))
    const power=trigger(buttons[7]?.value)-trigger(buttons[6]?.value)
    const fire=held(0),missile=held(1),flare=held(10)&&held(11)
    const active=!!(right||up||yaw||power||fire||missile||flare)
    // A held button must not fire on connection, resume or replay takeover.
    if(!this.ready){
      this.ready=!active
      return
    }
    const sample={right,up,yaw,power,fire,missile:missile&&!this.missile,flare:flare&&!this.flare}
    this.missile=missile
    this.flare=flare
    return active?sample:undefined
  }
}
