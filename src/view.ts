import {airCamera} from './airCamera.ts'
import {crossingCamera} from './crossingCamera.ts'
import type {Shot} from './broadcast.ts'
import {trailCamera} from './trailView.ts'
import {Radiance} from './radiance.ts'
import * as T from 'three'
import {Jet,haloMap} from './jet.ts'
import {FrameBudget} from './budget.ts'
import {createWorld} from './world.ts'
import {ahead,position,orientation,HZ,type Match,type Slot} from './core.ts'
import {inSight} from './sight.ts'
import type {CloseUp} from './finaleCamera.ts'
import {endingShot,type Ending} from './duelEnd.ts'
import {placeAfterimage} from './afterimage.ts'
import {placePortrait,type EndPortrait} from './endPortrait.ts'
import {flightKey} from './paint.ts'
import {Wreckage,splitAt} from './wreckage.ts'
import {aftermath,breaks,screenMatch,wingRelease} from './aftermath.ts'
import {storyCamera,type Film} from './finishStory.ts'
import {overview,placeOverhead,type Overhead} from './overhead.ts'
import {Rush} from './rush.ts'
import {TargetView} from './targetView.ts'
import {chase,escort,pairView,clearBoom,glanceFrom,observerView,sightReturning,type ViewAngles} from './chase.ts'
import {followSky,skyMark,type SkyMark} from './skyView.ts'
import {fitReturningCue,steeringCue,type SkyCursor} from './steering.ts'
import {Effects} from './effects.ts'
import {isE8} from './e8/revision.ts'
import {endContact} from './endGlow.ts'
import {fireLight} from './killFire.ts'
import {ground} from './terrain.ts'
import {Atmosphere} from './atmosphere.ts'
import {Weather} from './weather.ts'
import {WingCloud} from './wingCloud.ts'
import {Wake} from './airflow.ts'
import {Cockpit} from './cockpit.ts'
import {BoundaryFence} from './boundaryFence.ts'
const Y=new T.Vector3(0,1,0)
const V=T.Vector3
export {views} from './replayTools.ts'
// Use more of the depth buffer for distant terrain as the aircraft climbs.
// Keep the original near clip for the dashboard and a retracted camera.
export function flightNear(y:number,inside:boolean,boom:number){
  if(inside)return .35
  return .35+Math.min(3.65,Math.max(0,(y-380)*.00175),Math.max(0,(boom-12)*.45))
}
export class View{
  broadcastShot?:Shot
  private light=new Radiance()
  scene=new T.Scene()
  fx=new Effects(this.scene)
  rush=new Rush()
  private boundary=new BoundaryFence()
  weather=new Weather()
  air=new Atmosphere(this.weather)
  heatHaze=true
  condensation=true
  ride=1
  private wingClouds=[new WingCloud(this.weather),new WingCloud(this.weather)]
  budget=new FrameBudget()
  private mistColor=new T.Color()
  goal:{x:number,y:number,back:boolean,turn?:number}|null=null
  sky?:SkyMark
  glance=false
  pilotSight=false
  rivalVisible?:boolean
  targetView=new TargetView()
  camera=new T.PerspectiveCamera(57,1,.35,48000)
  overheadCam=new T.OrthographicCamera(-1,1,1,-1,1,48000)
  map:Overhead|null=null
  wideMap=false
  cockpit:Cockpit
  renderer:T.WebGLRenderer
  private contextGeneration=0
  private primed=-1
  get paintGeneration(){return this.contextGeneration}
  warmPortrait(plan?:Ending){
    this.fx.warmPortrait(this.renderer,this.camera,this.air.worldTarget,this.contextGeneration)
    if(plan?.paths)for(const id of [0,1] as const){
      const track=plan.paths[id],jet=this.jets[id]
      if(!jet||jet.model!==track.origin.jet)continue
      if(track.kind==='breakup'||track.kind==='wing'||track.sever!==undefined)
        this.wreckFor(jet).prepare(track)
    }
  }
  // Submit the effects that are invisible at spawn while the opening screen
  // is still up. Both the colour target and the display have distinct shader
  // variants. No mock shots, layer changes or extra renders enter the film.
  private prepareCombat(){
    const renderer=this.renderer
    if(this.primed===this.contextGeneration||renderer.getContext().isContextLost())return
    const jet=this.jets[0],world=this.air.worldTarget
    const previous=renderer.getRenderTarget()
    const face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel()
    try{
      this.warmPortrait()
      this.air.prepare(renderer)
      const lens=new T.PerspectiveCamera()
      const trails=[this.wakes[0],jet.plumes[0]]
      for(const mask of [0,1]){
        lens.layers.set(mask)
        renderer.setRenderTarget(mask?null:world)
        const objects=mask?[...trails,this.wingClouds[0]]:[...trails,jet.mist[0],...this.fx.combatMaterials()]
        // Queue whole batches. The renderer walks the lights of the target
        // scene on each compile call. Never reparent the live scene objects.
        const batch=new T.Group()
        for(const obj of objects)if(obj)batch.children.push(obj)
        if(mask===0){
          // Queue visible materials together. Waiting for each tower or
          // aircraft program on its first draw would serialize the cold start.
          const seen=new Set<T.Material|T.Material[]>()
          this.scene.traverseVisible(obj=>{
            if(!obj.layers.test(lens.layers)||!(obj instanceof T.Mesh||obj instanceof T.Points||obj instanceof T.Sprite))return
            if(seen.has(obj.material))return
            seen.add(obj.material)
            batch.children.push(obj)
          })
        }
        renderer.compile(batch,lens,this.scene)
      }
      this.primed=this.contextGeneration
    }finally{
      renderer.setRenderTarget(previous,face,mip)
    }
  }
  jets:Jet[]=[]
  private wrecks=new Map<Jet,Wreckage>()
  private wreckFor(jet:Jet){
    let parts=this.wrecks.get(jet)
    if(!parts){
      parts=new Wreckage(jet)
      parts.visible=false
      this.wrecks.set(jet,parts)
      this.scene.add(parts)
    }
    return parts
  }
  liveries?:[number,number]
  private models=new Map<string,Jet>()
  glow=haloMap()
  wakes:Wake[]=[]
  world:ReturnType<typeof createWorld>
  readonly skyReady:Promise<void>
  relief?:Float32Array
  width=1;height=1;quality=1
  constructor(canvas:HTMLCanvasElement,onEnvironmentReady?:()=>void){
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
    canvas.addEventListener('webglcontextrestored',()=>{
      // A paused view otherwise has no reason to repaint the blank buffer.
      // Schedule a fresh picture, without moving the recording or camera.
      this.contextGeneration++
      onEnvironmentReady?.()
    })
    this.renderer.setClearColor(0x6199bd)
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.toneMapping=T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure=.96
    this.renderer.info.autoReset=false
    let skySettled!:()=>void
    this.skyReady=new Promise<void>(done=>{skySettled=done})
    this.world=createWorld(this.scene,this.weather,this.renderer,this.light,onEnvironmentReady,skySettled)
    this.cockpit=new Cockpit(this.light,onEnvironmentReady)
    this.cockpit.visible=false
    this.camera.add(this.cockpit)
    this.scene.add(this.rush,this.camera,this.boundary,...this.wingClouds)
    for(let i=0;i<2;i++){
      for(let j=0;j<2;j++){
        const wake=new Wake();this.scene.add(wake);this.wakes.push(wake)
      }
    }
  }
  resize(quality:number){
    this.quality=quality
    this.budget.reset()
    this.rescale()
  }
  rescale(scale=this.budget.scale,width=innerWidth,height=innerHeight){
    const quality=this.quality
    const w=this.width=width,h=this.height=height
    this.renderer.setPixelRatio(scale*Math.min(devicePixelRatio,[.8,1.25,2][quality],Math.sqrt([1050000,2240000,4250000][quality]/(w*h))))
    this.renderer.setSize(w,h,false)
    this.air.resize(this.renderer,quality,scale)
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
  }
  project(p:T.Vector3){
    const cam=this.map?this.overheadCam:this.camera
    const n=p.applyMatrix4(cam.matrixWorldInverse)
    const back=n.z>=0
    if(back)n.z=-Math.max(1,n.z)
    n.applyMatrix4(cam.projectionMatrix)
    return {x:(n.x+1)*.5*this.width,y:(1-n.y)*.5*this.height,back}
  }
  // A signature aircraft can change seats when the spectator challenges
  // its pilot. Detach the old pair before reusing either model on the other
  // side. The ordinary finishes still have separate keys, even in a mirror.
  private mountAircraft(s:Match){
    const count=s.free?1:2
    if(this.jets.length===count && this.jets[0].model===s.p[0].jet &&
      this.jets[0].paintId===(this.liveries?.[0]??0) &&
      (s.free || this.jets[1].model===s.p[1].jet && this.jets[1].paintId===(this.liveries?.[1]??1)))return
    for(const jet of this.jets)this.scene.remove(jet)
    this.jets.length=0
    for(let j=0;j<count;j++){
      const paint=this.liveries?.[j]??j
      const model=s.p[j].jet
      // Two programs may choose the very same scheme on the same airframe.
      // Share their atlas, never their animated parts or damage state.
      const key=flightKey(model,paint,j===1&&model===this.jets[0].model&&paint===this.jets[0].paintId)
      let jet=this.models.get(key)
      if(!jet)jet=new Jet(paint,this.glow,model,this.light)
      else this.models.delete(key)
      this.models.set(key,jet)
      this.jets.push(jet)
      this.scene.add(jet)
    }
    for(const [old,jet] of this.models){
      if(this.models.size<=6)break
      const wreck=this.wrecks.get(jet)
      if(wreck){
        this.scene.remove(wreck)
        wreck.traverse(m=>{if(m instanceof T.InstancedMesh)m.dispose();else if(m instanceof T.Mesh)m.geometry.dispose()})
        this.wrecks.delete(jet)
      }
      jet.retire()
      this.models.delete(old)
    }
  }
  draw(s:Match,history:Match[],id:Slot,mode:number,orbit:number,steady:boolean,freeLook:ViewAngles=[0,0],outro=0,live?:SkyCursor|null,inMotion=false,renderTick=s.tick,review=0,showGuides=false,held=false,playing=false,close?:CloseUp,film?:Film,portrait?:EndPortrait,meter=0,finale?:Ending){
    const recorded=s
    let artwork=portrait
    const end=close?outro:s.winner!==null&&s.p.some(u=>!u.life)?outro:0
    const lamp=this.light.uniforms.fireSource.value
    const loss=portrait&&endContact(recorded,portrait)[0]
    if(loss&&portrait)fireLight(lamp,loss.p,loss.hit,portrait,end)
    else lamp.set(0,0,0,0)
    const paths=end>0?film?.paths??aftermath(s):undefined
    if(paths)s=screenMatch(s,paths,end)
    const a=s.p[id],t=renderTick/HZ+end
    // A seek can jump directly into a different cloud bank. Camera,
    // lighting and trails must all use the weather at the requested time.
    this.weather.update(a.map,t)
    const airAtFocus=this.weather.sample(a)
    const cam=this.camera,p=position(a),dir=ahead(a)
    const narrow=Math.max(1,1.34/cam.aspect)
    // A target view is a temporary external camera. The selected mode
    // survives release, and no change enters the simulation or replay.
    if(!live||s.free||end||orbit||!s.p[1-id].life){
      held=false
      this.targetView.reset()
    }
    const seat=!s.free&&!end&&(!!live||mode===0||mode===3||mode===6)
    // External cameras may see over a ridge. The target box and the
    // little radar always describe what the selected pilot can see.
    this.rivalVisible=s.free||!!end||inSight(a,s.p[1-id])
    const drawRival=!seat||this.rivalVisible
    const tracking=held&&this.rivalVisible||this.targetView.active
    // On reacquisition no part of a ribbon may retrace a hidden flight.
    const rivalSince=!seat?0:this.rivalVisible?s.sight?.since??s.tick:Infinity
    if(tracking)mode=0
    const first=mode===3||mode===6
    const inside=mode===6&&!orbit&&!end
    this.cockpit.visible=inside
    const glance=tracking||!!(freeLook.relative||freeLook[0]||freeLook[1])
    this.glance=!!orbit||glance
    // A pilot can still see the gun line through a slewed lens. Free
    // observer or replay cameras must not acquire a new aiming overlay.
    this.pilotSight=!!live&&!orbit&&!end&&!film&&!close&&(mode===0||first)
    this.goal=null
    this.sky=undefined
    let seatTurn:T.Quaternion|undefined
    this.map=mode===2&&!orbit&&!end?overview(s,history,this.width,this.height,this.wideMap):null
    this.boundary.update(a,showGuides&&!this.map&&!end)
    cam.up.copy(Y)
    if(!film&&!orbit&&this.broadcastShot?.lens&&airCamera(cam,s,history,this.broadcastShot,narrow,renderTick)){
      this.glance=true
    }else if(film&&storyCamera(cam,s,id,narrow,film)){
      // No new cut or timer. The farewell may start wide only if a real
      // wreck remains in frame. The observer and quiet pass stay native.
      if(finale&&portrait&&!portrait.quiet&&film.cut==='hero')
        placeAfterimage(cam,finale,recorded,s,id,film,end,d=>endingShot(finale,history,finale.hero+d).effect)
      this.glance=true
    }else if(close){
      placePortrait(cam,a,s.p[1-id],id,narrow,close,portrait,end)
    }else if(mode===8&&!orbit){
      // The spectator owns the orbit and zoom, even when the recorded
      // pilot changed the lens. The same drag axes as a live C glance.
      observerView(cam,a,t,narrow,freeLook,this.height,review)
      this.glance=true
    }else if(mode===15&&!s.free&&!orbit&&!end){
      if(!trailCamera(cam,s,history,id,narrow,this.broadcastShot?.missile))escort(cam,a,t,narrow,steady)
      this.glance=true
    }else if(mode===9&&!s.free&&!orbit){
      const cross=this.broadcastShot?.cross
      if(cross!==undefined&&history[cross])crossingCamera(cam,s,history[cross],narrow)
      else pairView(cam,a,s.p[1-id],narrow)
      this.glance=true
    }else if(end){
      const lost=s.p[0].life<=0?s.p[0]:s.p[1],center=position(lost)
      cam.fov=45
      const distance=81+end*25
      cam.position.copy(center).add(new V(Math.sin(end*.44+.27)*distance,15+9*end,Math.cos(end*.44+.27)*distance))
      cam.position.y=Math.max(ground(cam.position.x,cam.position.z,a.map)+8,cam.position.y)
      cam.lookAt(center.add(new V(0,6+end*3,0)))
    }else if((mode===4||mode===5)&&!orbit&&!glance){
      const q=orientation(a),side=mode===4?-1:1
      const pod=new V(14.3*side,-4.3,7.55).applyQuaternion(q)
      cam.fov=54
      cam.position.copy(p).addScaledVector(pod,narrow)
      clearBoom(cam,a,2)
      cam.up.copy(Y).applyQuaternion(q)
      cam.lookAt(p.clone().add(new V(3.2*side,-.18,-.95).applyQuaternion(q)))
    }else if(this.map){
      placeOverhead(this.overheadCam,this.map,s)
    }else if(mode===7&&!orbit&&!glance){
      escort(cam,a,t,narrow,steady)
    }else if(mode===1||orbit){
      const side=Math.sin(t*.26)*1.3+.12
      const d=orbit||side+1.53
      cam.fov=48
      const elev=Math.atan((6.5+3.9*Math.sin(t*.47))/23)
      const offset=new V(Math.sin(d)*Math.cos(elev),Math.sin(elev),Math.cos(d)*Math.cos(elev))
        .multiplyScalar(25).applyQuaternion(orientation(a,0))
      cam.position.copy(p).addScaledVector(offset,narrow)
      clearBoom(cam,a,5)
      cam.lookAt(p.clone().addScaledVector(dir,1.9))
    }else{
      chase(cam,a,t,narrow,steady,first,inside,this.ride,airAtFocus.inside,this.height,review)
      if(!tracking&&!orbit&&live)seatTurn=followSky(cam,a,live,first)
      if(tracking)this.targetView.apply(cam,a,s.p[1-id],t,held,this.rivalVisible)
      else if(glance){
        glanceFrom(cam,a,freeLook,first)
        if(!orbit&&live&&sightReturning(freeLook,cam))this.glance=false
      }
    }
    if(!this.map){
      cam.near=flightNear(cam.position.y,inside,first?Infinity:cam.position.distanceTo(p))
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
    }
    const lens=this.map?this.overheadCam:cam
    if(live!==null&&(live?live.active:a.mouseAim)&&!this.glance&&!end&&(mode===0||first)){
      const nose=this.project(p.clone().addScaledVector(dir,2000))
      this.sky=skyMark(cam,a,live,this.width,this.height)
      this.goal=this.sky??steeringCue(a,this.width,this.height,mode,steady,nose,live)
      if(live){
        const d=a.yaw-live.yaw
        this.goal.turn=Math.atan2(Math.sin(d),Math.cos(d))*180/Math.PI
      }
      // During the return the nose is away from centre. Trim only the
      // projected line at the screen edge, preserving its true direction.
      if(glance)fitReturningCue(this.goal,nose,this.width,this.height)
    }
    this.renderer.info.reset()
    this.relief=this.world(t,lens,this.quality,s,!!this.map,id,airAtFocus)
    if(inside){
      this.cockpit.update(s,id,history,freeLook,steady,airAtFocus,t,this.condensation,playing,this.relief)
      if(seatTurn)this.cockpit.quaternion.multiply(seatTurn)
    }
    this.rush.update(a,inMotion&&!steady&&!end&&!glance&&!orbit&&this.quality>0&&a.zoom<.08&&(mode===0||first),airAtFocus.inside)
    let overlay=this.boundary.visible
    this.mountAircraft(s)
    for(const pieces of this.wrecks.values())pieces.visible=false
    for(const j of [0,1] as const){
      const cloud=this.wingClouds[j]
      cloud.visible=false
      if(s.free&&j===1){
        this.wakes[2].visible=this.wakes[3].visible=false
        continue
      }
      const unit=s.p[j]
      const jet=this.jets[j]
      // Cloud cover attenuates geometry in the atmospheric pass. Only
      // remove the UI tag, never pop the aircraft off like a terrain mask.
      const visible=j===id||drawRival||unit.clouded
      const local=j===id?airAtFocus:this.weather.sample(unit),sky=this.weather.uniforms
      this.mistColor.copy(sky.cloudTop.value).lerp(sky.cloudShade.value,.13+.53*local.shade)
      const lookBack=inside&&j===id&&(Math.abs(freeLook[0])>.31||!!seatTurn&&Math.abs(seatTurn.w)<.95)
      jet.fromSeat(lookBack)
      jet.visible=visible&&(!(first&&j===id&&!orbit&&!end)||lookBack)
      if(jet.visible){
        const distance=Math.hypot(cam.position.x-unit.x,cam.position.y-unit.y,cam.position.z-unit.z)
        jet.detail(this.map?Infinity:this.height*9*cam.projectionMatrix.elements[5]/Math.max(1,distance))
        const showMist=this.condensation&&!this.map&&!end&&!lookBack
        const blend=cloud.prepare(unit,t,cam,this.weather,this.air.depth,this.quality,this.budget.scale,showMist,local)
        overlay=overlay||cloud.visible
        jet.update(unit,t,local.humidity,this.mistColor,showMist?1-blend:0,s.strikes?.[j?0:1]?.sites)
        const path=paths?.[j]
        const peel=path?.kind==='wing'?wingRelease:path?.sever
        if(unit.life<=0&&path&&(breaks(path.kind)&&end>=splitAt||peel!==undefined&&peel<path.limit&&end>=peel)){
          // Direct seeks can arrive here without a lead-in to prepare
          // the cut. Materials are independent for both seats on rewind.
          const parts=this.wreckFor(jet)
          if(peel!==undefined)parts.peel(unit,path,end,!!portrait&&!portrait.quiet)
          else{
            const sculpt=!!portrait&&!portrait.quiet&&path.kind==='breakup'
            parts.pose(unit,end,sculpt)
            if(sculpt&&parts.seams.length)artwork={...portrait,seam:{track:path,sources:parts.seams}}
          }
          jet.visible=false
        }
        // In E8 the camera can be stabilised, but the wing, its gun and
        // the flash must all stay in the aircraft's actual roll frame.
        if(lookBack&&steady&&!isE8(unit))jet.rotation.z=unit.horizon
      }
      if(!this.map)for(const p of jet.plumes)p.material.uniforms.heat.value*=1-.13*local.inside
      // World-scale aircraft and tracks agree at any viewing distance.
      jet.scale.setScalar(this.map?.scale??1)
      if(this.map)jet.position.y+=this.map.lift
      for(let i=0;i<2;i++){
        const wake=this.wakes[j*2+i],sign=i===0?1:-1
        wake.visible=this.condensation&&jet.visible&&!end&&!this.map&&(j===id||drawRival)
        if(wake.visible)wake.trace(history,s,j,sign,cam,this.weather,renderTick,j===id?0:rivalSince)
      }
    }
    const foreground=this.fx.draw(s,history,lens,this.renderer.domElement.height,end,id,rivalSince,paths,artwork,meter,steady,renderTick)
    if(this.map)this.renderer.render(this.scene,lens)
    else{
      const flow=inMotion&&!steady&&!end&&!this.glance&&a.zoom<.02&&(mode===0||first)&&this.quality>0
      const opening=!s.free&&this.primed!==this.contextGeneration
      if(opening)this.prepareCombat()
      this.air.draw(this.renderer,this.scene,cam,this.jets,s,t,this.heatHaze&&this.quality>0&&!steady,flow?a:undefined,overlay||foreground,this.wakes,id)
      // Three defers the driver checks and location lookup until a shader
      // is actually used. Finish that work for invisible effects too, once,
      // while the opening curtain still covers the first frame.
      if(opening&&this.primed===this.contextGeneration)
        for(const program of this.renderer.info.programs??[])program.getUniforms()
    }
  }
}
