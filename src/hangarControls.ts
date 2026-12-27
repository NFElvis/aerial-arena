import {angleNear,clamp,preset,type Pose} from './hangarCamera.ts'

const tau=2*Math.PI
const focusTime=680
const smooth=(x:number)=>x*x*x*(10+x*(-15+6*x))
type Point={x:number,y:number}
type Tween={from:Pose,to:Pose,start:number,duration:number,lap:boolean}
const separation=(a:Point,b:Point)=>Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))

// Gestures only update the target. Rendering is coalesced by Parking.draw().
export class HangarControls {
  state=preset(false)
  showcase=false
  clear=0
  private focusPhase=0
  private target={...this.state}
  private home={...this.state}
  private motion=matchMedia('(prefers-reduced-motion: reduce)')
  private glide='system'
  private centerTour=true
  private path?:Tween
  private touches=new Map<number,Point>()
  private held=new Set<string>()
  private turnAt=0
  private disabled=false
  private gesture=false
  private until=0
  private idle=0
  private menuReadyAt=0
  private lobby:HTMLElement
  private draw:()=>void
  private previous=0
  get moving(){return !!(this.path||this.until||this.clear||this.held.size)}
  get settling(){return this.moving||performance.now()<this.menuReadyAt}
  constructor(canvas:HTMLCanvasElement,draw:()=>void){
    this.draw=draw
    this.lobby=canvas.closest('main')!
    canvas.onpointerdown=e=>{
      if(e.button!==0||this.touches.size>=2||!canvas.classList.contains('ready'))return
      if(this.path?.lap)this.stop(true)
      else if(this.until)this.revealAfter(370)
      this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove=e=>{
      const point=this.touches.get(e.pointerId)
      if(!point)return
      const dx=e.clientX-point.x,dy=e.clientY-point.y
      if(!this.gesture&&Math.abs(dx)+Math.abs(dy)<3)return
      this.engage()
      const other=this.touches.size>1?[...this.touches.values()].find(p=>p!==point):undefined
      const before=other?separation(other,point):0
      point.x=e.clientX;point.y=e.clientY
      if(other)this.zoom(separation(other,point)/before)
      else{
        this.target.angle-=dx*tau/clamp(canvas.clientWidth*.97,635,1820)
        this.target.tilt=clamp(this.target.tilt+dy*.0036,-.069,.396)
      }
    }
    const release=(e:PointerEvent)=>{
      if(!this.touches.delete(e.pointerId)||this.touches.size)return
      this.gesture=false
      if(this.until)this.revealAfter(290)
    }
    canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=release
    canvas.ondblclick=()=>this.reset()
    canvas.onwheel=e=>{
      if(!canvas.classList.contains('ready'))return
      e.preventDefault()
      this.engage()
      this.zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?320:1),-240,240)*.00116))
      this.gesture=this.touches.size>0
    }
    window.addEventListener('blur',()=>this.stop())
    window.addEventListener('keyup',e=>this.keyUp(e.code))
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.stop()})
  }
  configure(glide:string,centerTour:boolean){
    this.glide=glide
    this.centerTour=centerTour
  }
  private zoom(factor:number){
    this.target.zoom=clamp(this.target.zoom*factor,.76,1.94)
  }
  private start(from:Pose,to:Pose,duration:number,lap=false){
    this.path={from,to,start:performance.now(),duration,lap}
    this.previous=this.path.start
    this.target={...to}
    this.draw()
  }
  move(edit:boolean,gear=false){
    this.stop()
    this.showcase=false
    this.home=preset(edit,gear)
    this.transition(this.home,780)
  }
  portrait(showcase=false){
    this.stop()
    this.showcase=showcase
    this.home=showcase?{angle:.025,tilt:.355,zoom:1,edit:.95}:{angle:-.38,tilt:.345,zoom:.91,edit:.95}
    this.transition(this.home,590)
  }
  private transition(to:Pose,duration:number){
    this.start({...this.state},{...to,angle:angleNear(this.state.angle,to.angle)},duration)
  }
  reset(){
    this.stop()
    this.transition(this.home,480)
  }
  tour(){
    if(this.disabled)return
    if(this.path?.lap){this.stop(true);return}
    this.stop()
    const from={...this.state}
    this.lobby.classList.add('orbiting')
    this.start(from,{...from,angle:from.angle+tau,edit:this.home.edit},9200,true)
  }
  keyUp(code:string){
    if(this.held.delete(code)&&!this.held.size)this.revealAfter(290)
  }
  key(code:string,repeat:boolean){
    if(this.disabled)return false
    if((this.path?.lap||this.until||this.held.size)&&['Escape','Space','Enter','NumpadEnter'].includes(code)){
      this.stop(true)
      return true
    }
    if(code==='Tab'&&(this.path?.lap||this.until||this.held.size))this.stop()
    if(code==='Home'){if(!repeat)this.reset();return true}
    if(code==='KeyQ'||code==='KeyE'){
      if(repeat||this.held.has(code))return true
      this.engage()
      this.held.add(code)
      this.turnAt=performance.now()+126
      this.target.angle+=(code==='KeyQ'?-1:1)*Math.PI/18
      this.gesture=this.touches.size>0
      return true
    }
    if(code==='KeyR'){if(!repeat)this.tour();return true}
    return false
  }
  private engage(){
    // When a gesture interrupts the menu glide keep its current angle, but
    // finish adapting the safe area to the destination panel.
    if(this.path){
      this.target={...this.state,edit:this.home.edit}
      this.path=undefined
    }
    this.gesture=true
    if(!this.until)this.lobby.classList.add('orbiting')
    this.revealAfter(370)
    this.draw()
  }
  private revealAfter(delay:number){
    if(this.held.size)return
    this.until=performance.now()+delay
    if(this.idle&&delay===370)return
    window.clearTimeout(this.idle)
    this.idle=window.setTimeout(this.reveal,delay)
  }
  private reveal=()=>{
    const remaining=this.until-performance.now()
    if(remaining>1){
      this.idle=window.setTimeout(this.reveal,remaining)
      return
    }
    this.idle=this.until=0
    if(this.held.size)return
    this.menuReadyAt=performance.now()+240
    this.lobby.classList.remove('orbiting')
    this.draw()
  }
  disable(){
    this.disabled=true
    this.stop()
  }
  stop(smoothReturn=false){
    this.touches.clear()
    this.held.clear()
    this.gesture=false
    window.clearTimeout(this.idle)
    this.idle=this.until=0
    const touring=this.path?.lap
    if(touring){
      this.path=undefined
      this.target={...this.state,edit:this.home.edit}
    }
    if(touring&&smoothReturn&&this.focusPhase>.26){
      this.revealAfter(Math.max(100,this.focusPhase*focusTime-185))
    }else this.lobby.classList.remove('orbiting')
    if(this.clear)this.draw()
  }
  update(now:number){
    // A parked scene has no frame loop. Never count the idle gap as
    // movement and don't turn a late frame into a visible camera jump.
    const gap=now-this.previous
    const dt=gap>64?1000/60:clamp(gap,0,32)
    this.previous=now
    const reduced=this.glide==='cut'||(this.glide==='system'&&this.motion.matches)
    if(this.held.size){
      // Continuous keyboard orbit must not depend on OS key repeat speed.
      const direction=Number(this.held.has('KeyE'))-Number(this.held.has('KeyQ'))
      this.target.angle+=direction*tau*clamp(now-this.turnAt,0,dt)/4600
      this.draw()
    }
    if(this.path){
      const {start,from,to,duration,lap}=this.path
      const f=reduced&&!lap?1:clamp((now-start)/duration,0,1)
      // Short acceleration ramps give the middle of a full orbit steady speed.
      const t=lap?(f<.1?5*f*f:f>.9?.9-5*(1-f)*(1-f):f-.05)/.9:smooth(f)
      for(const k of ['tilt','angle','edit','zoom'] as const)this.state[k]=from[k]+(to[k]-from[k])*t
      if(f<1)this.draw()
      else{
        this.path=undefined
        if(lap)this.revealAfter(160)
      }
    }else{
      for(const k of ['angle','tilt','zoom','edit'] as const){
        const diff=this.target[k]-this.state[k]
        if(Math.abs(diff)<.00018)this.state[k]=this.target[k]
        else{
          this.state[k]+=diff*(1-Math.exp(-dt/(k==='edit'?95:35)))
          this.draw()
        }
      }
    }
    // Manual gestures have a fixed pivot and framing. Fading the UI alone
    // must never move the aircraft or change the selected magnification.
    // Only a deliberate cinematic orbit uses the full frame. Ease back to
    // the menu framing during its last turn, before the text becomes visible.
    const center=this.centerTour&&this.path?.lap&&now<this.path.start+this.path.duration-focusTime-50
    const goal=center?1:0
    if(this.focusPhase!==goal){
      this.focusPhase=clamp(this.focusPhase+(center?1:-1)*dt/focusTime,0,1)
      this.clear=smooth(this.focusPhase)
      if(this.focusPhase!==goal)this.draw()
    }
    return this.moving
  }
}
