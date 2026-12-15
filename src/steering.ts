import {angle,clamp,STEP,type Plane,type Action} from './core.ts'

import {fleet} from './fleet.ts'
import {aimRequest} from './aero.ts'

// A steering cue represents remaining turn, not a 3D point behind the lens.
// Use the same two axes and units for mouse input and the line on the HUD.
// Ignore small cinematic banking. Follow the transported horizon in loops.
function frame(a:Plane,w:number,h:number,roll:number,first:boolean){
  const right=Math.max(1,w*.5-38)
  const origin=h*(first?.5:.41)
  const top=Math.max(1,origin-Math.min(64,h*.19))
  const bottom=Math.max(1,h-origin-Math.min(94,h*.24))
  // The inset is fixed in pixels. Normalize by the usable width so two
  // displays of the same aspect ratio have the same turn at the edge.
  const scale=Math.min(1.4,1.21*(w*.5)/Math.max(h,340))/right*(1-.58*a.zoom)
  const flat=Math.max(.54,Math.cos(a.pitch))
  const c=Math.cos(roll),s=Math.sin(roll)
  function pixels(horizontal:number,vertical:number){
    const u=horizontal*flat/scale,v=-vertical/scale
    return {x:clamp(u*c-v*s,-right,right),y:clamp(u*s+v*c,-top,bottom)}
  }
  return {right,top,bottom,scale,flat,c,s,pixels}
}

export function pointerBank(a:Plane,mode:number,steady:boolean){
  return mode===6&&!steady?a.bank+a.spin:Math.abs(a.horizon)<.05?0:a.horizon
}

export function steeringCue(a:Plane,w:number,h:number,mode:number,steady:boolean,nose:{x:number,y:number},live?:SkyCursor){
  // Live input may arrive between two fixed simulation steps. Use the newest
  // target over the interpolated pose, without touching the aircraft or replay.
  const horizontal=live?angle(a.yaw-live.yaw):a.lookX
  const vertical=live?live.pitch-a.pitch:a.lookY
  const {x,y}=frame(a,w,h,pointerBank(a,mode,steady),mode!==0).pixels(horizontal,vertical)
  return {x:nose.x+x,y:nose.y+y,back:false}
}

// Relative travel moves a destination on the sky. Moving the camera never
// changes that destination. Holding the mouse still lets the nose catch up.
export class SkyCursor {
  yaw=0
  pitch=0
  active=false
  reset(){this.active=false}
  // At takeover the frame contains the remaining error in sky coordinates.
  // Preserve that destination so the first hands-off step continues the arc.
  resume(a:Plane){
    this.active=a.mouseAim
    this.yaw=angle(a.yaw-a.lookX)
    this.pitch=a.pitch+a.lookY
  }
  move(a:Plane,dx:number,dy:number,height:number,sensitivity:number,bank=0,width=height*16/9,first=false){
    if(!dx&&!dy)return
    if(!this.active){this.yaw=a.yaw;this.pitch=a.pitch;this.active=true}
    const f=frame(a,width,height,bank,first)
    const offset=f.pixels(angle(a.yaw-this.yaw),this.pitch-a.pitch)
    // Discard excess travel at the edge. Reversing by one pixel must pull
    // the cue back immediately, even after repeated outward mouse events.
    const x=clamp(offset.x+dx*sensitivity,-f.right,f.right)
    const y=clamp(offset.y+dy*sensitivity,-f.top,f.bottom)
    this.yaw=angle(a.yaw-clamp((x*f.c+y*f.s)*f.scale/f.flat,-2.89,2.89))
    this.pitch=clamp(a.pitch-(y*f.c-x*f.s)*f.scale,-1.535,1.535)
  }
  guide(a:Plane):Action{
    if(!this.active)return {}
    const x=angle(a.yaw-this.yaw),y=this.pitch-a.pitch
    if(a.realistic)return aimRequest(a,x,y,true)
    // Dampen the last few degrees using the motion already in the aircraft.
    const spec=fleet[a.jet]
    const damping=(6.4-clamp((a.speed-185)/135,0,1))/spec.response
    const command=(d:number,velocity:number,gain:number)=>{
      if(Math.abs(d)<.00032&&Math.abs(velocity)<.004)return 0
      const offset=d-velocity*STEP*damping
      // Make small corrections linear, soften the transition to full input.
      const effort=Math.abs(offset)*gain
      if(effort<.64)return offset*gain
      return Math.sign(offset)*(.64+.36*Math.tanh((effort-.64)/.36))
    }
    return {right:command(x,(a.turn+.35*a.rudder)*spec.yaw,15.2),up:command(y,a.lift*.93*spec.pitch,16.1),cursorX:x,cursorY:y}
  }
}
