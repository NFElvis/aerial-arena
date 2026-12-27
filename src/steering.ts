import {angle,clamp,STEP,type Plane,type Action} from './core.ts'

import {fleet} from './fleet.ts'
import {aimRequest} from './aero.ts'

function smooth(x:number){
  const t=clamp(x,0,1)
  return t*t*(3-2*t)
}
// Re-express a direction about the same right axis in a tilted frame.
// This keeps the angular coordinates away from their pole during loops.
function tilted(x:number,y:number,tilt:number){
  const right=Math.sin(x)*Math.cos(y),up=Math.sin(y),forward=Math.cos(x)*Math.cos(y)
  const c=Math.cos(tilt),s=Math.sin(tilt)
  const z=c*forward+s*up
  return {x:Math.atan2(right,z),y:Math.atan2(c*up-s*forward,Math.hypot(right,z))}
}

const longTurn=155*Math.PI/180
const halfAngle=(w:number,h:number)=>Math.min(1.4,1.21*(w*.5)/Math.max(h,340))

// Unlocked windows have a physical edge. Reserve the outer fifth on either
// side for long turns without speeding up centre aim, free look or a stick.
// Difference of endpoint positions makes coalesced and split drags agree.
export function windowSweep(x:number,dx:number,w:number,h:number){
  const r=w*.5,end=x-r,from=end-dx
  if(!dx||r<90||Math.max(Math.abs(from),Math.abs(end))>r)return dx
  const extra=Math.max(0,longTurn*(r-38)/halfAngle(w,h)-r*.96)
  const reach=(v:number)=>Math.sign(v)*Math.max(0,(Math.abs(v)/r-.60)/.36)**2
  return dx+extra*(reach(end)-reach(from))
}

// A steering cue represents remaining turn, not a 3D point behind the lens.
// Use the same two axes and units for mouse input and the line on the HUD.
// Ignore small cinematic banking. Follow the transported horizon in loops.
function frame(a:Plane,w:number,h:number,roll:number,first:boolean,wide=true){
  const right=Math.max(1,w*.5-38)
  const origin=h*(first?.5:.41)
  const top=Math.max(1,origin-Math.min(64,h*.19))
  const bottom=Math.max(1,h-origin-Math.min(94,h*.24))
  // The inset is fixed in pixels. Normalize by the usable width so two
  // displays of the same aspect ratio have the same turn at the edge.
  const scale=halfAngle(w,h)/right*(1-.58*a.zoom)
  // At normal attitudes retain the existing mouse scale exactly. At
  // vertical, world heading can flip 180° in one tick. Use the same
  // local frame for drawing and for the inverse mouse mapping.
  const tilt=a.pitch*smooth((Math.abs(a.pitch)-.89)/.47)
  const pitch=a.pitch-tilt
  const flat=Math.max(.54,Math.cos(pitch))
  const c=Math.cos(roll),s=Math.sin(roll)
  // Stick to the original angular sensitivity even for a long drag. The
  // active area extends beyond the screen, but stops short of ±180°.
  // Ease into the old frame near a vertical loop or a side-on cockpit.
  const fade=(1-smooth((Math.abs(a.pitch)-.48)/.40))*(1-smooth(Math.abs(s)/.42))
  const reach=longTurn*(1-.58*a.zoom)*flat/scale
  const extent=wide?right+Math.max(0,reach-right)*fade:right
  // Compress only the drawing near the edges. The inner part of the ring
  // still follows small pointer deltas pixel for pixel. Reversing the mouse
  // uses the actual angle, never discarded motion or the folded HUD point.
  const knee=right*.58
  const curve=1/(right-knee)-1/(extent-knee)
  function fold(x:number,reverse=false){
    const d=Math.abs(x)-knee
    if(d<=0)return x
    return Math.sign(x)*(knee+d/(1+(reverse?-curve:curve)*d))
  }
  function pixels(horizontal:number,vertical:number,raw=false){
    if(tilt){
      const local=tilted(horizontal,a.pitch+vertical,tilt)
      horizontal=local.x
      vertical=local.y-pitch
    }
    const u=horizontal*flat/scale,v=-vertical/scale
    const x=u*c-v*s,y=u*s+v*c
    if(raw)return {x,y}
    return {x:fold(clamp(x,-extent,extent)),y:clamp(y,-top,bottom)}
  }
  function destination(x:number,y:number){
    const u=clamp((x*c+y*s)*scale/flat,-2.89,2.89)
    const guard=tilt*(1-smooth((Math.abs(a.pitch)-1.23)/.19))
    const v=clamp(pitch-(y*c-x*s)*scale,-1.535-Math.min(guard,0),1.535-Math.max(guard,0))
    return tilt?tilted(u,v,-tilt):{x:u,y:v}
  }
  return {extent,top,bottom,pixels,destination,unfold:(x:number)=>fold(clamp(x,-right,right),true)}
}

