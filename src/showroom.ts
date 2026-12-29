import * as T from 'three'
import {Jet,haloMap} from './jet.ts'
import {clamp} from './core.ts'
import {fleet,type Airframe} from './fleet.ts'
import {exterior} from './outerShape.ts'
import {kitCapacity,type Kit,type Gun} from './catalog.ts'
import {gunPort} from './gunMount.ts'
import {BurstPreview} from './gunPreview.ts'
import type {FlightStep} from './flightStep.ts'
import {skyTexture} from './sky.ts'

export const motions=['auto','pull','push','left','right','port','starboard','neutral'] as const
export type Motion=typeof motions[number]
const moves={
  pull:[1,0,0,'拉起'],push:[-1,0,0,'俯冲'],left:[0,-1,0,'左滚'],right:[0,1,0,'右滚'],
  port:[0,0,-1,'左偏航'],starboard:[0,0,1,'右偏航'],neutral:[0,0,0,'中立']
} as const
export function sampleMotion(type:Motion,time:number){
  const phase=(time/2.18)%6
  const [pitch,roll,yaw,name]=moves[type==='auto'?motions[1+Math.floor(phase)] as Exclude<Motion,'auto'>:type]
  const x=clamp(Math.min(phase%1,1-phase%1)*3.35,0,1)
  const weight=type==='auto'?x*x*(3-2*x):1
  return {lift:pitch*weight,turn:roll*weight,rudder:yaw*weight,manual:true,name}
}

