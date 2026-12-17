import {ownerOf} from './acePaint.ts'
import {crew} from './challengers.ts'
import {anchors} from './stage.ts'
import {reserved} from './payload.ts'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Jet,haloMap} from './jet.ts'
import {Radiance} from './radiance.ts'
import {exterior} from './outerShape.ts'
import {fleet,type Airframe} from './fleet.ts'
import {kitCapacity,type Kit} from './catalog.ts'
import {bayAngle,building,apron} from './bay.ts'
import {orbitRadius,OrbitBudget,WakeBudget} from './hangarCamera.ts'
import {ParkedCache} from './parkedCache.ts'
import type {ParkedParts} from './parkedParts.ts'
import {HangarControls} from './hangarControls.ts'
import {HangarSampling} from './hangarSampling.ts'

declare const PARK_PARTS:string,AIRFIELD:string,HANGAR_OUTLINES:Record<Airframe,number[]>

// Offsets are local to the game's artwork. The underside and wing roots
// differ on each mesh. The Blender objects share a ground-level origin.
export const mounts:Record<Airframe,[number,number,number,number]>={
  falcon:[2.24,-5.64,1.88,1.44],wisp:[2.13,-5.09,1.36,1.24],
  volt:[2.32,-6.23,1.98,1.68],orca:[2.4,-4.88,2.08,1.14],raven:[2.26,-6,1.85,1.15]
}

export function displayModel(id:Airframe,gear:T.Group,halo:T.Texture,light:Radiance,parts?:ParkedParts,team=0){
  const root=new T.Group(),jet=new Jet(team,halo,id,light,'parked',parts)
  const [height,nose,track,rear]=mounts[id]
  root.rotation.y=Math.PI+bayAngle
  const center=(exterior[id].nose+exterior[id].tail)/2
  jet.position.set(0,height,-center)
  root.add(jet)
  const wheels:T.Object3D[]=[]
  for(const sign of [0,-1,1]){
    const wheel=gear.getObjectByName(sign?'Main':'Nose')!.clone()
    wheel.position.set(sign*track,0,(sign?rear:nose)-center)
    wheel.scale.set(sign||1,1,1)
    wheel.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true})
    root.add(wheel);wheels.push(wheel)
  }
  const stop=new T.BoxGeometry(.52,.179,.27)
  const stopPaint=new T.MeshStandardMaterial({color:0xe59928,metalness:.16,roughness:.56})
  const grip=new T.BoxGeometry(.08,.184,.273)
  const gripPaint=new T.MeshStandardMaterial({color:0x232836,roughness:.82})
  for(const sign of [-1,1]){
    const block=new T.Mesh(stop,stopPaint)
    block.position.set(sign*track,.09,rear-center-.48)
    for(const offset of [-.155,.155]){
      const stripe=new T.Mesh(grip,gripPaint);stripe.position.x=offset;block.add(stripe)
    }
    block.castShadow=block.receiveShadow=true;root.add(block)
  }
  const update=(kit:Kit)=>{
    jet.animate({...kit,rockets:kitCapacity(kit),stock:kit.pack,lift:0,turn:0,load:0,throttle:-1,surge:0,engine:0},.52)
    jet.lamps.forEach(o=>{o.scale.setScalar(.61);o.material.opacity=.69})
    jet.glows.forEach(o=>o.visible=false)
  }
  const release=()=>{
    // Only dispose resources unique to this jet. The store geometry,
    // gear, lamp texture and studio lighting have a longer lifetime.
    const materials=new Set<T.Material>(),textures=new Set<T.Texture>()
    jet.traverse(obj=>{
      if(obj===jet.stores){jet.stores.dispose();return}
      if(obj instanceof T.InstancedMesh)obj.dispose()
      if(obj instanceof T.Mesh)obj.geometry.dispose()
      if(obj instanceof T.Mesh||obj instanceof T.Sprite)materials.add(obj.material)
    })
    for(const mat of materials){
      if(mat instanceof T.MeshStandardMaterial){
        if(mat.map)textures.add(mat.map)
        if(mat.bumpMap)textures.add(mat.bumpMap)
      }
      mat.dispose()
    }
    for(const tex of textures)tex.dispose()
    stop.dispose();stopPaint.dispose();grip.dispose();gripPaint.dispose()
  }
  return {jet,team,root,wheels,update,release}
}

