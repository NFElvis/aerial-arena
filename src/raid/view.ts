import {Effects} from '../effects.ts'
import {breaks,wingRelease} from '../aftermath.ts'
import {endPortrait,crossExposure,type EndPortrait} from '../endPortrait.ts'
import {endContact} from '../endGlow.ts'
import {fireLight} from '../killFire.ts'
import {placeEnding141} from './classicLens141.ts'
import type {Camera141,Lens141} from './ending141.ts'
import {flightDocument,review141,wargame15} from '../missionHost.ts'
import * as T from 'three'
import {followSky} from '../skyView.ts'
import type {SkyCursor} from '../steering.ts'
import {type Match,type Slot,position,orientation,HZ} from '../core.ts'
import {wingSlot} from './formation.ts'
import {type Raid,type RaidCamera,type RaidPlane} from './types.ts'
import {chase,glanceFrom,pairView,escort} from '../chase.ts'
import {createWorld} from '../world.ts'
import {FrameBudget} from '../budget.ts'
import {Weather} from '../weather.ts'
import {Atmosphere} from '../atmosphere.ts'
import {Radiance} from '../radiance.ts'
import {Jet,haloMap} from '../jet.ts'
import {Wake} from '../airflow.ts'
import {ground} from '../terrain.ts'
import {allowedPaint} from '../paint.ts'
import {since} from './rules.ts'
import {fleet} from '../fleet.ts'
import {splitAt,Wreckage} from '../wreckage.ts'
import {RaidEffects} from './visualEffects.ts'
import {SpecialFX} from './specialFx.ts'
import {OpticalSight} from './optic.ts'
import {StormFront} from './storm.ts'
import {counterLens} from './countercut.ts'
import {RaidTracks} from './visualTracks.ts'
import {portrait,previewSweep,vectorRig} from './visualAce.ts'
import {XF01,XF27,XF39,FlagshipModel,flagship} from './aceModel.ts'
import {Cockpit} from '../cockpit.ts'

