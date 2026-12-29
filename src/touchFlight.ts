import type {FlightControls} from './controls.ts'
import {clamp,HZ,DECOY_CD,type Plane} from './core.ts'
import {guns,missiles} from './catalog.ts'
import * as e6 from './e6/weapons.ts'
import {canBegin,primaryReload,readyIn} from './armament.ts'
import {activeCount} from './payload.ts'
import {availableFlap} from './e5/flaps.ts'

type TouchActions={
  driving:()=>boolean
  pilot:()=>Plane
  chase:()=>boolean
  expert:()=>boolean
  fire:(down:boolean)=>void
  launch:()=>void
  decoy:()=>void
  flaps:()=>void
  reload:()=>void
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
    const finish=()=>{
      if(id!=='hud')node.setAttribute('data-held','false')
      release()
    }
    node.addEventListener('pointerdown',e=>{
      if(!actions.driving()||e.button!==0||held.has(node))return
      e.preventDefault()
      node.setPointerCapture(e.pointerId)
      held.set(node,{id:e.pointerId,release:finish})
      if(id!=='hud')node.setAttribute('data-held','true')
      start(e)
    })
    if(move)node.addEventListener('pointermove',e=>{
      if(held.get(node)?.id===e.pointerId&&actions.driving())move(e)
    })
    const end=(e:PointerEvent)=>{
      if(held.get(node)?.id!==e.pointerId)return
      held.delete(node)
      finish()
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
    controls.clearTrim()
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
  function syncPower(){
    const percent=Math.round(50+50*controls.lever)
    if(shown===percent)return
    shown=percent
    power.setAttribute('aria-valuenow',String(percent))
    power.style.setProperty('--power',percent+'%')
    thumb.textContent=percent+'%'
  }
  function select(percent:number){
    controls.lever=(clamp(Math.round(percent),0,100)-50)/50
    syncPower()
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
  bind('tflaps',actions.flaps)
  const reloadKey=get('treload'),fireKey=get('tf')
  const fireIcon=get('roundsRead').previousElementSibling as SVGElement|null
  const fireLabel=fireKey.lastElementChild
  bind('treload',()=>{if(!reloadKey.hidden)actions.reload()})
  bind('tgroup',actions.group)
  bind('tswap',actions.pod)
  const trims=get('touchTrim')
  for(const [id,key] of [['tyawLeft','left'],['tyawRight','right'],['tlevel','level']] as const){
    bind(id,()=>{if(actions.expert())controls.touchTrim(key,true)},()=>controls.touchTrim(key,false))
  }

  // Keep the controls in sync with the simulated aircraft, including when
  // resuming a held flap request, taking over a replay or using a controller.
  // No geometry reads during the frame loop. Only changed values touch the DOM.
  function indicator(id:string,readout?:string){
    const button=get(id),value=readout?get(readout):null
    let mode:string|undefined,last:string|undefined,fill=-1,pressed:boolean|undefined
    return (state:string,text='',fraction=0,on?:boolean)=>{
      if(mode!==state){mode=state;button.setAttribute('data-state',state)}
      if(value&&text!==last){last=text;value.textContent=text}
      if(on!==undefined&&on!==pressed){
        pressed=on;button.setAttribute('aria-pressed',String(on))
      }
      const pct=Math.round(100*clamp(fraction,0,1))
      if(pct!==fill){fill=pct;button.style.setProperty('--fill',pct+'%')}
    }
  }
  const wings=indicator('tflaps','flapRead'),reload=indicator('treload','reloadRead')
  const fire=indicator('tf','roundsRead'),missile=indicator('tm','missileRead')
  const boost=indicator('tb'),flare=indicator('td','decoyRead'),link=indicator('tswap')
  const seconds=(ticks:number)=>(Math.max(1,Math.ceil(ticks*10/HZ))/10).toFixed(1)+'s'
  let showingBeam=false
  function sync(){
    syncPower()
    const expert=actions.expert()
    if(trims.hidden===expert){
      trims.hidden=!expert
      if(!expert)controls.clearTrim()
    }
    const a=actions.pilot(),trial=e6.isE6(a),beam=trial&&a.gun==='laser'
    const gun=(trial?e6.guns:guns)[a.gun],card=(trial?e6.missiles:missiles)[a.missile]
    const waiting=a.flaps&&a.flapPosition<.005&&availableFlap(a)<.005
    const opening=a.flapPosition>.005||a.flaps
    wings(waiting?'wait':a.flaps?'on':opening?'closing':'idle',
      waiting?'待放':opening?Math.round(a.flapPosition*100)+'%':'',a.flapPosition,a.flaps)
    if(beam!==showingBeam){
      showingBeam=beam
      reloadKey.hidden=beam
      if(fireIcon)fireIcon.style.display=beam?'none':''
      if(fireLabel)fireLabel.textContent=beam?'热量':'主武器'
      fireKey.setAttribute('aria-label',beam?'按住星弦持续照射，松开散热':'按住主武器射击')
    }
    if(beam){
      fire(a.overheat?'hot':a.heat>=75?'low':'idle',a.overheat?'过热':Math.round(a.heat)+'%',a.heat/100)
    }else{
      const loading=a.reload>0,hot=a.overheat>0&&a.overheat>=a.reload
      const ammo=a.ammo/gun.clip
      reload(loading?'busy':ammo>=1?'full':'idle',loading?seconds(a.reload):'',loading?1-a.reload/(trial?gun.reload:primaryReload(a)):0)
      fire(hot?'hot':loading?'busy':ammo<.2?'low':'idle',hot?'过热':String(a.ammo),ammo)
    }
    boost(a.engine>=1&&a.realistic?'empty':a.boosting?'on':a.drain?'busy':'idle','',
      a.engine>=1&&a.realistic?0:a.boost/100)
    const count=a.stock?activeCount(a.stock,a.missile):a.rockets/card.cost
    const cool=trial?e6.readyIn(a):readyIn(a),canFire=trial?e6.canBegin(a):canBegin(a)
    missile(!trial&&(a.flight||a.salvo)?'away':!count?'empty':cool?'busy':canFire&&a.lock===card.lock?'locked':'idle',
      String(count),canFire?a.lock/card.lock:0)
    flare(!a.flares?'empty':a.flareCD?'busy':'idle',
      a.flares&&a.flareCD?seconds(a.flareCD):String(a.flares),a.flares?1-a.flareCD/DECOY_CD:0)
    link(a.podLinked?'on':'idle','',0,!!a.podLinked)
  }
  return {stick,sync,clear}
}