function shadows(root:T.Group,wheels:T.Object3D[]){
  const plane=new T.PlaneGeometry(1,1)
  const spot=document.createElement('canvas')
  spot.width=spot.height=128
  const g=spot.getContext('2d')!,grad=g.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'#ffffff');grad.addColorStop(.38,'#ffffffac');grad.addColorStop(1,'#ffffff00')
  g.fillStyle=grad;g.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(spot)
  const group=new T.Group()
  function patch(x:number,z:number,w:number,h:number,a:number){
    const m=new T.MeshBasicMaterial({color:0x010309,map,transparent:true,opacity:a,depthWrite:false})
    const mesh=new T.Mesh(plane,m)
    mesh.position.set(x,.018,z);mesh.rotation.x=-Math.PI/2;mesh.scale.set(w,h,1)
    group.add(mesh)
  }
  patch(0,0,7.2,18,.61);patch(0,2,14,6,.26)
  for(const {position:{x,z}} of wheels){
    patch(x,z,.82,1.28,.98);patch(x,z,1.74,2.4,.57)
  }
  root.add(group)
  return ()=>{root.remove(group);map.dispose();plane.dispose();for(const o of group.children)(o as T.Mesh<T.PlaneGeometry,T.Material>).material.dispose()}
}

export class Parking {
  private scene=new T.Scene()
  private cam=new T.PerspectiveCamera(26,1,.2,245)
  private renderer?:T.WebGLRenderer
  private frameId=0
  private halo=haloMap()
  private light=new Radiance()
  private gear?:T.Group
  private plane?:ReturnType<typeof displayModel>
  private samples:T.Vector3[]=[]
  private outlines=new Map<Airframe,T.Vector3[]>()
  private tmp=new T.Vector3()
  private vp=new T.Matrix4()
  private center=new T.Vector3(0,2.89,0)
  private budget=new OrbitBudget()
  private wake=new WakeBudget()
  private sampling=new HangarSampling()
  private reflect=true
  private viewportWidth=0
  private viewportHeight=0
  private ratio=1
  private restoreQuality=0
  private lastPose={angle:NaN,tilt:0,zoom:0,edit:0,clear:0,w:0,h:0}
  private lastMove=0
  private quality=1
  private adaptive=true
  private cache:ParkedCache<ReturnType<typeof displayModel>>
  private uploads=new Set<T.Texture>()
  private nextUpload=0
  private kit?:Kit
  private team=0
  private markKey?:string
  private markIndex=-1
  private suspended=false
  private failed=false
  private dirty=false
  private shadowDirty=true
  readonly controls:HangarControls
  private canvas:HTMLCanvasElement
  constructor(canvas:HTMLCanvasElement){
    this.canvas=canvas
    this.controls=new HangarControls(canvas,this.draw)
    this.cache=new ParkedCache((id,team,parts)=>{
      const model=displayModel(id,this.gear!,this.halo,this.light,parts,team)
      const releaseModel=model.release
      const releaseShadows=shadows(model.root,model.wheels)
      model.release=()=>{
        if(parts){
          this.uploads.delete(parts.atlas.map)
          this.uploads.delete(parts.atlas.surface)
        }
        releaseShadows()
        releaseModel()
      }
      if(parts){
        this.uploads.add(parts.atlas.map)
        this.uploads.add(parts.atlas.surface)
        this.warm()
      }
      // A new selection can overtake background preloading. Stage its two
      // large textures on separate frames and draw the last model meanwhile.
      return Object.assign(model,{prepare:()=>{
        if(parts){
          for(const texture of [parts.atlas.map,parts.atlas.surface]){
            if(!this.uploads.delete(texture))continue
            this.renderer!.initTexture(texture)
            return false
          }
        }
        return true
      }})
    },this.draw)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)this.warm()})
    new ResizeObserver(()=>this.draw()).observe(canvas)
    canvas.addEventListener('webglcontextrestored',()=>{this.shadowDirty=true;this.draw()})
  }
  setQuality(level:number,adaptive:boolean){
    this.quality=level
    this.adaptive=adaptive
    this.resetBudget()
    this.draw()
  }
  private resetBudget(){
    clearTimeout(this.restoreQuality)
    this.restoreQuality=this.lastMove=0
    this.ratio=1
    this.budget.reset()
  }
  private finishMotion=()=>{
    this.restoreQuality=0
    if(this.controls.settling){
      this.restoreQuality=window.setTimeout(this.finishMotion,280)
      return
    }
    this.resetBudget()
    this.draw()
  }
  // Upload one unrequested atlas at a time, only between interactions.
  private warm(){
    if(!this.uploads.size||this.nextUpload||this.failed||document.hidden)return
    this.nextUpload=window.setTimeout(()=>{
      this.nextUpload=0
      if(!this.dirty&&!this.controls.settling&&!document.hidden&&this.renderer){
        const texture=this.uploads.values().next().value
        if(texture){
          this.uploads.delete(texture)
          this.renderer.initTexture(texture)
        }
      }
      this.warm()
    },this.controls.settling?180:26)
  }
  suspend(){
    this.suspended=true
    this.resetBudget()
    this.controls.stop()
    cancelAnimationFrame(this.frameId)
    this.frameId=0
    this.cache.suspend()
    clearTimeout(this.nextUpload)
    this.nextUpload=0
    this.uploads.clear()
  }
  resume(){this.suspended=false;this.cache.resume()}
  reset(){this.controls.reset()}
  move(edit:boolean,gear=false){this.controls.move(edit,gear)}
  markStores(key?:string,index=-1){
    if(this.markKey===key&&index===this.markIndex)return
    this.markKey=key;this.markIndex=index
    const pins=document.getElementById('storePins')
    if(!pins)return
    pins.replaceChildren()
    this.lastPose.w=-1
    this.draw()
  }
  private updatePins(cam:T.PerspectiveCamera,opacity:number){
    if(!this.markKey||!this.plane)return
    const box=document.getElementById('storePins')
    if(!box)return
    const pack=this.kit?.pack??'',jet=this.plane.jet
    const locations=anchors(jet.model)
    let index=0
    for(const [i,v] of locations.entries()){
      if(pack[i]!==this.markKey||this.markKey==='R'&&reserved(i))continue
      if(this.markIndex>=0&&this.markIndex!==i&&!(this.markKey==='R'&&(i>>1)===(this.markIndex>>1)))continue
      const p=this.tmp.set(v.x,v.y,v.z).applyMatrix4(jet.matrixWorld).project(cam)
      const tag=(box.children.item(index++) as HTMLElement|null)??document.createElement('i')
      tag.style.left=(50+50*p.x)+'%'
      tag.style.top=(50-50*p.y)+'%'
      if(!tag.parentNode)box.append(tag)
    }
    while(box.children.length>index)box.lastElementChild!.remove()
    box.style.opacity=String(opacity)
  }
  show(kit:Kit,red:boolean|number=false){
    if(this.team===+red&&this.kit&&this.kit.jet===kit.jet&&this.kit.gun===kit.gun&&this.kit.missile===kit.missile&&this.kit.pack===kit.pack)return
    this.team=+red;this.kit={...kit};this.dirty=true;this.draw()
  }
  private draw=()=>{
    if(this.frameId||this.failed||this.suspended)return
    this.frameId=requestAnimationFrame(this.frame)
  }
  private async init(){
    const scene=this.scene
    const r=this.renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:false,alpha:false})
    r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=.91
    r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;r.shadowMap.autoUpdate=false
    const [glb,sky]=await Promise.all([
      new GLTFLoader().parseAsync(Uint8Array.from(atob(PARK_PARTS),c=>c.charCodeAt(0)).buffer,''),
      new T.TextureLoader().loadAsync(AIRFIELD)
    ])
    scene.background=new T.Color(0xd5e6f5)
    scene.fog=new T.Fog(0x8c9ea7,26,116)
    sky.colorSpace=T.SRGBColorSpace
    // Bend the panorama around the apron so even a low, oblique view
    // through the open door never reaches the side of a flat picture.
    sky.wrapS=T.MirroredRepeatWrapping
    const screen=new T.PlaneGeometry(576,110.25,128,1)
    const pos=screen.attributes.position,uv=screen.attributes.uv
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),a=x/136+.79
      uv.setX(i,.5+(x+33)/229)
      pos.setXYZ(i,136*Math.sin(a),pos.getY(i),-136*Math.cos(a))
    }
    const horizon=new T.Mesh(screen,new T.MeshBasicMaterial({map:sky,toneMapped:false,fog:false}))
    horizon.material.color.multiplyScalar(1.66)
    horizon.position.y=27.28;scene.add(horizon)
    const lamp=(color:number,i:number,x:number,y:number,z:number)=>{
      const l=new T.DirectionalLight(color,i);l.position.set(x,y,z);scene.add(l);return l
    }
    scene.add(new T.HemisphereLight(0xe0ebff,0x959996,.68))
    const sun=lamp(0xfff5e3,3.4,14,11,-14)
    sun.castShadow=true
    const shadow=sun.shadow
    Object.assign(shadow.camera,{left:-12,right:12,bottom:-11,top:11,near:.5,far:58})
    shadow.camera.updateProjectionMatrix();shadow.mapSize.set(1536,1536)
    shadow.normalBias=.023;shadow.bias=-.00019;shadow.radius=6
    lamp(0xe2edff,1.54,-7,12,4)
    lamp(0xffedd6,.43,2,1,9)
    const pool=new T.PointLight(0xf9f6ed,35,14)
    pool.position.set(4,4.85,-.7);scene.add(pool)
    const softbox=new T.PointLight(0xf4f9ff,35,15)
    softbox.position.set(-5.7,7.2,2);scene.add(softbox)
    const u=this.light.uniforms
    u.zenithTint.value.setHex(0xa5c6da);u.bounceTint.value.setHex(0x767875)
    u.directTint.value.setHex(0xfff2dc);u.lightVector.value.copy(sun.position).normalize()
    building(scene,this.halo)
    // Capture the actual roof, lights and open door once, before adding the
    // mirror floor or the aircraft. This environment is shared across swaps.
    const env=new T.PMREMGenerator(r)
    scene.environment=env.fromScene(scene,0,.25,220,{size:128,position:new T.Vector3(0,2,0)}).texture
    scene.environmentIntensity=.53
    env.dispose()
    const floor=apron(),reflect=floor.onBeforeRender
    floor.onBeforeRender=(...args)=>{if(this.reflect)reflect.apply(floor,args)}
    scene.add(floor)
    const shade=new T.Mesh(new T.PlaneGeometry(33,33),new T.ShadowMaterial({opacity:.225,depthWrite:false,color:0x050d1a}))
    shade.rotation.x=-Math.PI/2;shade.position.y=.01;shade.receiveShadow=true;scene.add(shade)
    scene.matrixWorldAutoUpdate=false
    this.gear=glb.scene
    this.draw()
  }
  private replace(){
    const kit=this.kit!
    if(kit.jet!==this.plane?.jet.model||this.team!==this.plane.team){
      const next=this.cache.get(kit.jet,this.team)
      if(!next){
        this.canvas.setAttribute('aria-busy','true')
        return
      }
      if(this.plane){
        this.scene.remove(this.plane.root)
      }
      this.plane=next
      this.scene.add(next.root)
      next.update(kit)
      next.root.updateMatrixWorld(true)
      if(!this.outlines.has(kit.jet)){
        const hull=HANGAR_OUTLINES[kit.jet],outline:T.Vector3[]=[]
        for(let i=0;i<hull.length;i+=3)outline.push(new T.Vector3().fromArray(hull,i).multiplyScalar(.001))
        this.outlines.set(kit.jet,outline)
      }
      this.samples=this.outlines.get(kit.jet)!
    }else{
      this.cache.get(kit.jet,this.team)
      this.plane.update(kit)
    }
    this.scene.updateMatrixWorld(true)
    this.canvas.removeAttribute('aria-busy')
    const pilot=ownerOf(kit.jet,this.team)
    this.canvas.setAttribute('aria-label',(pilot?crew[pilot].callsign+' · ':this.team?'红方':'')+fleet[kit.jet].name+'，拖动环视，滚轮缩放，双击复位')
    this.dirty=false;this.shadowDirty=true;this.lastMove=0
  }
  private frame=(now:number)=>{
    this.frameId=0
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    if(!w||!h||!this.kit||this.failed)return
    try{
      if(!this.renderer){void this.init().catch(this.fallback);return}
      if(!this.gear)return
      const r=this.renderer
      if(this.dirty)this.replace()
      const moving=this.controls.update(now)
      const state=this.controls.state
      const scale=Math.min(this.quality===0?1:this.quality===2?1.85:1.45,devicePixelRatio*(this.quality===2?1.72:1.45),2380/w,1440/h)
      if(moving&&this.adaptive){
        if(this.restoreQuality){clearTimeout(this.restoreQuality);this.restoreQuality=0}
        if(this.lastMove)this.ratio=this.budget.observe(now-this.lastMove)
        this.lastMove=now
      }else{
        this.lastMove=0
        if(this.ratio===1)this.budget.reset()
        // Restore fine detail after the menu has finished fading in.
        else if(!this.restoreQuality)this.restoreQuality=window.setTimeout(this.finishMotion,360)
      }
      const rw=Math.round(w*scale),rh=Math.round(h*scale)
      const resized=this.canvas.width!==rw||this.canvas.height!==rh
      if(resized)r.setSize(rw,rh,false)
      const cam=this.cam,aspect=w/h,e=state.edit,clear=this.controls.clear
      const yaw=state.angle,pitch=state.tilt,center=this.center
      const wasPending=this.wake.pending
      this.reflect=this.wake.refresh(now,yaw,pitch,!moving||!this.adaptive||resized||this.shadowDirty)
      const ramp=this.wake.resolution(rw*rh)
      const ratio=Math.min(this.ratio,ramp)
      const vw=Math.max(1,Math.round(rw*ratio)),vh=Math.max(1,Math.round(rh*ratio))
      if(ramp<1||this.wake.pending)this.draw()
      const viewportChanged=resized||this.viewportWidth!==vw||this.viewportHeight!==vh
      if(viewportChanged){
        // Keep the same drawing buffer and rasterize the entire 3D view
        // in its lower-left region. The menu is a separate, native layer.
        r.setViewport(0,0,vw,vh)
        r.setScissor(0,0,vw,vh)
        r.setScissorTest(vw<rw||vh<rh)
        this.viewportWidth=vw;this.viewportHeight=vh
        this.canvas.style.transform=vw===rw&&vh===rh?'':'scale('+rw/vw+','+rh/vh+')'
      }
      // The menu can finish fading without any change to the scene.
      const prev=this.lastPose
      const still=!viewportChanged&&!this.shadowDirty&&prev.w===w&&prev.h===h&&prev.clear===clear&&
        prev.angle===yaw&&prev.tilt===pitch&&prev.zoom===state.zoom&&prev.edit===e
      const full=vw===rw&&vh===rh
      if(!this.sampling.begin(!still||wasPending&&this.reflect,full))return
      if(this.sampling.refining)this.reflect=false
      Object.assign(prev,state,{clear,w,h})
      cam.aspect=aspect;cam.zoom=1;cam.updateProjectionMatrix()
      const radius=orbitRadius(yaw-bayAngle,pitch,e)
      cam.position.setFromSphericalCoords(radius,Math.PI/2-pitch,yaw).add(center)
      cam.lookAt(center);cam.updateMatrixWorld()
      const vp=this.vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
      const tmp=this.tmp
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
      for(const point of this.samples){
        const {x,y}=tmp.copy(point).applyMatrix4(vp)
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
      }
      const narrow=aspect<=1.1
      // Keep the silhouette inside the visible space. The UI fade and
      // manual orbit are independent. Only the automatic tour moves to centre.
      const reserved=1-clear
      const rail=Math.min(.4,Math.max(.306,296/w+.045))
      const shift=(.226+(rail-.226)*e)*reserved
      const width=narrow?.914:.918-shift-.084*clear
      const height=narrow?.76-(.44-.015*e)*reserved:.66-(.085+.048*e)*reserved
      cam.zoom=Math.min(width*2/(x1-x0),height*2/(y1-y0))*state.zoom
      cam.updateProjectionMatrix()
      const p=cam.projectionMatrix.elements
      p[8]=(x0+x1)*.5*cam.zoom-(narrow?0:shift)
      p[9]=(y0+y1)*.5*cam.zoom-(narrow?(.39+.012*e)*reserved:(.076*e-.011)*reserved)
      this.updatePins(cam,reserved)
      this.sampling.offset(p,vw,vh)
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      r.shadowMap.needsUpdate=this.shadowDirty;this.shadowDirty=false
      r.render(this.scene,cam)
      if(full&&this.sampling.finish(r,vw,vh))this.draw()
      if(!this.canvas.classList.contains('ready'))this.canvas.classList.add('ready')
    }catch(err){this.fallback(err)}
  }
  private fallback=(err:unknown)=>{
    console.warn('3D 机库加载失败',err)
    this.failed=true
    this.controls.disable()
    this.cache.suspend()
    this.canvas.removeAttribute('aria-busy')
    this.canvas.classList.remove('ready')
    this.canvas.closest('main')!.classList.add('noPreview')
    document.getElementById('viewHelp')!.textContent='3D 预览不可用，仍可选择配置'
  }
}