type Pixel={x:number,y:number}
export function fitReturningCue(point:Pixel,nose:Pixel,w:number,h:number){
  const x=point.x-nose.x,y=point.y-nose.y
  const edgeX=x<0?nose.x-22:w-22-nose.x,edgeY=y<0?nose.y-28:h-32-nose.y
  const f=Math.max(0,Math.min(1,edgeX/Math.max(1,Math.abs(x)),edgeY/Math.max(1,Math.abs(y))))
  point.x=nose.x+x*f
  point.y=nose.y+y*f
}

export function pointerBank(a:Plane,mode:number,steady:boolean){
  return mode===6&&!steady?a.bank+a.spin:a.horizon*smooth((Math.abs(a.horizon)-.05)/.16)
}

export function steeringCue(a:Plane,w:number,h:number,mode:number,steady:boolean,nose:{x:number,y:number},live?:SkyCursor){
  // Live input may arrive between two fixed simulation steps. Use the newest
  // target over the interpolated pose, without touching the aircraft or replay.
  const horizontal=live?angle(a.yaw-live.yaw):a.lookX
  const vertical=live?live.pitch-a.pitch:a.lookY
  const {x,y}=frame(a,w,h,pointerBank(a,mode,steady),mode!==0,live?.wide).pixels(horizontal,vertical)
  return {x:nose.x+x,y:nose.y+y,back:false}
}

// Relative travel moves a destination on the sky. Moving the camera never
// changes that destination. Holding the mouse still lets the nose catch up.
export class SkyCursor {
  // Measured flight cards and scripted comparison tours use the old, fixed
  // screen-width stimulus. A player can sweep beyond it even after takeover.
  wide=true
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
  // A practice collision replaces the aircraft between two ticks. Keep
  // the player's latest on-screen offset, including this tick's movement.
  // The old world target would point back into the terrain after respawn.
  rebase(before:Plane,after:Plane,w:number,h:number,mode:number,steady:boolean){
    if(!this.active)return
    const offset=steeringCue(before,w,h,mode,steady,{x:0,y:0},this)
    const f=frame(after,w,h,pointerBank(after,mode,steady),mode!==0,this.wide)
    const dest=f.destination(f.unfold(offset.x),offset.y)
    this.yaw=angle(after.yaw-dest.x)
    this.pitch=dest.y
    // Preserve the rebased direction for immediate replay and takeover.
    after.mouseAim=true
    after.lookX=angle(after.yaw-this.yaw)
    after.lookY=this.pitch-after.pitch
  }
  move(a:Plane,dx:number,dy:number,height:number,sensitivity:number,bank=0,width=height*16/9,first=false){
    if(!dx&&!dy)return
    if(!this.active){this.yaw=a.yaw;this.pitch=a.pitch;this.active=true}
    const f=frame(a,width,height,bank,first,this.wide)
    const offset=f.pixels(angle(a.yaw-this.yaw),this.pitch-a.pitch,true)
    // Zoom or a resized window may temporarily place an existing destination
    // beyond a new limit. Allow travel back in, never a snap on a tiny nudge.
    const x=clamp(offset.x+dx*sensitivity,Math.min(-f.extent,offset.x),Math.max(f.extent,offset.x))
    const y=clamp(offset.y+dy*sensitivity,Math.min(-f.top,offset.y),Math.max(f.bottom,offset.y))
    this.place(a,f,x,y)
  }
  // Re-anchor a pending handoff to the latest pose while the keyboard is
  // flying the aircraft. No invisible, old sky target survives a roll.
  offset(a:Plane,x:number,y:number,height:number,bank:number,width:number,first:boolean){
    const f=frame(a,width,height,bank,first,this.wide)
    x=clamp(x,-f.extent,f.extent)
    y=clamp(y,-f.top,f.bottom)
    this.place(a,f,x,y)
    return {x,y}
  }
  private place(a:Plane,f:ReturnType<typeof frame>,x:number,y:number){
    const dest=f.destination(x,y)
    this.active=true
    this.yaw=angle(a.yaw-dest.x)
    this.pitch=dest.y
  }
  guide(a:Plane):Action{
    if(!this.active)return {}
    const x=angle(a.yaw-this.yaw),y=this.pitch-a.pitch
    // Only a destination held on the sky describes a mouse path. A held
    // body-relative offset can change on every step as the aircraft rolls.
    if(a.realistic)return {...aimRequest(a,x,y,true),skyTarget:true}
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