declare const R10_EDITION:boolean
const V=T.Vector3,up=new V(0,1,0)
type Hull={jet:Jet|FlagshipModel,rig?:ReturnType<typeof vectorRig>,wreck?:Wreckage}
const paints=[34,0,32,33,1,1]
export class RaidView {
  readonly camera=new T.PerspectiveCamera(57,1,.35,48000)
  private scene=new T.Scene()
  private weather=new Weather()
  private sky=new Atmosphere(this.weather)
  private storm=new StormFront()
  private light=new Radiance()
  private renderer:T.WebGLRenderer
  relief?:Float32Array
  private world:ReturnType<typeof createWorld>
  private glow=haloMap()
  private wakes=Array.from({length:12},()=>new Wake())
  private models=new Map<string,Hull>()
  private particles=new RaidEffects(this.scene)
  private special=new SpecialFX(this.scene,this.sky.worldTarget)
  private sight=new OpticalSight()
  private tracks=new RaidTracks()
  private history:Match[]=[]
  // Keep E8 terminal particles in their own scene layer. The ordinary
  // multi-plane exhaust and tracers must not flash a second kill.
  private finish?:{layer:T.Scene,fx:Effects}
  // Precompile both rendering passes against the real scene's lights.
  // A temporary batch references the materials without changing parents,
  // camera layers or the contents of the on-screen framebuffer.
  private primeEffects(objects:T.Object3D){
    const r=this.renderer,prior=r.getRenderTarget(),face=r.getActiveCubeFace(),mip=r.getActiveMipmapLevel()
    const lens=new T.PerspectiveCamera()
    try{
      for(const mask of [0,1]){
        const batch=new T.Group()
        lens.layers.set(mask)
        objects.traverse(obj=>{
          if(lens.layers.test(obj.layers)&&(obj instanceof T.Mesh||obj instanceof T.Points||obj instanceof T.Sprite))
            batch.children.push(obj)
        })
        if(!batch.children.length)continue
        r.setRenderTarget(mask?null:this.sky.worldTarget)
        void r.compileAsync(batch,lens,this.scene).catch(()=>{})
      }
    }finally{r.setRenderTarget(prior,face,mip)}
  }
  private prepared=new WeakSet<object>()
  readonly budget=new FrameBudget()
  private clock=0
  private frames=0
  private intro=0
  private tint=new T.Color()
  private last=-1
  private cockpit?:Cockpit
  liveCursor?:SkyCursor
  private seatTurn?:T.Quaternion
  steady=false
  ride=1
  quality=1
  adaptive=true
  haze=true
  mist=true
  private jolt=0
  constructor(canvas:HTMLCanvasElement){
    const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
    renderer.setClearColor(0x88a4b2)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=.96
    this.world=createWorld(this.scene,this.weather,renderer,this.light)
    if(typeof R10_EDITION!=='undefined'&&R10_EDITION){
      this.cockpit=new Cockpit(this.light)
      this.cockpit.visible=false
      this.camera.add(this.cockpit)
      this.scene.add(this.camera)
    }
    this.scene.add(...this.wakes,this.tracks)
    this.resize()
  }
  resize(){
    const r=this.renderer,canvas=r.domElement
    const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight
    const scale=this.budget.scale
    r.setPixelRatio(scale*Math.min(devicePixelRatio,[.8,1.5,2][this.quality],Math.sqrt([1050000,2200000,4250000][this.quality]/(w*h))))
    r.setSize(w,h,false)
    this.sky.resize(r,this.quality,scale)
    this.camera.aspect=w/h
    this.camera.updateProjectionMatrix()
  }
  reset(){
    this.last=-1
    this.jolt=0
    if(this.cockpit)this.cockpit.visible=false
    this.history.length=0
    this.particles.reset()
    this.special.reset()
    // XF fragments are cut from the articulated pose, so stock, open doors
    // and nozzle angle must be sampled again for a different recording.
    for(const item of this.models.values())if(item.jet instanceof FlagshipModel&&item.wreck){
      this.scene.remove(item.wreck)
      item.wreck.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})
      item.jet.releaseWreck()
      delete item.wreck
    }
  }
  effects(s:Raid,restoring=false){
    if(s.tick===this.last)return
    if(s.tick<this.last)this.reset()
    this.last=s.tick
    // The two short trails use position, attitude and wing load only. Avoid
    // copying weapon inventories or the entire pilot memory at 60 Hz.
    this.history[s.tick]={tick:s.tick,p:s.p.map(a=>({
      x:a.x,y:a.y,z:a.z,vx:a.vx,vy:a.vy,vz:a.vz,life:a.life,jet:a.jet,
      yaw:a.yaw,pitch:a.pitch,bank:a.bank,spin:a.spin,port:a.port,starboard:a.starboard,
      load:a.load,speed:a.speed
    }))} as Match
    if(s.tick>199)delete this.history[s.tick-200]
    this.particles.record(s)
    this.special.record(s)
    if(!restoring&&since(s.config.rules,10)){
      for(const e of s.events){
        if(e.type==='kill'&&e.target===0)this.jolt=Math.min(1,this.jolt+.92)
        else if(e.type==='module'&&e.target===0)this.jolt=Math.min(1,this.jolt+.72)
        else if(e.type==='burst'&&e.weapon==='interrupt')this.jolt=Math.min(1,this.jolt+.56)
      }
      if(s.contacts.some(h=>h.airburst&&this.camera.position.distanceTo(new V(h.x,h.y,h.z))<380))
        this.jolt=Math.min(1,this.jolt+.36)
    }
  }
  private mount(a:RaidPlane,id:number,boss:boolean,r7:boolean,paint?:number){
    const xf=boss&&flagship(a)
    // An unavailable user image falls back to the original aircraft colour.
    const color=id===0&&!boss?1:paint===undefined?paints[id]:allowedPaint(a.jet,paint)?paint:0
    const key=id+':'+a.jet+':'+color+(xf?(a.relic?r7?':xf01-r7':':xf01':a.duel?':xf39':':xf27'):boss?':ace':'')
    let m=this.models.get(key)
    if(!m){
      const model=a.relic?XF01:a.duel?XF39:XF27
      const jet=xf?new model(this.glow,this.light,r7):new Jet(color,this.glow,a.jet,this.light)
      m={jet,rig:jet instanceof Jet&&boss&&a.jet==='raven'?vectorRig(jet):undefined}
      this.scene.add(jet)
    }
    this.models.delete(key);this.models.set(key,m)
    return m
  }
  private prune(){
    while(this.models.size>7){
      const [key,{jet,wreck}]=this.models.entries().next().value!
      this.scene.remove(jet)
      if(wreck){
        this.scene.remove(wreck)
        wreck.traverse(obj=>{
          if(obj instanceof T.InstancedMesh)obj.dispose()
          else if(obj instanceof T.Mesh)obj.geometry.dispose()
        })
      }
      jet.retire()
      this.models.delete(key)
    }
  }
  reviewing15=false
  deckInset15=0
  private impactStart?:{camera:T.PerspectiveCamera,source:Raid}
  private recentLoss(s:Raid,i:number,t:number){
    const age=this.particles.age(i,t)
    return s.p[i].life<=0&&age>=0&&age<(s.winner?3.2:this.reviewing15?2.4:1.7)
  }
  // A replay seek or Tab can select a seat lost earlier in a long fight.
  // Keep a fresh loss in shot long enough to see it. Then take the next
  // surviving seat in the same order as Tab, never an empty camera pivot.
  private follow(s:Raid,opt:RaidCamera,t:number){
    const i=s.p[opt.focus]?opt.focus:0
    if(opt.hangar||s.p[i].life>0||this.recentLoss(s,i,t))return i
    for(let offset=1;offset<s.p.length;offset++){
      const next=(i+offset)%s.p.length
      if(s.p[next].life>0)return opt.focus=next
    }
    const last=s.p.findIndex((_,j)=>this.recentLoss(s,j,t))
    return opt.focus=last<0?i:last
  }
  private lens(s:Raid,opt:RaidCamera,focus:number,a:RaidPlane,t:number,classic?:Lens141,art?:EndPortrait){
    const cam=this.camera,narrow=Math.max(1,1.34/cam.aspect)
    const r10View=!opt.hangar&&opt.mode==='chase'&&since(s.config.rules,10)?(opt.cockpitView??'chase'):'chase'
    const first=r10View==='hud'||r10View==='cockpit'
    const inside=r10View==='cockpit'&&!!this.cockpit&&a.life>0
    this.seatTurn=undefined
    cam.up.copy(up)
    if(cam.view?.enabled)cam.clearViewOffset()
    if(opt.mode!=='missile')delete opt.renderedProjectile
    if(opt.impact15===undefined)this.impactStart=undefined
    if(classic)placeEnding141(cam,classic,art)
    else if(opt.impact15!==undefined){
      // Carry the last real framing into the explosion. Only tighten the
      // field of view when the wreck was in shot. Never fly through terrain.
      const point=position(s.p[opt.impact15]),age=opt.outro??0
      if(this.impactStart?.source!==s){
        const camera=new T.PerspectiveCamera(cam.fov,cam.aspect,cam.near,cam.far)
        camera.position.copy(cam.position);camera.quaternion.copy(cam.quaternion);camera.updateMatrixWorld()
        this.impactStart={camera,source:s}
      }
      const start=this.impactStart.camera
      const dist=point.distanceTo(start.position),at=point.clone().project(start)
      if(dist>32&&Math.abs(at.x)<1.15&&Math.abs(at.y)<1.15&&at.z>0&&at.z<1){
        const f=T.MathUtils.smoothstep(age,0,.66)
        cam.position.copy(start.position);cam.lookAt(point)
        cam.quaternion.copy(start.quaternion.clone().slerp(cam.quaternion,f*.88))
        cam.fov=T.MathUtils.lerp(start.fov,Math.min(start.fov,Math.max(23,6300/dist)),f)
      }else portrait(cam,s.p[opt.impact15],t)
    }
    else if(opt.hangar){
      const w=this.renderer.domElement.width,h=this.renderer.domElement.height
      const xf=flagship(a)
      const side=a.relic?-2.264-.105*Math.sin(.173*t):xf?-2.09-.10*Math.sin(.14*t):-1.98-.13*Math.sin(.14*t)
      const arm=new V(Math.sin(side),xf?(a.duel?-.054:.003)+.015*Math.cos(.17*t):.32+.044*Math.cos(.17*t),Math.cos(side))
      const px=this.renderer.domElement.clientWidth
      const portrait=px<=720&&cam.aspect<1
      // Match the prep column's minimum width on small landscape windows.
      const left=Math.max(.38,Math.min(.67,397/Math.max(1,px)))
      const span=portrait?.68:.405*(.98-left)/.60
      cam.fov=32
      const dist=(a.relic?31.41:a.duel?25.5:xf?21.75:17.1*fleet[a.jet].distance)/(2*Math.tan(Math.PI*cam.fov/360)*Math.min(1.03,span*cam.aspect))
      cam.position.copy(position(a)).add(arm.normalize().multiplyScalar(dist).applyQuaternion(orientation(a,0)))
      cam.lookAt(position(a).add(new V(0,0,a.relic?-3.15:-1.2).applyQuaternion(orientation(a,0))))
      const height=this.renderer.domElement.clientHeight
      const bottom=portrait&&since(s.config.rules,12)?flightDocument().getElementById('raidPrep')?.getBoundingClientRect().bottom:undefined
      const menuOffset=bottom!==undefined&&height-bottom>128?-Math.min(.38,bottom/(2*height)):.26
      cam.setViewOffset(w,h,portrait?0:(.01-left*.5)*w,portrait?menuOffset*h:.07*h,w,h)
    }else if(since(s.config.rules,8)&&counterLens(s,opt,cam,narrow)){
      // Pose set by the selected replay insert. Use normal clipping below.
    }else if(opt.mode==='portrait'){
      portrait(cam,a,opt.shotTime??t)
    }else if(opt.mode==='wide'){
      const group=s.p.filter((p,i)=>p.life>0||this.recentLoss(s,i,t))
      if(!group.length)group.push(a)
      const box=new T.Box3().setFromPoints(group.map(position)),center=box.getCenter(new V())
      const radius=Math.max(112,...group.map(p=>position(p).distanceTo(center)))
      const dist=radius*3.70
      cam.position.copy(center).addScaledVector(new V(.19,.86,.48).normalize(),dist)
      cam.fov=2*Math.atan(Math.tan(Math.PI*24/180)/Math.min(1,cam.aspect))*180/Math.PI
      cam.lookAt(center)
    }else if(opt.mode==='track'&&a.duel&&a.arsenal&&a.life){
      // Frame the firing aircraft and the release corridor together from
      // above a shoulder. A normal chase lens can fly inside the plume.
      const r=a.arsenal,p=position(a)
      const forward=new V(...r.aim).sub(p).normalize()
      const axis=forward.clone().cross(up)
      if(axis.lengthSq()<.001)axis.set(1,0,0)
      axis.normalize()
      const lift=axis.clone().cross(forward).normalize()
      const sun=r.kind==='sun',volley=r.kind==='salvo'
      const f=r.age/(r.duration+r.charge)
      const offset=(sun?26:volley?7:14)*(1-.34*f)*r.side
      cam.position.copy(p).addScaledVector(forward,-(volley?58:51)*narrow)
        .addScaledVector(axis,offset).addScaledVector(lift,12+6*f)
      cam.position.y=Math.max(cam.position.y,ground(cam.position.x,cam.position.z,a.map)+4)
      cam.fov=volley?48:42
      cam.lookAt(p.clone().addScaledVector(forward,volley?50:28))
    }else if(opt.mode==='track'){
      const id=(opt as RaidCamera&{partner?:number}).partner??s.target[focus]
      const target=s.p[id]&&(s.p[id].life>0||this.recentLoss(s,id,t))?s.p[id]:
        s.p.find((b,i)=>b.life>0&&i!==focus&&(!wargame15||!s.network||s.sides![i]!==s.sides![focus]))
      if(target&&target!==a)pairView(cam,a,target,narrow)
      else escort(cam,a,t,narrow,true)
    }else if(opt.mode==='missile'){
      const rounds=s.projectiles.filter(r=>r.kind==='chaser'&&!r.passed)
      const projectile=(opt as RaidCamera&{projectile?:number}).projectile
      const preferred=rounds.find(r=>r.id===projectile)
      const q=wargame15&&s.network&&projectile!==undefined?preferred:
        preferred??rounds.find(r=>r.owner===focus)??rounds.find(r=>r.target===focus)??rounds[0]
      opt.renderedProjectile=q?.id
      if(q){
        const dir=new V(q.dx,q.dy,q.dz),right=dir.clone().cross(up).normalize()
        const aircraft=s.p[q.owner],from=position(aircraft),delta=new V().copy(q).sub(from)
        const clear=T.MathUtils.smoothstep(delta.length(),20,54)
        const launchOffset=new V(q.lane%2?7:-7,-5,0).applyQuaternion(orientation(aircraft))
        launchOffset.lerp(right.multiplyScalar(2.25).addScaledVector(up,1.5),clear)
        cam.position.copy(q).addScaledVector(dir,-10*narrow).add(launchOffset)
        cam.position.y=Math.max(cam.position.y,ground(cam.position.x,cam.position.z,a.map)+1.4)
        cam.fov=43
        cam.lookAt(new V(q.x,q.y,q.z).addScaledVector(dir,1.5+clear*7.5))
      }else escort(cam,a,t,narrow,false)
    }else{
      chase(cam,opt.zoom&&!this.liveCursor?{...a,zoom:1}:a,t,narrow,this.steady,first,inside,this.ride,this.weather.sample(a).inside)
      if(r10View==='chase'&&!opt.hangar&&since(s.config.rules,10)&&!opt.look){
        cam.position.addScaledVector(new V(0,1,0).applyQuaternion(cam.quaternion),1.35)
      }
      if(this.liveCursor)this.seatTurn=followSky(cam,a,this.liveCursor,first)
      if(opt.look)glanceFrom(cam,a,opt.look,first)
      if(!this.steady&&this.jolt>.005&&!opt.hangar&&since(s.config.rules,10)){
        const amp=this.jolt*.0095*this.ride
        cam.rotateZ(Math.sin(t*71)*amp*.7)
        cam.rotateX(Math.cos(t*97)*amp)
      }
    }
    // A short landscape window can lose its entire chase subject behind
    // the deck. Shift only external spectator framing, never pilot aim.
    if(this.deckInset15>0&&!classic&&!opt.hangar&&!first&&opt.impact15===undefined){
      const {clientWidth:w,clientHeight:h}=this.renderer.domElement
      if(w&&h&&h<580){
        const lift=Math.max(0,this.deckInset15-h*.14)
        const offset=Math.min(h*.28,lift*(opt.mode==='chase'?.98:.5))
        if(offset>0)cam.setViewOffset(w,h,0,offset,w,h)
      }
    }
    const boom=cam.position.distanceTo(position(a))
    cam.near=opt.mode==='missile'?.26:opt.mode==='wide'?Math.max(1,boom*.001):inside?.35:.35+Math.min(3.65,Math.max(0,(cam.position.y-380)*.00175),Math.max(0,(boom-12)*.45))
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  draw(s:Raid,opt:RaidCamera,dt:number){
    const hangar=!!opt.hangar
    const classic=(opt as Partial<Camera141>).classic141
    // Changing the drawing-buffer size clears the visible WebGL canvas.
    // Apply the frame budget before painting, including on a paused seek.
    // A change after the composite used to leave only the separate HUD.
    if(dt>0&&dt<.25&&!hangar){
      this.clock+=dt;this.frames++
      if(this.clock>=1){
        if(this.adaptive&&this.budget.observe(this.frames/this.clock))this.resize()
        this.clock=this.frames=0
      }
    }
    if(hangar)this.intro+=Math.min(.1,Math.max(0,dt))
    else{
      if(dt>0&&dt<.25)this.jolt*=Math.exp(-dt*10.5)
      if(s.tick!==this.last)this.effects(classic?.ending.source[s.tick]??s)
    }
    const tick=classic?.shot.renderTick??s.tick
    const t=hangar?this.intro:tick/HZ+(opt.outro??0)
    const focus=classic?opt.focus:this.follow(s,opt,t)
    const sceneSpot=s.p[focus].duel?{x:0,y:750,z:800}:flagship(s.p[focus])?{x:4700,y:750,z:1200}:{x:-427,y:895,z:730}
    const planes=hangar?s.p.map((p,j)=>j===focus?{...p,...sceneSpot,yaw:-.65,pitch:.025,bank:(p.relic?.827:p.duel?.72:flagship(p)?.65:.25)+.03*Math.sin(t*.18),spin:0,
      sweep:p.relic?opt.wingPreview??previewSweep(t):p.sweep,
      throttle:.77,surge:p.relic?.109:flagship(p)?.41:.055,zoom:0,flash:0,life:100,hitAge:10,load:.1}:p):s.p
    const a=planes[focus],cam=this.camera,renderer=this.renderer
    const r10View=!hangar&&opt.mode==='chase'&&since(s.config.rules,10)?(opt.cockpitView??'chase'):'chase'
    const isFirst=(r10View==='hud'||r10View==='cockpit')&&a.life>0
    const inCockpit=r10View==='cockpit'&&!!this.cockpit&&a.life>0
    this.storm.begin(s,hangar)
    this.weather.update(a.map,t)
    const quiet=!!classic&&(this.steady||matchMedia('(prefers-reduced-motion: reduce)').matches)
    const art=classic&&endPortrait(classic.shot.image,classic.film,classic.age,true,quiet)
    let ink=art
    const lamp=this.light.uniforms.fireSource.value
    const loss=classic&&art&&endContact(classic.shot.image,art)[0]
    if(classic&&art&&loss)fireLight(lamp,loss.p,loss.hit,art,classic.shot.effect)
    else lamp.set(0,0,0,0)
    this.lens(s,opt,focus,a,t,classic,art)
    if(!this.finish&&(classic||review141&&!!s.network)){
      const layer=new T.Scene()
      layer.visible=false
      this.scene.add(layer)
      const fx=new Effects(layer)
      fx.warmPortrait(renderer,cam,this.sky.worldTarget,0)
      this.finish={layer,fx}
      this.primeEffects(layer)
    }
    const local=this.weather.sample(a),u=this.weather.uniforms
    // The R1 world build projects every live airframe in one surface pass.
    const visible={p:hangar?[a]:planes,tick:s.tick,free:hangar} as Match
    const subject=hangar?0:focus as Slot
    const quality=this.budget.scale<.75?0:this.quality
    this.relief=this.world(t,cam,quality,visible,false,subject,local)
    if(this.cockpit){
      this.cockpit.visible=inCockpit
      if(inCockpit){
        const foe=s.p[s.target[focus]]??a
        const duelMatch={tick:s.tick,p:[a,foe],free:false,sight:null} as unknown as Match
        this.cockpit.update(duelMatch,0,[],opt.look??[0,0],this.steady,local,t,this.mist,dt>0&&!hangar,this.relief)
        if(this.seatTurn)this.cockpit.quaternion.multiply(this.seatTurn)
      }
    }
    this.storm.update(s,this.scene,this.weather,this.light,t,hangar)
    for(const {jet,wreck} of this.models.values()){jet.visible=false;if(wreck)wreck.visible=false}
    for(const wake of this.wakes)wake.visible=false
    const jets:Jet[]=[]
    for(let i=0;i<planes.length;i++){
      if(hangar&&i!==focus)continue
      const unit=planes[i],item=this.mount(unit,i,i===0&&s.config.boss!=='spar',since(s.config.rules,7),s.network&&!s.sides![i]?(s.config.redPaints?.[wingSlot(s.config,i)-1]??1):i?s.config.paints?.[i-1]:undefined)
      const {jet}=item
      // Atmosphere uses only Object3D transforms and the shared plumes array.
      jets.push(jet as Jet)
      const slot=classic?.ending.pair.indexOf(i)??-1
      // Prepare just the actual break/wing cut during the lead-in. The
      // pilot's jet and the wreck stay separate until the recorded impact.
      const future=classic&&slot>=0?classic.ending.plan.paths?.[slot]:undefined
      if(classic&&future&&!quiet&&!classic.ending.orphan&&classic.age<-.18&&
        classic.age+classic.ending.plan.pre>.3&&!this.prepared.has(future)&&
        (future.kind==='breakup'||future.kind==='wing'||future.sever!==undefined)){
        if(!item.wreck){item.wreck=new Wreckage(jet);this.scene.add(item.wreck)}
        item.wreck.visible=false
        item.wreck.prepare(future)
        this.prepared.add(future)
        this.primeEffects(item.wreck)
      }
      const path=classic&&classic.age>=0&&slot>=0?classic.film.paths?.[slot]:undefined
      const age=hangar||unit.life>0?-1:path?classic!.shot.effect:this.particles.age(i,t)
      if(classic?.ending.orphan&&i===classic.ending.actor&&!unit.life||!path&&age>3.2)continue
      const distance=cam.position.distanceTo(position(unit))
      const sky=i===focus?local:this.weather.sample(unit)
      this.tint.copy(u.cloudTop.value).lerp(u.cloudShade.value,.13+.53*sky.shade)
      const lookBack=inCockpit&&i===focus&&(!!opt.look&&Math.abs(opt.look[0])>.31||!!this.seatTurn&&Math.abs(this.seatTurn.w)<.95)
      jet.visible=!(isFirst&&i===focus)||lookBack
      jet.detail(age>=0?1e4:renderer.domElement.height*9*cam.projectionMatrix.elements[5]/Math.max(1,distance))
      jet.update(unit,t,sky.humidity,this.tint,hangar?0:1,hangar?undefined:this.particles.sites[i])
      item.rig?.(unit,distance)
      const peel=path?.kind==='wing'?wingRelease:path?.sever
      const loose=peel!==undefined&&path&&peel<path.limit&&age>=peel
      if(loose||age>=splitAt&&(!path||breaks(path.kind))){
        if(!item.wreck){item.wreck=new Wreckage(jet);this.scene.add(item.wreck)}
        if(loose)item.wreck.peel(unit,path,age,!!art&&!quiet)
        else{
          const sculpt=!!art&&!quiet&&path?.kind==='breakup'
          item.wreck.pose(unit,age,sculpt)
          if(sculpt&&item.wreck.seams.length)ink={...art,seam:{track:path,sources:item.wreck.seams}}
        }
        jet.visible=false
      }
      if(this.mist&&!hangar&&!classic?.shot.effect&&!flagship(unit)&&age<0&&!(isFirst&&i===focus)&&distance<1200&&unit.load>.2)for(let k=0;k<2;k++){
        const wake=this.wakes[i*2+k]
        wake.visible=true
        wake.trace(this.history,visible,i as Slot,k?-1:1,cam,this.weather,tick)
      }
    }
    this.prune()
    this.tracks.visible=!hangar&&opt.mode==='wide'
    if(this.tracks.visible)this.tracks.update(s,this.history,cam,renderer.domElement.height)
    const fx=this.special.draw(s,cam,renderer.domElement.height,t,hangar,focus)
    // Use the real multi-aircraft weapon tracks until impact. The old
    // effects reconstruct the exact strike and subsequent motion from the
    // same two trajectories that position the close camera.
    const terminal=classic&&classic.age>=0&&!classic.ending.orphan
    if(this.finish)this.finish.layer.visible=!!terminal
    const flight=classic&&tick!==s.tick?{...s,tick}:s
    let overlay=this.particles.draw(flight,cam,renderer.domElement.height,t,hangar||!!terminal)||fx
    if(terminal){
      const {screen,film,id,ending,shot,age}=classic
      const meter=crossExposure(ending.frames[ending.plan.tick],film,age,true)
      overlay=this.finish!.fx.draw(screen,ending.frames,cam,renderer.domElement.height,shot.effect,id,0,
        shot.effect?film.paths:undefined,ink,meter,quiet,tick)||overlay
    }
    this.sky.draw(renderer,this.scene,cam,jets,visible,t,this.haze&&!hangar&&quality>0,undefined,overlay||this.tracks.visible,this.wakes,subject)
    this.storm.end()
    if(opt.optic&&jets[0])this.sight.draw(s,opt,this.scene,renderer,jets[0])
  }
}