// One studio renderer across all inspections. The game clock stays stopped
// here. A hidden panel never continues to paint or claim animation frames.
export class Showroom {
  private renderer:T.WebGLRenderer
  private scene=new T.Scene()
  private target=new T.Vector3()
  private eye=new T.OrthographicCamera(-10,10,8,-8,.1,120)
  private glow=haloMap()
  private cache=new Map<string,Jet>()
  private jet?:Jet
  private active?:Kit
  private yaw=-2.20
  private pitch=.48
  private zoom=1
  private spin=true
  private detail=false
  private weapon?:Gun
  private heldDoor=false
  setDoor(on:boolean){this.heldDoor=on;this.renderer.shadowMap.needsUpdate=true;this.needsFrame=true}
  private burst?:BurstPreview
  private onBurst:(running:boolean)=>void
  private onWeapon:(on:boolean)=>void
  private inspection=false
  private motion:Motion='neutral'
  private demoClock=0
  private held=false
  private readout:HTMLElement|undefined
  private frozen=matchMedia('(prefers-reduced-motion: reduce)').matches
  private needsFrame=true
  private handle=0
  private previous=0
  private time=0
  private grab?:{x:number,y:number,id:number}
  private idle=0
  private w=0
  private h=0
  private canvas:HTMLCanvasElement
  constructor(canvas:HTMLCanvasElement,onSky:()=>void,onWeapon:(on:boolean)=>void=()=>{},onBurst:(running:boolean)=>void=()=>{}){
    this.canvas=canvas
    this.onWeapon=onWeapon;this.onBurst=onBurst
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
    this.renderer.setClearColor(0x000000,0)
    this.renderer.toneMapping=T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure=.915
    this.renderer.setPixelRatio(Math.min(2,window.devicePixelRatio*1.2))
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.autoUpdate=false
    this.renderer.shadowMap.type=T.PCFShadowMap
    const light=(color:number,intensity:number,x:number,y:number,z:number)=>{
      const lamp=new T.DirectionalLight(color,intensity)
      lamp.position.set(x,y,z)
      this.scene.add(lamp);return lamp
    }
    this.scene.add(new T.HemisphereLight(0xe3f0ff,0x81776c,.78))
    const key=light(0xffeacc,4.08,-10,15,-6)
    key.castShadow=true
    Object.assign(key.shadow.camera,{left:-12,right:12,bottom:-12,top:12,near:.5,far:40})
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.mapSize.set(1536,1536);key.shadow.normalBias=.024;key.shadow.bias=-.0002
    light(0xb2d7ff,1.86,3,2,9)
    light(0xe3ecff,.91,8,3,-4)
    light(0xd8e4ef,.68,-1,-6,1)
    this.scene.environment=skyTexture(()=>{this.needsFrame=true;onSky()})
    this.scene.environmentIntensity=.94
    const holdAngle=()=>{
      // Fold the gentle idle motion into the starting angle on takeover.
      // Dropping the sine offset outright made the first drag snap sideways.
      if(this.spin)this.yaw+=Math.sin(this.time*.42)*.24
      this.spin=false
    }
    const moving=()=>{
      canvas.classList.add('moving')
      clearTimeout(this.idle)
      this.idle=window.setTimeout(()=>canvas.classList.remove('moving'),330)
    }
    canvas.onpointerdown=e=>{
      if(e.button!==0||this.grab)return
      this.grab={x:e.clientX,y:e.clientY,id:e.pointerId}
      canvas.setPointerCapture(e.pointerId)
      holdAngle()
    }
    canvas.onpointermove=e=>{
      const g=this.grab
      if(!g||g.id!==e.pointerId)return
      moving()
      this.yaw-=(e.clientX-g.x)*.012
      this.pitch=clamp(this.pitch+(e.clientY-g.y)*.009,-1.54,1.565)
      g.x=e.clientX;g.y=e.clientY;this.needsFrame=true
    }
    canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{
      if(this.grab?.id===e.pointerId)this.grab=undefined
    }
    canvas.onwheel=e=>{
      e.preventDefault()
      holdAngle();moving()
      this.zoom=clamp(this.zoom*Math.exp(-e.deltaY*.00135),.75,2.6)
      this.needsFrame=true
    }
    canvas.ondblclick=()=>this.pose('reset')
    canvas.onkeydown=e=>{
      if(e.key.startsWith('Arrow')){holdAngle();moving()}
      if(e.key==='Home')this.pose('reset')
      else if(e.key==='ArrowLeft'||e.key==='ArrowRight')this.yaw+=e.key==='ArrowRight'?-.2:.2
      else if(e.key==='ArrowUp'||e.key==='ArrowDown')this.pitch=clamp(this.pitch+(e.key==='ArrowUp'?.15:-.15),-1.54,1.565)
      else return
      this.spin=false;this.needsFrame=true;e.preventDefault();e.stopPropagation()
    }
  }
  motionPreview(type:Motion,readout:HTMLElement,hold=false){
    if(this.motion!==type)this.demoClock=0
    this.readout=readout
    this.held=hold;this.motion=type;this.needsFrame=true
    this.renderer.shadowMap.needsUpdate=true
  }
  private finishBurst(){
    if(!this.burst?.playing)return
    this.burst.stop()
    this.onBurst(false)
    this.needsFrame=this.renderer.shadowMap.needsUpdate=true
  }
  trial(simulate?:FlightStep){
    if(!this.jet||!this.weapon)return
    if(this.burst?.playing){this.finishBurst();return}
    this.burst??=new BurstPreview(this.scene)
    this.burst.play(this.jet.model,this.weapon,simulate)
    this.onBurst(true)
    this.needsFrame=true
  }
  previewGun(gun:Gun){
    this.finishBurst()
    this.weapon=gun;this.needsFrame=true
    this.renderer.shadowMap.needsUpdate=true
  }
  pose(type:'reset'|'top'|'rear'|'detail'|'belly'|'controls'|'weapon'){
    this.finishBurst()
    if(this.weapon)this.renderer.shadowMap.needsUpdate=true
    this.weapon=undefined
    this.onWeapon(type==='weapon')
    this.pitch=type==='top'?Math.PI*.5-.001:type==='rear'?.28:.48
    this.yaw=type==='reset'?-2.2:0
    if(type==='detail'){this.yaw=-1.985;this.pitch=.254}
    if(type==='weapon'&&this.jet){
      const p=gunPort(this.jet.model)
      this.yaw=Math.sign(p.x)*(this.jet.model==='orca'?2.63:2.78)
      this.pitch=Math.sign(p.y)*(this.jet.model==='raven'?.58:.49)
    }
    if(type==='belly'){this.yaw=2.62;this.pitch=-.69}
    if(type==='controls'){this.yaw=.346;this.pitch=.474}
    this.inspection=type==='controls'
    this.detail=type==='detail'
    this.zoom=this.detail?1.89:this.inspection?1.088:1;this.spin=type==='reset';this.time=0;this.needsFrame=true
  }
  private variant(id:Airframe,red:boolean|number){
    const key=Number(red)+id
    const jet=this.cache.get(key)??new Jet(+red,this.glow,id,undefined,'studio')
    this.cache.delete(key);this.cache.set(key,jet)
    for(const [old,item] of this.cache){
      if(this.cache.size<=6)break
      if(item!==this.jet){item.retire();this.cache.delete(old)}
    }
    return jet
  }
  // Produce one tile per animation frame. Return control between models
  // so closing the chart immediately cancels the remaining work.
  portrait(id:Airframe){
    this.stop()
    const cam=this.eye
    if(this.jet)this.scene.remove(this.jet)
    const ratio=this.renderer.getPixelRatio()
    this.renderer.shadowMap.enabled=false
    this.renderer.setPixelRatio(1);this.renderer.setSize(560,576,false)
    const jet=this.variant(id,false)
    try{
      jet.animate({gun:'classic',rockets:8,missile:'standard',lift:0,turn:0,load:0,throttle:-.45,surge:0,engine:0},0)
      const span=Math.max(exterior[id].tail-exterior[id].nose,fleet[id].tip*2+1)
      const width=span*.526
      const center=new T.Vector3(0,.35,(exterior[id].nose+exterior[id].tail)/2)
      cam.left=-width;cam.right=width;cam.top=width*354/344;cam.bottom=-cam.top
      cam.position.setFromSphericalCoords(46,.68,-2.6).add(center)
      cam.lookAt(center);cam.updateProjectionMatrix()
      this.scene.add(jet);this.renderer.render(this.scene,cam)
      const tile=document.createElement('canvas')
      tile.width=this.canvas.width;tile.height=this.canvas.height
      tile.getContext('2d')!.drawImage(this.canvas,0,0)
      return tile
    }finally{
      this.scene.remove(jet)
      this.renderer.shadowMap.enabled=true
      this.renderer.setPixelRatio(ratio)
      this.w=0;this.needsFrame=true;this.renderer.shadowMap.needsUpdate=true
      if(this.jet)this.scene.add(this.jet)
    }
  }
  show(kit:Kit,red:boolean|number){
    this.active={...kit}
    if(this.jet)this.scene.remove(this.jet)
    this.jet=this.variant(kit.jet,red)
    this.scene.add(this.jet)
    this.renderer.shadowMap.needsUpdate=true
    this.needsFrame=true
    if(!this.handle)this.handle=requestAnimationFrame(this.frame)
  }
  stop(){
    this.finishBurst()
    clearTimeout(this.idle)
    this.canvas.classList.remove('moving')
    cancelAnimationFrame(this.handle)
    this.handle=0;this.previous=0;this.grab=undefined
  }
  // Render on demand from the same camera and pose, without advancing the
  // animation or keeping a second WebGL context alive.
  photograph(){
    if(!this.jet||!this.w)return
    const width=1920,height=Math.round(width*this.h/this.w)
    const photo=document.createElement('canvas')
    photo.width=width;photo.height=height
    const g=photo.getContext('2d')!
    const bg=g.createLinearGradient(0,0,0,height)
    bg.addColorStop(0,'#13273a');bg.addColorStop(.61,'#446078')
    bg.addColorStop(.644,'#344f64');bg.addColorStop(1,'#081726')
    g.fillStyle=bg;g.fillRect(0,0,width,height)
    g.save();g.translate(width*.5,height*.799);g.scale(1,.135)
    const shade=g.createRadialGradient(0,0,0,0,0,width*.34)
    shade.addColorStop(0,'#000910aa');shade.addColorStop(1,'#00091000')
    g.fillStyle=shade;g.fillRect(-width/2,-width/2,width,width);g.restore()
    const ratio=this.renderer.getPixelRatio(),id=this.jet.model
    try{
      this.renderer.setPixelRatio(1);this.renderer.setSize(width,height,false)
      this.renderer.render(this.scene,this.eye)
      g.drawImage(this.canvas,0,0)
    }finally{
      this.renderer.setPixelRatio(ratio);this.renderer.setSize(this.w,this.h,false)
      this.renderer.render(this.scene,this.eye)
    }
    photo.toBlob(blob=>{
      if(!blob)return
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob);link.download='苍穹竞技场-'+fleet[id].code+'-'+fleet[id].name+'.jpg'
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    },'image/jpeg',.955)
  }
  private frame=(ms:number)=>{
    if(!this.active||!this.jet||!this.canvas.offsetWidth){this.stop();return}
    this.handle=requestAnimationFrame(this.frame)
    if(document.hidden||ms-this.previous<31&&!this.needsFrame)return
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    if(!w||!h)return
    if(this.w!==w||this.h!==h){
      this.renderer.setSize(w,h,false);this.w=w;this.h=h;this.needsFrame=true
    }
    const cycling=this.motion==='auto'&&!this.held
    if(!this.needsFrame&&!cycling&&!this.burst?.playing&&(!this.spin||this.frozen))return
    const dt=Math.min(.05,(ms-this.previous)/1000)
    if(!this.frozen&&this.spin)this.time+=dt
    if(cycling)this.demoClock+=dt
    this.previous=ms;this.needsFrame=false
    const cam=this.eye,jet=this.jet,id=jet.model
    const yaw=this.yaw+(this.spin?Math.sin(this.time*.42)*.24:0),pitch=this.pitch
    const aspect=w/h,span=Math.max(exterior[id].tail-exterior[id].nose,fleet[id].tip*2+1)
    const view=(this.weapon?Math.max(.86/aspect,.47):span*.536*Math.max(1/aspect,.356+.642*Math.abs(Math.sin(pitch))))/this.zoom
    const center=this.target.set(0,this.detail?.52:.65,this.detail?exterior[id].glass[0]+.26:this.inspection?.12:(exterior[id].nose+exterior[id].tail)/2)
    if(this.weapon){center.copy(gunPort(id));center.z-=.066;center.y-=Math.sign(center.y)*.038}
    cam.left=-view*aspect;cam.right=-cam.left;cam.top=view;cam.bottom=-view
    cam.position.setFromSphericalCoords(46,Math.PI/2-pitch,yaw).add(center)
    cam.lookAt(center);cam.updateProjectionMatrix()
    const pose=sampleMotion(this.motion,this.demoClock)
    if(this.readout&&this.readout.textContent!==pose.name)this.readout.textContent=pose.name
    const firing=this.burst?.playing
    const shot=firing?this.burst?.advance(dt,this.renderer.domElement.height):undefined
    if(firing&&!shot)this.onBurst(false)
    const wasOpen=jet.primary.visible
    jet.primary.inspect=!!this.weapon&&this.heldDoor&&!shot
    const moved=jet.animate({...shot?.a,gun:this.weapon??this.active.gun,rockets:kitCapacity(this.active),stock:this.active.pack,missile:this.active.missile,...pose,load:0,throttle:-.45,surge:0,engine:0},shot?.time??this.time)
    if(moved||firing||wasOpen!==jet.primary.visible)this.renderer.shadowMap.needsUpdate=true
    this.renderer.render(this.scene,cam)
  }
}
