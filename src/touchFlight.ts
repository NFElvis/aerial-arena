import type {FlightControls} from './controls.ts'
import {clamp,type Plane} from './core.ts'

type TouchActions={
  driving:()=>boolean
  pilot:()=>Plane
  chase:()=>boolean
  fire:(down:boolean)=>void
  launch:()=>void
  decoy:()=>void
  group:()=>void
  pod:()=>void
}
type Pointer=(event:PointerEvent)=>void

// Each surface owns one finger. Dragging off a control never turns the drag
// into a camera move or a weapon press. A second finger can still steer.
export function touchFlight(get:(id:string)=>HTMLElement,controls:FlightControls,actions:TouchActions){
  const held=new Map<HTMLElement,{id:number,release:()=>void}>()
  function bind(id:string,start:Pointer,release=()=>{},move?:Pointer){
    const node=get(id)
    node.addEventListener('pointerdown',e=>{
      if(!actions.driving()||e.button!==0||held.has(node))return
      e.preventDefault()
      node.setPointerCapture(e.pointerId)
      held.set(node,{id:e.pointerId,release})
      start(e)
    })
    if(move)node.addEventListener('pointermove',e=>{
      if(held.get(node)?.id===e.pointerId&&actions.driving())move(e)
    })
    const end=(e:PointerEvent)=>{
      if(held.get(node)?.id!==e.pointerId)return
      held.delete(node)
      release()
    }
    node.addEventListener('pointerup',end)
    node.addEventListener('pointercancel',end)
    node.addEventListener('lostpointercapture',end)
  }
  function clear(){
    for(const [node,{id,release}] of held){
      held.delete(node)
      if(node.hasPointerCapture(id))node.releasePointerCapture(id)
      release()
    }
  }
  const stick:[number,number]=[0,0],pad=get('pad'),knob=get('stickKnob')
  function steer(e:PointerEvent){
    const rect=pad.getBoundingClientRect()
    const dx=clamp((e.clientX-rect.left-rect.width*.5)/42)
    const dy=clamp((e.clientY-rect.top-rect.height*.5)/42)
    stick[0]=dx;stick[1]=-dy
    const radius=Math.min(37,(rect.width-42)/2)/Math.max(1,Math.hypot(dx,dy))
    knob.style.transform='translate('+dx*radius+'px,'+dy*radius+'px)'
  }
  bind('pad',steer,()=>{stick[0]=stick[1]=0;knob.style.transform=''},steer)

  // Always show the saved detent, even when holding temporary afterburner.
  // The flight instruments already show the engine spooling up and down.
  const power=get('touchPower'),rail=get('powerRail'),thumb=get('powerThumb')
  let shown=-1,offset=0
  function sync(){
    const percent=Math.round(50+50*controls.lever)
    if(shown===percent)return
    shown=percent
    power.setAttribute('aria-valuenow',String(percent))
    power.style.setProperty('--power',percent+'%')
    thumb.textContent=percent+'%'
  }
  function select(percent:number){
    controls.lever=(clamp(Math.round(percent),0,100)-50)/50
    sync()
  }
  function slide(e:PointerEvent){
    const {top,bottom,height}=rail.getBoundingClientRect()
    if(!height)return
    select(e.clientY<=top?100:e.clientY>=bottom?0:100*(bottom-e.clientY+offset)/height)
  }
  bind('touchPower',e=>{
    const {bottom,height}=rail.getBoundingClientRect()
    const gap=e.clientY-(bottom-height*(controls.lever+1)*.5)
    offset=Math.abs(gap)<11?gap:0
    slide(e)
  },()=>{offset=0},slide)
  power.addEventListener('keydown',e=>{
    if(!actions.driving())return
    const change:Record<string,number>={ArrowUp:5,ArrowRight:5,ArrowDown:-5,ArrowLeft:-5,Home:-100,End:100}
    if(!Object.hasOwn(change,e.key))return
    e.preventDefault();e.stopPropagation()
    select(50+50*controls.lever+change[e.key])
  })

  // A thumb sweep can reach the six o'clock position without lifting.
  // Taps and small contact jitter never detach the camera from the plane.
  const surface=get('hud')
  let x=0,y=0,scale=0
  bind('hud',e=>{
    x=e.clientX;y=e.clientY
    scale=Math.PI/clamp(surface.clientHeight*.55,158,300)
  },()=>{controls.touchLook=false},e=>{
    let dx=e.clientX-x,dy=e.clientY-y
    if(!controls.touchLook){
      const distance=Math.hypot(dx,dy)
      if(distance<=4)return
      dx*=1-4/distance;dy*=1-4/distance
      controls.touchLook=true
    }
    x=e.clientX;y=e.clientY
    controls.glance(actions.pilot(),dx*scale,dy*scale*.82,actions.chase())
  })
  bind('tb',()=>{controls.touchBoost=true},()=>{controls.touchBoost=false})
  bind('tf',()=>actions.fire(true),()=>actions.fire(false))
  bind('tm',actions.launch)
  bind('td',actions.decoy)
  bind('tgroup',actions.group)
  bind('tswap',actions.pod)
  return {stick,sync,clear}
}
