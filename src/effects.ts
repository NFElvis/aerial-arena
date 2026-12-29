import {detonation} from './detonation.ts'
import {contactPoint,placeRound} from './contactArt.ts'
import {EndInk} from './endInk.ts'
import {paintKillFire} from './killFire.ts'
import {damagedSpiral,endContact,paintEndContact,paintEndWake,type EndExposure} from './endGlow.ts'
import * as T from 'three'
import {guns,missiles} from './catalog.ts'
import {MissileExhaust,engineOf,motorLight,plume} from './missileExhaust.ts'
import {slots} from './payload.ts'
import {LaserBeams,beamOf,continuous} from './beam.ts'
import {position,orientation,clamp,HZ,type Match,type Plane} from './core.ts'
import {gameProp,storeSize,storeLength} from './airframe.ts'
import type {Scar} from './impactResponse.ts'
import {sectionAt,wings} from './planform.ts'
import {nozzles} from './nozzles.ts'
import type {Contact,Piece} from './projectiles.ts'
import {clearBarrel,muzzle} from './gunMount.ts'
import {GunFlash,gunTracers,roundStyle,shotAppearance} from './gunFlash.ts'
import {beltIndex,drawGunSmoke} from './gunSmoke.ts'
import {isE7} from './e7/revision.ts'
import {isE8} from './e8/revision.ts'
import {components,type Component} from './damage.ts'
import {fragmentPosition,splitAt} from './wreckage.ts'
import {breaks,pathPose,tornPosition,wingRelease,type FatePair,type FlightPath} from './aftermath.ts'

// Local anchors for the game model. Pale, short wisps along panels and
// dark exhaust have different lifetimes. Budget is shared between sites.
const vents:Record<Component,{at:[number,number,number],start:number,frames:number}>={
  port:{at:[-4.15,.15,2.22],start:.26,frames:45},
  starboard:{at:[4.15,.15,2.22],start:.26,frames:45},
  tail:{at:[0,1.02,5.85],start:.32,frames:38},
  hull:{at:[0,1.13,.58],start:.37,frames:42},
  engine:{at:[0,.16,6.43],start:.12,frames:120}
}

// Engine smoke starts at the exhaust. A damaged wing or fin vents at
// the recorded breach, even on forward-swept and single-fin models.
function emission(p:T.Vector3,site:Component,a:Plane,mark?:Scar){
  if(site==='engine'){
    const {x,y,z}=nozzles[a.jet]
    return p.set(mark&&mark.x<0?-x:x,y,z+.2)
  }
  if(mark)return p.set(mark.x,mark.y,mark.z)
  if(site==='port'||site==='starboard'){
    const x=wings[a.jet].at(-1)![0]*.64
    const [,l,r,y]=sectionAt(a.jet,x)
    return p.set(site==='port'?-x:x,y+.05,(l+r)*.5)
  }
  return p.set(...vents[site].at)
}

const rng=(n:number)=>{const x=Math.sin(n*162.757+1.74)*7441.392;return x-Math.floor(x)}
const V=T.Vector3
const cap=1450
// Two batched particle draws, reconstructed from game time so rewinding also
// rewinds smoke, flashes and embers. No GPU simulation or persistent particles.
class Layer {
  xyz=new Float32Array(cap*3)
  rgba=new Float32Array(cap*4)
  diam=new Float32Array(cap)
  geom=new T.BufferGeometry()
  mat:T.ShaderMaterial
  used=0
  constructor(scene:T.Scene,add:boolean,front=false){
    const g=this.geom
    for(const [k,a,n] of [['position',this.xyz,3],['colour',this.rgba,4],['diameter',this.diam,1]] as const)
      g.setAttribute(k,new T.BufferAttribute(a,n).setUsage(T.DynamicDrawUsage))
    const mat=this.mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending,
      uniforms:{px:{value:1}},defines:add?{BLOOM:1}:{},
      vertexShader:`
        attribute vec4 colour;
        attribute float diameter;
        uniform float px;
        varying vec4 tint;
        varying float phase;
        void main(){
          vec4 q=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*q;
          float depth=projectionMatrix[3][3]>.5?1.:max(1.,-q.z);
          gl_PointSize=clamp(diameter*px/depth,1.5,318.);
          tint=colour; phase=diameter;
        }`,
      fragmentShader:`
        varying vec4 tint; varying float phase;
        float rand(vec2 p){return fract(sin(dot(p,vec2(14.21,47.33)))*746.251);}
        float n(vec2 p){
          vec2 i=floor(p),f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+vec2(1,1)),f.x),f.y);
        }
        void main(){
          vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);if(r>1.)discard;
          #ifdef BLOOM
            float fall=pow(1.-sqrt(r),2.85);
            if(phase>14.){
              vec2 q=d*4.+phase*.31;
              float turbulence=.26+n(q)*.59+n(q*2.25)*.42+n(q*6.)*.31;
              fall*=max(.0,turbulence-.26)*.89;
            }
            gl_FragColor=vec4(tint.rgb+vec3(.34,.32,.25)*pow(fall,5.),tint.a*fall);
          #else
            vec2 p=d*3.+phase*.16;
            float q=n(p)*.45+n(p*2.2)*.24+n(p*4.4)*.13+n(p*11.)*.08;
            float opacity=1.-smoothstep(.03,.98,r+.75*(.46-q));
            gl_FragColor=vec4(tint.rgb*(.67+q*.7-d.y*.15),opacity*tint.a);
          #endif
        }`
    })
    const points=new T.Points(g,mat);points.frustumCulled=false;points.renderOrder=add?6:5
    if(front)points.layers.set(1)
    scene.add(points)
  }
  add(p:T.Vector3,size:number,r:number,g:number,b:number,a:number){
    if(this.used>=cap||a<=.001)return
    const i=this.used++
    this.xyz[i*3]=p.x;this.xyz[i*3+1]=p.y;this.xyz[i*3+2]=p.z
    this.diam[i]=size
    this.rgba[i*4]=r;this.rgba[i*4+1]=g;this.rgba[i*4+2]=b;this.rgba[i*4+3]=a
  }
  flush(px:number){
    this.mat.uniforms.px.value=px
    for(const a of Object.values(this.geom.attributes))a.needsUpdate=true
    this.geom.setDrawRange(0,this.used);this.used=0
  }
}

// A translucent strip connects adjacent samples of one recorded path.
// The centre follows the simulation, and only the edges disperse with age.
class VapourPath extends T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>{
  private across=new V()
  constructor(){
    const g=new T.BufferGeometry()
    const n=2*slots*60*6
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage))
    const idx=[]
    for(let i=0;i<n;i+=6)idx.push(i,i+1,i+3,i+1,i+4,i+3,i+1,i+2,i+4,i+2,i+5,i+4)
    g.setIndex(idx)
    super(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false}))
    this.frustumCulled=false;this.renderOrder=3
  }
  draw(s:Match,history:Match[],camera:T.Camera,closing?:number,fade=1){
    const {position,color}=this.geometry.attributes
    const direction=new V(),p=new V(),axis=new V()
    const angular=2/(900*camera.projectionMatrix.elements[5])
    const ends=new Map<number,PathEnd>()
    let count=0
    for(let k=0;k<=58;k++){
      const frame=k?history[s.tick-k]:s
      if(!frame)break
      // At contact the missile is no longer in projectiles. End its wake
      // at the same nozzle seen on the last interpolated approach, never
      // at another missile or the aircraft centre. A near miss stays in air.
      for(const hit of frame.contacts){
        if(hit.kind!=='chaser')continue
        const previous=history[frame.tick-1]
        if(!previous||previous.tick!==frame.tick-1)continue
        const item=previous.projectiles.find(m=>m.kind==='chaser'&&m.id===hit.id)
        if(!item||engineOf(item)===false)continue
        const victim=frame.p[1-item.owner],length=storeLength(item.card??frame.p[item.owner].missile)
        axis.set(item.dx,item.dy,item.dz)
        const last=placeRound(contactPoint(hit,victim),axis,length,victim).addScaledVector(axis,-1.54*length-.07)
        ends.set(hit.id,{p:last,tick:frame.tick})
      }
      for(const item of frame.projectiles){
        if(item.kind!=='chaser'||frame.tick-item.born<2||engineOf(item)===false)continue
        const id=item.card??frame.p[item.owner].missile,style=plume[id]
        if(k>=style.life)continue
        // Attach the first strip to the actual motor, not the collision
        // sample. Otherwise the smoke can cut across the missile's nose.
        const next=ends.get(item.id)
        axis.set(item.dx,item.dy,item.dz)
        const length=storeLength(id)
        placeRound(p.set(item.x,item.y,item.z),axis,length,frame.p[1-item.owner])
          .addScaledVector(axis,-1.54*length-.07)
        if(next&&next.tick===frame.tick+1&&count*6<position.count){
          direction.subVectors(next.p,p)
          this.across.subVectors(p,camera.position).cross(direction).normalize()
          for(const end of [next.p,p]){
            const age=(k-(end===p?0:1))/style.life
            const sample=frame.tick+(end===p?0:1)
            const spread=.14+age*(1.02+.4*rng(sample+item.id))
            const width=Math.max(spread,Math.min(3.2,end.distanceTo(camera.position)*angular*1.17))*style.width
            const strength=(closing===item.id?fade:1)*(1-age)**1.42*(.46+.10*rng(sample+item.id))*motorLight(id,sample-item.born,engineOf(item))
            const i=count*6+(end===p?3:0)
            for(let j=-1;j<=1;j++){
              const span=width*j
              position.setXYZ(i+j+1,end.x+this.across.x*span,end.y+this.across.y*span,end.z+this.across.z*span)
              color.setXYZW(i+j+1,j?.43:.93,j?.49:.92,j?.55:.89,j?0:strength)
            }
          }
          count++
        }
        if(next){next.p.copy(p);next.tick=frame.tick}
        else ends.set(item.id,{tick:frame.tick,p:p.clone()})
      }
    }
    this.geometry.setDrawRange(0,count*12)
    this.visible=count>0
    if(count)for(const attribute of [position,color] as T.BufferAttribute[]){
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0,count*6*attribute.itemSize)
      attribute.needsUpdate=true
    }
  }
}
type PathEnd={p:T.Vector3,tick:number}

export class Effects {
  vapour=new VapourPath()
  exhaust=new MissileExhaust()
  muzzles=new GunFlash()
  beams=new LaserBeams()
  fog:Layer;light:Layer
  private soot:Layer
  private heat:Layer
  streaks=Array.from({length:2*slots},()=>{
    const m=gameProp().clone()
    m.material=(m.material as T.MeshStandardMaterial).clone()
    return m
  })
  chips=new T.InstancedMesh(new T.BoxGeometry(1,1,1),
    new T.MeshStandardMaterial({color:0x7c8692,metalness:.55,roughness:.47}),56)
  // Tapered slivers leave short strokes in the direction of travel. Using
  // instanced geometry instead of a row of glows avoids dotted firework arcs.
  embers=new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}),176)
  traces=gunTracers()
  private ink?:EndInk
  private scene:T.Scene
  warmPortrait(renderer:T.WebGLRenderer,camera:T.Camera,world:T.WebGLRenderTarget,generation:number){
    const ink=this.ink??=new EndInk(this.scene,camera)
    ink.warm(renderer,this.scene,world,generation)
  }
  // One representative of each shared layout. An instance colour changes
  // the shader even when there are no traces or embers on the opening frame.
  combatMaterials(){
    return [this.streaks[0],this.exhaust,this.muzzles,this.beams,this.vapour,this.traces,this.chips,this.embers]
  }
  constructor(scene:T.Scene){
    this.scene=scene
    this.traces.setColorAt(0,new T.Color())
    this.embers.setColorAt(0,new T.Color())
    this.traces.frustumCulled=false
    this.chips.frustumCulled=false
    this.embers.frustumCulled=false
    this.embers.renderOrder=7
    scene.add(...this.streaks,this.exhaust,this.muzzles,this.beams,this.traces,this.vapour,this.chips,this.embers)
    this.fog=new Layer(scene,false);this.light=new Layer(scene,true)
    this.soot=new Layer(scene,false,true);this.heat=new Layer(scene,true,true)
  }
  // Every puff and loose panel comes from the moving shell at its own
  // release time. A reverse seek therefore has no lingering future trail.
  private descent(path:FlightPath,age:number,seed:number,painted=false){
    const {kind,side,origin:a}=path,fire=kind==='burn',torn=kind==='wing'
    const pass=kind==='pass'
    const wear=Math.max(a.engine-vents.engine.start,a.hull-vents.hull.start)
    if(pass&&wear<=0)return
    const power=pass?wear*.5:fire?1:torn?.76:kind==='spiral'?.57:.26
    const p=new V(),q=new T.Quaternion(),offset=new V(),m=new T.Object3D()
    const plume=(loose:boolean)=>{
      const window=loose?.66:fire?1.6:1.1
      const samples=loose?65:160
      const floor=loose?wingRelease:0
      const spread=loose?.47:pass?.78:1
      // Fix emit times in movie space. Otherwise the whole plume would
      // appear to boil in sync when the pilot changes playback speed.
      for(let j=samples;j>=0;j--){
        const t=Math.floor(age*samples/window-j)*window/samples
        if(t<floor||t>path.limit)continue
        const life=age-t,u=life/window,key=seed+Math.round(t*380)+(loose?409:0)
        if(loose)tornPosition(p,q,path,t)
        else{
          pathPose(path,t,p,q)
          if(pass)offset.set(...vents[a.engine-vents.engine.start>=wear?'engine':'hull'].at)
          else offset.set(torn?2.1*side:fire?.73*side:0,.38,torn?2.1:5.9)
          p.add(offset.applyQuaternion(q))
        }
        p.x+=(rng(key)-.5)*life*7
        p.z+=(rng(key+47)-.5)*life*6
        p.y+=life*(2+5*rng(key+58))
        const envelope=(1-u)**1.2
        const radius=(4.5+u*21)*(1+.35*rng(key+8))*spread
        const grey=pass?.14:fire?.052:torn?.156:kind==='spiral'?.26:.51
        this.fog.add(p,radius,grey,grey*.94,grey*.88,envelope*(.28+.38*rng(key+4))*power)
        if(torn&&life<.07&&age<.52)this.light.add(p,2.7,1,.29,.046,(1-life/.07)*(.54-age))
      }
    }
    if(!painted)plume(false)
    if(pass)return
    // Sample the hot core much more finely than the soot. Three uneven
    // tongues curl around one another and stay attached to the rolling jet.
    if(fire&&!painted){
      const phase=age*39+seed
      for(let strand=0;strand<3;strand++){
        const r=phase+strand*5.5
        const length=(.065-strand*.012)*(1+.21*Math.sin(r*.72)+.1*Math.cos(r*1.6))
        for(let j=0;j<44;j++){
          const u=j/44,t=age-u*length
          if(t<0||t>path.limit)continue
          pathPose(path,t,p,q)
          const phaseAt=r-u*9.2,spread=.15+u*(1.05+.65*strand)
          offset.set(.73*side+Math.sin(phaseAt*.82)*spread,
            .35+Math.cos(phaseAt)*spread,5.72+u*2.8)
          p.add(offset.applyQuaternion(q))
          const heat=(1-u)*(.78+.22*Math.sin(phaseAt*2.6))
          this.light.add(p,3.3+heat*2.5,1,.12+.24*heat,.018,heat*.58)
          if(!strand)this.light.add(p,2.45+u,1,.69,.18,heat*.71)
        }
      }
    }
    if(!painted&&torn&&age>wingRelease)plume(true)
    // A scrape sheds a handful of flecks. A broken surface sheds a fan
    // of sheet metal with a second, finer stream from the exposed edge.
    const count=fire?38:torn?44:kind==='spiral'?36:8
    for(let i=0;i<count&&this.chips.count<this.chips.instanceMatrix.count;i++){
      const key=seed+1301+i*13
      const born=(i<7?.055:fire?1.52:torn?.88:kind==='spiral'?1.04:.54)*rng(key)
      const dt=age-born
      if(dt<0||dt>1.22||born>path.limit)continue
      pathPose(path,born,p,q)
      offset.set(torn?side*2.6:fire?.71*side:side*1.3,.1,torn?1.5:5.7).applyQuaternion(q)
      m.position.copy(p).add(offset)
      const travel=(1-Math.exp(-dt*2.35))/2.35
      m.position.addScaledVector(offset.set(a.vx,a.vy,a.vz),travel)
      m.position.addScaledVector(offset.set((rng(key+2)-.5)*42,(rng(key+3)-.48)*32,8+rng(key+4)*22)
        .applyQuaternion(q),travel)
      m.position.y-=dt*dt*9
      const size=(.08+rng(key+7)**3*(torn?.62:kind==='spiral'?.55:.35))*Math.min(1,(1.22-dt)*3)
      m.scale.set(size*1.5,size*.17,size*.69)
      m.rotation.set(key+dt*11,key*.15+dt*17,key*.4-dt*7)
      m.updateMatrix()
      this.chips.setMatrixAt(this.chips.count++,m.matrix)
      if(!painted&&(fire||torn)&&dt<.24)this.light.add(m.position,1.34,1,.31,.025,(1-dt/.24)*1.2)
    }
    if(age>path.limit&&age<path.limit+.65){
      const dt=age-path.limit
      pathPose(path,path.limit,p,q)
      this.fog.add(p,9+dt*47,.26,.235,.19,.64-dt)
    }
  }
  // Reconstruct a short fan of hot metal in the body's frame. The flash
  // remains at the breach, while free fragments inherit velocity and slow
  // in the slipstream. No state survives a camera cut or a reverse seek.
  private strike(hit:Contact,victim:Plane,current:Plane,age:number,camera:T.Camera,px:number,m:T.Object3D,quiet:boolean){
    const wing=hit.surface==='wing',tail=hit.part==='tail',motor=hit.part==='engine'
    const heavy=hit.kind==='chaser',energy=clamp(Math.sqrt((hit.power??2)/34),.21,1.2)
    const shell=hit.gun==='heavy',rotary=hit.gun==='stream'
    const span=(heavy?.32:shell?.33:rotary?.285:.23)*(motor?1.26:tail?1.14:1),u=age/span
    if(u>=1)return
    const anchor=contactPoint(hit,victim),q=orientation(victim)
    const pixel=clamp(anchor.distanceTo(camera.position)/px,.015,1.85)
    const near=!heavy&&isE7(victim)&&!victim.clouded&&anchor.distanceToSquared(camera.position)<1350**2
    const scale=(heavy?1.7:shell?1.28:rotary?1.17:hit.gun==='pod'?.92:1)*(.6+.63*energy),fade=(1-u)**1.6
    const p=new V(),v=new V(),next=new V()
    const color=new T.Color()
    if(u<.78){
      // The incandescent opening moves with the damaged panel. Only the
      // fast white core dies immediately. The warm rim outlives the sparks.
      contactPoint(hit,current,p)
      const localPixel=p.distanceTo(camera.position)/px
      const diameter=clamp(4.2*scale,localPixel*(heavy?23:shell?21:15),localPixel*(heavy?76:52))
      const exposure=quiet?.58:1,peak=Math.max(0,1-age/(shell||heavy?.092:.066))
      this.light.add(p,diameter*.58,1,.93,.74,peak*2.9*exposure)
      this.light.add(p,diameter*(1+.56*u),1,motor?.36:.52,.096,2.05*fade*exposure)
      if(heavy)this.light.add(anchor,diameter*1.9,1,.31,.07,1.13*fade*exposure)
      // A short, dark-edged puff behind the hot particles preserves
      // contrast on bright clouds. Avoid covering a close-up canopy.
      const shade=wing?.38:motor?.115:.22
      this.fog.add(p,diameter*(.44+1.28*u),shade,shade*.95,shade*.88,.44*fade)
      if(near){
        // Several hundred metres of clear air can lie in front of the
        // background cloud deck. Composite the near soot against that
        // deck, retaining the opaque depth of the skin and the terrain.
        const d=clamp(7.6*scale,localPixel*25,localPixel*58)
        this.soot.add(p,d*(.8+u),.098,.083,.075,.74*fade)
        this.heat.add(p,d*.94,1,.27,.025,1.54*fade*exposure)
        this.heat.add(p,d*.46,1,.89,.62,2.7*peak*exposure)
      }
    }
    const count=Math.round((wing?14:tail?13:motor?15:12)*scale)
    const drag=motor?6:wing?9:11
    for(let j=0;j<count;j++){
      const seed=hit.id+j*31,side=hit.side
      const life=.32+.68*rng(seed+3)
      if(u>life)continue
      const strength=1-u/life
      const spread=2*rng(seed)-1,lift=2*rng(seed+1)-1
      const aft=11+36*rng(seed+2)
      if(wing)v.set(side*(18+18*spread),lift*16,aft)
      else if(tail)v.set(spread*19,14+lift*23,aft*.7)
      else if(motor)v.set(spread*17,lift*16,aft*1.47)
      else v.set(spread*25,lift*26+3,aft*.55)
      v.multiplyScalar(scale*(.82+.92*rng(seed+4))*(near?1.52:1)).applyQuaternion(q)
      const delay=.5+.9*rng(seed+7)
      const fall=Math.exp(-age*drag*delay)
      p.copy(anchor).addScaledVector(v,age)
      next.set(victim.vx,victim.vy,victim.vz)
      p.addScaledVector(next,(1-fall)/(drag*delay))
      p.y-=age*age*13
      next.multiplyScalar(fall-1).add(v);next.y-=age*26
      const length=clamp(next.length()*(near?.023:.012),.25,near?4.1:2.18)*strength
      if(this.embers.count<this.embers.instanceMatrix.count-12){
        const width=clamp(.031*scale,(near?1.02:.62)*pixel,1.8*pixel)*(.42+.58*strength)
        m.position.copy(p);m.lookAt(next.normalize().add(p))
        m.scale.set(width,width,length)
        m.updateMatrix()
        const index=this.embers.count++
        this.embers.setMatrixAt(index,m.matrix)
        color.setRGB(1,(wing?.86:motor?.47:.68)*strength,.52*strength**3)
        this.embers.setColorAt(index,color.multiplyScalar((quiet?1.32:2.12)*strength))
      }
      if(j%2===0)this.light.add(p,clamp(.42*scale,pixel*2.7,pixel*9),1,wing?.78:.4,.14,(quiet?.83:1.38)*strength)
      if(near&&j%2===0)this.heat.add(p,clamp(.78*scale,pixel*4.1,pixel*9),1,.43,.047,1.14*strength)
      if(j%3===0){
        const grey=wing?.61:tail?.43:motor?.115:.23
        this.fog.add(p,clamp((.78+5.6*u)*scale,pixel*2.8,pixel*39),grey,grey,grey+.026,(wing?.25:.43)*fade)
        if(near)this.soot.add(p,clamp((1.9+9*u)*scale,pixel*(7+10*u),pixel*34),.14,.127,.115,.48*fade)
      }
    }
  }
  draw(s:Match,history:Match[],camera:T.PerspectiveCamera|T.OrthographicCamera,height:number,end:number,focus=0,rivalSince=0,paths?:FatePair,portrait?:EndExposure,meter=0,quiet=false,renderTick=s.tick){
    const {fog,light}=this
    const px=.5*height*camera.projectionMatrix.elements[5]
    // The two-aircraft lens can magnify a distant motor several times.
    // Measure its apparent size at a common screen height across quality levels.
    const angular=height/(900*px)
    const top=camera instanceof T.OrthographicCamera
    const clear=isE7(s.p[focus])&&!top&&!end&&!s.p[focus].clouded
    this.traces.layers.set(clear?1:0)
    this.beams.layers.set(clear?1:0)
    this.muzzles.layers.set(clear?1:0)
    this.embers.layers.set(clear?1:0)
    this.vapour.visible=!top&&!end
    const losses=portrait&&!top?endContact(s,portrait):undefined
    const subject=losses?.[0]
    let ink=subject?(this.ink??=new EndInk(this.scene,camera)).start(camera,px,height):undefined
    if(this.vapour.visible)this.vapour.draw(s,history,camera,subject?.hit.id,
      portrait?1-T.MathUtils.smoothstep(portrait.age,.004,.059):1)
    const p=new V(),temp=new V()
    for(const m of this.streaks)m.visible=false
    this.exhaust.count=0;this.muzzles.count=0;this.beams.count=0
    const bump=s.collision
    if(bump&&!top){
      const age=(s.tick-bump.tick)/HZ+end
      if(age>=0&&age<.24){
        const fade=1-age/.24,size=Math.min(1,.26+Math.max(...bump.loss)/55)
        p.set(bump.x,bump.y,bump.z)
        light.add(p,5*size,1,.67,.27,1.64*fade*fade)
        for(let j=0;j<17;j++){
          const seed=bump.tick+17*j
          temp.set(rng(seed)-.5,rng(seed+1)-.48,rng(seed+2)-.5)
            .multiplyScalar((1+age*58)*size).add(p)
          light.add(temp,(.41+rng(seed+3)*.46)*size,1,.35+.44*fade,.08,fade*1.4)
        }
      }
    }
    // Only game coordinates and saved history feed the effects. Do not
    // reconstruct a path by connecting the two avatars when rendering.
    const traces=this.traces,transform=new T.Object3D()
    traces.material.uniforms.height.value=Math.max(1,height)
    traces.count=0;this.chips.count=0;this.embers.count=0;this.embers.visible=false
    const trace=(owner:number,start:T.Vector3,finish:T.Vector3,born:number,kind=s.p[owner].gun,exposure=0)=>{
      const span=start.distanceTo(finish)
      if(span<.01||traces.count>=96||top)return
      const spec=roundStyle(kind,beltIndex(history[born]?.p[owner],kind,born))
      // Preserve BOTH first-stroke anchors in E8, even when the camera
      // changes mid-shot. Only detached rounds have a cropped tail.
      const attached=isE8(s.p[owner])&&s.tick===born+1&&kind!=='pod'&&kind!=='laser'
      const shutter=isE8(s.p[owner])&&spec.luminous?1.9:1
      const length=attached?span:Math.min(span,spec.length*shutter)*(1-.75*exposure)
      const w=spec.width
      start.lerp(finish,1-length/span)
      transform.position.copy(start).lerp(finish,.5)
      transform.lookAt(finish)
      transform.scale.set(w,w,length)
      transform.updateMatrix()
      traces.setMatrixAt(traces.count,transform.matrix)
      traces.geometry.attributes.attached.setX(traces.count,Number(attached))
      traces.geometry.attributes.luminous.setX(traces.count,Number(spec.luminous))
      const color=new T.Color(spec.tint).multiplyScalar(spec.light*(1-.84*exposure))
      traces.setColorAt(traces.count++,color)
      return color
    }
    const unit=new V()
    // Use the same shutter interval in flight, in slow motion and on the
    // frame of contact. The recorded direction never points at a future hit.
    const trail=(piece:Piece,shooter:Plane,gun:Plane['gun'])=>{
      unit.set(piece.dx,piece.dy,piece.dz)
      let travel=piece.pace
      if(isE8(shooter)){
        travel*=2
        // Before two full ticks have passed, don't draw behind the gun.
        if(s.tick-piece.born===2){
          const forward=unit.dot(temp.copy(p).sub(muzzle(shooter,piece.lane,gun)))
          travel=clamp(forward,0,travel)
        }
      }
      temp.copy(p).addScaledVector(unit,-travel)
    }
    for(const item of s.projectiles){
      // A finished snapshot stays on screen as the camera pulls away.
      // Do not replay frozen streaks across the expanding plume.
      if(end)break
      const age=s.tick-item.born
      p.set(item.x,item.y,item.z)
      unit.set(item.dx,item.dy,item.dz)
      if(item.kind==='bolt'){
        const prev=history[s.tick-1]?.projectiles.find(o=>o.id===item.id)
        if(prev){
          temp.set(prev.x,prev.y,prev.z)
          const shooter=s.p[item.owner],gun=item.gun??shooter.gun
          if(age===1){
            if(isE8(shooter)){
              // The recorded head already follows the real bore. Join
              // only its tail to this interpolated pose, without reading
              // the contact of the upcoming whole simulation tick.
              if(!clearBarrel(temp,p,shooter,gun))continue
            }else{
              const frame=history[s.tick],hit=frame?.contacts.find(o=>o.id===item.id)
              const length=hit?contactPoint(hit,frame.p[1-hit.owner]).distanceTo(temp):prev.pace
              if(!clearBarrel(temp,p,shooter,gun,history[s.tick-1].p[item.owner],length))continue
            }
          }
          // On a frontal close-up, shorten only the outgoing additive
          // brush. Its world space head stays exactly where it was filmed.
          const exposure=focus===item.owner?meter:0
          if(age>1&&gun!=='laser')trail(prev,shooter,gun)
          const c=trace(item.owner,temp,p,item.born,gun,exposure)
          if(c&&gun==='laser'){
            const pixel=camera.position.distanceTo(p)/px
            const diameter=clamp(.23,3.2*pixel,7.2*pixel)
            light.add(p,diameter,c.r,c.g,c.b,.68)
          }
        }
        continue
      }
      // Several rounds may share a wing. The two legacy slots per seat
      // are retained for old films, with extra slots for overlapping flights.
      const primary=this.streaks[item.owner*2+item.lane%2]
      const m=primary.visible?this.streaks.find(other=>!other.visible):primary
      if(!m)continue
      const id=item.card??s.p[item.owner].missile,style=plume[id]
      const tint=new T.Color(missiles[id].tint)
      m.visible=true;m.scale.copy(storeSize(id))
      placeRound(p,unit,m.scale.z,s.p[1-item.owner])
      m.position.copy(p)
      m.lookAt(temp.copy(p).sub(unit))
      ;(m.material as T.MeshStandardMaterial).color.setHex(0xf1f2ed).lerp(tint,.13)
      const bright=motorLight(id,age,engineOf(item))*(.96+.07*rng(s.tick+item.id))
      temp.copy(p).addScaledVector(unit,-1.48*m.scale.z)
      if(top){
        const icon=clamp(14/px,4,100)*style.width
        light.add(temp,icon*1.22,1,style.tone,.29,1.09*bright)
        light.add(temp,icon*.39,1,.94,.79,1.88*bright)
        continue
      }
      const distance=temp.distanceTo(camera.position)
      const pixel=distance*angular
      const rear=(temp.dot(unit)-camera.position.dot(unit))/Math.max(.01,distance)
      const resolved=1-T.MathUtils.smoothstep(pixel,.28,.78)
      this.exhaust.emit(m,temp,id,age,item.id,bright*resolved)
      // Keep only a small highlight at the visible nozzle. Do not move a
      // light through the body to face the viewer on an approaching shot.
      const shine=bright*T.MathUtils.smoothstep(rear,-.45,.89)
      const core=Math.max(.28*m.scale.x,Math.min(pixel*2.35,4.2))
      light.add(temp,core,1,.88,.64,shine*(.91-.47*resolved))
      light.add(temp,core*2.3,1,style.tone,.24,shine*.21)
      // A head-on round can be narrower than a sample. Preserve a thin
      // silhouette against the wake without moving either tip or nozzle.
      const width=m.scale.x
      const minimum=Math.min(width*2.65,pixel*1.42/.274)
      m.scale.x=m.scale.y=width+Math.max(0,minimum-width)*T.MathUtils.smoothstep(age,2,12)
      if(age<12&&engineOf(item)!==false){
        const a=age/12
        temp.addScaledVector(unit,-.65-2.4*a)
        fog.add(temp,.42+2.8*a,.71,.71,.68,(1-a)*.18)
      }
    }
    this.exhaust.flush()
    // When a piece ends, keep its final segment and place the flash on the
    // actual contact point, including a wing tip, water or a wall.
    for(let k=0;k<=58;k++){
      const frame=k?history[s.tick-k]:s
      if(!frame)continue
      if(k>0&&!end)for(const item of frame.projectiles){
        if(item.kind!=='chaser'||frame.tick-item.born<4)continue
        const kind=item.card??frame.p[item.owner].missile,style=plume[kind]
        if(k>=style.life)continue
        const r=k/style.life,seed=item.id+frame.tick
        const fire=motorLight(kind,frame.tick-item.born,engineOf(item))
        if(fire<=.001)continue
        const length=storeLength(kind)
        unit.set(item.dx,item.dy,item.dz)
        placeRound(p.set(item.x,item.y,item.z),unit,length,frame.p[1-item.owner]).addScaledVector(unit,-1.54*length-.07)
        p.x+=r*(rng(seed)-.5)*2;p.y+=r*(rng(seed+54)-.4)*2
        const radius=top?clamp(3/px,1.3,12):clamp(p.distanceTo(camera.position)*angular*1.92,.43,4.9)*style.width
        fog.add(p,(.92+1.36*r)*radius+4*r,.8,.82,.83,(top?.59:.23)*(1-r)*fire)
        if(!top&&k%3===1){
          temp.copy(p);temp.y-=radius*.36
          fog.add(temp,(1.15+1.2*r)*radius+4*r,.29,.32,.38,.16*(1-r)*fire)
        }
        if(top&&k<5)light.add(p,1.69*radius,1,style.tone,.24,.36*fire*(1-k/5))
      }
      // Sample the same hit event on each replay frame. No debris is kept
      // after a seek, and a narrow miss never spawns a broken panel.
      if(!top&&k/HZ+end<.96)for(const hit of frame.contacts){
        if(!hit.side||hit.splash||hit.owner===focus&&frame.tick<rivalSince)continue
        const victim=frame.p[1-hit.owner],old=history[frame.tick-1]?.p[1-hit.owner]
        const part=hit.side<0?'port':'starboard'
        const detached=hit.surface==='wing'&&victim[part]>=.6&&!!old&&old[part]<.6
        if(hit.gun==='laser'&&continuous(frame.p[hit.owner])&&!detached)continue
        const age=k/HZ+end,motion=(1-Math.exp(-age*3.6))/3.6
        const count=detached?6:hit.kind==='chaser'?(hit.part==='engine'?3:5):1,pose=orientation(victim)
        for(let j=0;j<count&&this.chips.count<56;j++){
          const seed=hit.id+j*63,large=detached&&!j
          const radius=(large?.88:.084+.22*rng(seed)) * Math.min(1,(.96-age)*4)
          temp.set(hit.side*(5+16*rng(seed+1)),rng(seed+2)*21-6,3+9*rng(seed+3)).applyQuaternion(pose)
          contactPoint(hit,victim,p)
          transform.position.set(p.x+(temp.x+victim.vx)*motion,p.y+(temp.y+victim.vy)*motion-age*age*17,
            p.z+(temp.z+victim.vz)*motion)
          transform.scale.set(radius*1.45,radius*.084,radius*.53)
          transform.rotation.set(age*14+seed,age*7,age*(7+9*rng(seed+4)))
          transform.quaternion.premultiply(pose)
          transform.updateMatrix()
          this.chips.setMatrixAt(this.chips.count++,transform.matrix)
        }
      }
      if(k>28)continue
      for(const hit of frame.contacts){
        const heavy=hit.kind==='chaser',water=hit.surface==='water'
        const u=(k+end*HZ)/(heavy?28:13)
        if(u>=1&&(heavy||!hit.part||hit.splash||top||hit.lx===undefined))continue
        contactPoint(hit,frame.p[1-hit.owner],p)
        const beam=hit.gun==='laser'&&continuous(frame.p[hit.owner])
        if(!k&&!heavy&&!end&&!beam){
          const shooter=frame.p[hit.owner]
          temp.set(hit.fromX,hit.fromY,hit.fromZ)
          const piece=history[frame.tick-1]?.projectiles.find(o=>o.id===hit.id)
          const first=piece?.born===frame.tick-1
          if(piece&&!first&&isE8(shooter))trail(piece,shooter,hit.gun??shooter.gun)
          if(!first||clearBarrel(temp,p,shooter,hit.gun??shooter.gun))
            trace(hit.owner,temp,p,piece?.born??frame.tick,hit.gun,hit.owner===focus?meter:0)
        }
        if(hit.owner===focus&&hit.side&&frame.tick<rivalSince)continue
        if(!top&&heavy&&!hit.splash&&hit.part){
          const fatal=!k&&subject?.hit===hit&&!!portrait
          const age=fatal?portrait.age:(k/HZ+end)*1.64
          if(age<.56){
            ink??=(this.ink??=new EndInk(this.scene,camera)).start(camera,px,height)
            detonation(hit,frame.p[1-hit.owner],age,ink,portrait?.quiet??quiet,fatal)
          }
        }
        // Keep native component response for every contact except the
        // one fatal receipt. In particular do not overpaint simultaneous
        // hits, warning sparkles or a different jet's exhaust.
        if(!k&&!hit.splash&&subject&&portrait&&ink&&subject.hit===hit){
          paintEndContact(subject.p,hit,portrait,ink,end)
          continue
        }
        // Continuous heating has one hot contact at the recorded tip,
        // without a second tracer, metal spray or explosive pulse per tick.
        if(beam)continue
        if(!top&&!hit.splash&&hit.part&&hit.lx!==undefined){
          this.strike(hit,frame.p[1-hit.owner],s.p[1-hit.owner],k/HZ+end,camera,px,transform,quiet)
          continue
        }
        if(hit.splash&&frame.p[hit.owner].pack){
          // Keep a graze visually distinct from both a miss and a full hit.
          // A second, fainter pulse rides the affected silhouette. Use the
          // contact frame's pose, then carry it with the displayed airframe.
          if(u<.42){
            const victim=s.p[1-hit.owner]
            const past=frame.p[1-hit.owner]
            temp.subVectors(p,position(past)).applyQuaternion(orientation(past).invert()).normalize()
              .multiplyScalar(1.7).applyQuaternion(orientation(victim)).add(position(victim))
            const flash=clamp(camera.position.distanceTo(temp)*.008,2.2,8)
            light.add(temp,flash,1,.68,.31,1.26-2.8*u)
            fog.add(temp,1.7+u*5,.55,.49,.45,.27-.59*u)
          }
          if(u<.55)for(let j=0;j<12;j++){
            const seed=hit.id+j*47
            temp.set(rng(seed)-.5,rng(seed+6)-.39,rng(seed+8)-.5).multiplyScalar(.6+u*24).add(p)
            const pixel=clamp(camera.position.distanceTo(p)*.003,.21,6)
            light.add(temp,pixel,1,.73,.41,1.3-2.25*u)
            if(!top&&this.embers.count<164){
              transform.position.copy(temp);transform.lookAt(p)
              transform.scale.set(.039,.028,.22+.39*rng(seed+4))
              transform.updateMatrix()
              this.embers.setMatrixAt(this.embers.count,transform.matrix)
              this.embers.setColorAt(this.embers.count++,new T.Color(1,.56,.22).multiplyScalar(1.9-3.35*u))
            }
          }
          continue
        }
        const size=hit.splash?3.5:hit.card==='comet'?3.24:hit.card==='twin'?2.2:heavy?2.7:1
        if(hit.splash&&u<.7)for(let j=0;j<20;j++){
          const seed=hit.id+13*j
          const phi=j*Math.PI/10+rng(seed)*.24
          temp.set(Math.sin(phi),rng(seed+27)-.5,Math.cos(phi))
            .multiplyScalar((3+u*30)*(.7+.58*rng(seed+12))).add(p)
          fog.add(temp,4+u*8,.77,.68,.56,(.71-u)*.4)
          light.add(temp,2+rng(seed+32)*4,1,.52,.21,(.76-u)*.64)
        }
        const count=hit.card==='comet'?42:heavy?25:10
        const near=top?0:clamp(1-camera.position.distanceTo(p)/92,0,1)
        const flashSize=Math.max(size*(5.6-2.4*near),top?10/px:camera.position.distanceTo(p)*.028)
        if(!water&&u<.48)light.add(p,flashSize*(1+u),1,.69,.36,(1-u*2)*(2.52-1.02*near))
        for(let j=0;j<count;j++){
          const seed=hit.id+j*13
          temp.set(rng(seed)-.5,water?rng(seed+6)+.15:rng(seed+6)-.32,rng(seed+8)-.5)
            .multiplyScalar((.12+u)*size*(7+16*rng(seed+9))).add(p)
          temp.y-=u*u*5
          if(water)fog.add(temp,(2+u*5)*size,.82,.93,.99,.85*(1-u))
          else{
            light.add(temp,(.41+rng(seed)*1.03)*size*(1-near*.67),1,.39+.41*rng(seed+4),.1,(1.15-.24*near)*(1-u))
            if(j%3===0)fog.add(temp,(2+u*9)*size,.24,.25,.25,(1-u)*.64)
          }
        }
      }
    }
    this.chips.instanceMatrix.needsUpdate=true
    traces.instanceMatrix.needsUpdate=true
    if(traces.count){
      traces.geometry.attributes.attached.needsUpdate=true
      traces.geometry.attributes.luminous.needsUpdate=true
    }
    if(traces.instanceColor)traces.instanceColor.needsUpdate=true
    for(const id of [0,1] as const){
      const since=id===focus?0:rivalSince
      if(s.free&&id===1||s.tick<since)continue
      const a=s.p[id],origin=position(a),dist=top?0:camera.position.distanceTo(origin),mult=clamp(dist*.0023,1,4)
      const past=(k:number)=>(history[s.tick-k]??s).p[id]
      const q=orientation(a)
      const path=paths?.[id]
      const loss=losses?.find(entry=>entry.id===id)
      const painted=!!loss
      if(loss&&ink&&portrait){
        const track=loss.p,ex=loss===subject?portrait:{...portrait,stain:track.side}
        const rear=damagedSpiral(track,loss.hit)
        if(track.kind==='breakup'||track.kind==='burn'||rear&&track.sever===undefined)
          paintEndWake(track,end,s.seed*7+id*577,portrait.quiet,ink,rear,portrait.age,
            ex.stain,portrait.seam?.track===track?portrait.seam.sources:undefined)
        paintKillFire(track,loss.hit,ex,end,ink)
      }
      if(a.life>0&&!end){
        if(!top&&dist*angular<.9){
          const ageTick=isE8(a)?renderTick:s.tick
          drawGunSmoke(fog,s,history,id,since,camera.position,px,id===focus?meter:0,ageTick)
          if(clear&&dist<300)drawGunSmoke(this.soot,s,history,id,since,camera.position,px,id===focus?meter:0,ageTick)
        }
        // A short, axial flash leaves the lip readable in close shots.
        // At distance keep a single glint instead of enlarging the jet.
        const beam=beamOf(a)
        if(beam&&!top){
          const tip=muzzle(a,-1,'laser')
          p.set(beam.x,beam.y,beam.z)
          this.beams.emit(tip,p)
          const pixel=tip.distanceTo(camera.position)/px
          light.add(tip,clamp(.36,4*pixel,14*pixel),.34,.88,.9,.8)
          if(beam.hit){
            const unit=p.distanceTo(camera.position)/px
            light.add(p,clamp(.86,6*unit,17*unit),1,.74,.37,quiet?.7:1.4)
          }
        }
        if(a.flash&&a.gun!=='pod'&&!continuous(a)&&!(top&&isE8(a))){
          // A fractional replay frame holds the previous weapon counters.
          // Find its confirmed release, even before a close-range impact.
          const prev=history[s.tick-1]
          const release=isE8(a)&&prev?.p[id].cd===a.cd&&prev.p[id].shots===a.shots?prev:s
          const shot=release.projectiles.find(o=>o.owner===id&&o.kind==='bolt'&&o.gun!=='pod'&&o.born===release.tick)
          const pulse=a.gun==='laser',heavy=a.gun==='heavy',stream=a.gun==='stream'
          const {size,life}=shotAppearance(a.gun,a.flash,shot?.power,a)
          const c=new T.Color(pulse?guns.laser.tint:stream?0xffaa46:heavy?0xff8d35:0xffc270)
          const tip=muzzle(a),pixel=dist*angular
          const lit=life*(quiet?.69:1)*(1-(id===focus?.77*meter:0))
          const span=clamp(size,6*pixel,42*pixel)
          light.add(tip,span,c.r,c.g,c.b,lit)
          if(!top&&pixel<.32){
            this.muzzles.emit(tip,q,a.gun,size,lit,a.shots-(a.podShots??0),isE8(a))
            if(!pulse){
              p.set(0,0,-size*.34).applyQuaternion(q).add(tip)
              light.add(p,span*.66,1,.83,.48,lit*1.24)
            }
          }
        }
        if(a.podFlash||a.flash&&a.gun==='pod'){
          const c=new T.Color(0xff8742)
          for(const side of [-1,-2]){
            const tip=muzzle(a,side,'pod')
            const intensity=(a.podFlash||a.flash)>1?.85:.25
            light.add(tip,clamp(.72,dist*angular*4,dist*angular*24),c.r,c.g,c.b,intensity)
            if(!top&&dist*angular<.32)this.muzzles.emit(tip,q,'pod',.72,intensity,s.tick+side)
          }
        }
      }
      if(!end&&a.drain>24){
        const f=1-(a.drain-24)/48
        for(let j=0;j<40;j++){
          const theta=j*Math.PI/20,r=(3+f*14)*mult
          p.set(Math.cos(theta)*r,Math.sin(theta)*r*.61,f*12).applyQuaternion(q).add(origin)
          light.add(p,2.75*mult,.38,.25,1,(1-f)*.72)
        }
      }
      if(!end&&a.flareAge<2.15){
        const amber=new T.Color()
        for(let j=0;j<14;j++){
          const elapsed=a.flareAge-rng(j)*.26
          if(elapsed<0||elapsed>2.04)continue
          const back=Math.round(elapsed*HZ)
          if(s.tick-back<since)continue
          const old=past(back),anchor=position(old),basis=orientation(old)
          const side=j%2?1:-1,out=side*(38+53*rng(j+15)),rise=27*rng(j+4)-12
          for(let k=0;k<=6;k++){
            const age=elapsed-k*.031
            if(age<0||age>1.85)continue
            p.set(side*4+age*out,age*rise-31*age*age,8+age*68).applyQuaternion(basis).add(anchor)
            const f=(1-age/1.85)*(1-k/8)
            const d=p.distanceTo(camera.position),limit=clamp(d*.0105,.035,1)
            if(top){
              light.add(p,(k?3.4:8.5)*mult*limit,1,.55,.17,f*1.34)
              if(!k)light.add(p,2.7*mult*limit,1,1,.76,1.74*f)
              fog.add(p,(k+1)*1.48*limit,.98,.93,.87,.26*f)
              continue
            }
            // Tiny hot heads with short strokes, distinct from the long
            // continuous missile wake. Bound the glare on a telephoto lens.
            const pixel=d*angular
            fog.add(p,Math.min((k+1)*1.12*limit,(3+1.8*k)*pixel),.93,.9,.84,.17*f)
            if(k)continue
            const size=Math.min(mult*limit,pixel*(2.25-.95*T.MathUtils.smoothstep(pixel,.08,.8)))
            light.add(p,8*size,1,.4,.095,1.02*f)
            light.add(p,2.8*size,1,.92,.69,1.62*f)
            if(this.embers.count<this.embers.instanceMatrix.count&&age>.003){
              unit.set(out,rise-62*age,68).applyQuaternion(basis).normalize()
              const half=Math.min(age*43,1.15,pixel*7),width=Math.min(.23,pixel*.84)
              transform.position.copy(p).addScaledVector(unit,-half)
              transform.lookAt(p);transform.scale.set(width,width,half);transform.updateMatrix()
              this.embers.setMatrixAt(this.embers.count,transform.matrix)
              this.embers.setColorAt(this.embers.count++,amber.setRGB(1,.48,.12).multiplyScalar(f))
            }
          }
        }
      }
      // The smoke thins as it diffuses and persists briefly behind the jet.
      if((!end||path)&&a.realistic&&a.life<100&&!(painted&&end)){
        // Read each site's historical wear. Never backfill a new trail into
        // earlier frames, or stack missing frames on a stationary exhaust.
        let budget=0
        for(const id of components)if(a[id]>vents[id].start)budget+=vents[id].frames
        const stride=budget>145?2:1
        const previous=new V()
        for(const site of components){
          const {start,frames}=vents[site],exhaust=site==='engine'
          if(a[site]<=start)continue
          const seed=site==='port'?17:site==='starboard'?41:73
          for(let j=0;j+end*HZ<frames;j+=stride){
            const b=j?history[s.tick-j]?.p[id]:path?.origin??a
            if(s.tick-j<since||!b||b[site]<=start)break
            const intensity=Math.sqrt((b[site]-start)/(1-start)),f=(j+end*HZ)/frames
            const smoke=exhaust||site==='hull'
            const wind=rng(s.tick-j+seed)
            const mark=(j?history[s.tick-j]:s).strikes?.[id?0:1]?.sites[site]
            emission(p,site,b,mark).applyQuaternion(orientation(b)).add(position(b))
            p.x+=f*(wind-.5)*(exhaust?14:5)
            p.y+=f*(exhaust?10:2)+(rng(s.tick-j+11)-.5)*f*3
            const size=(exhaust?2.35+17*f:site==='hull'?1.8+8*f:1.16+5.3*f)*(.9+.2*wind)
            const pulse=site==='tail'?.6+.4*Math.sin((s.tick-j)*.53):exhaust?.83+.17*Math.cos((s.tick-j)*.4):1
            const opacity=(1-f)*intensity*(exhaust?.47:smoke?.29:.26)*pulse
            // At speed a frame can span several sprite widths. Fill only
            // the near part of that gap, reusing the existing sprite batch.
            const gap=j?previous.distanceTo(p):0
            if(gap>stride*14)break
            const count=top||j>17||dist>550?1:clamp(Math.ceil(gap/(.53*size)),1,8)
            for(let i=count-1;i>=0;i--){
              temp.copy(p).lerp(previous,i/count)
              if(exhaust)fog.add(temp,size,.087,.08,.078,opacity)
              else if(smoke)fog.add(temp,size,.24,.25,.265,opacity)
              else if(site==='tail')fog.add(temp,size,.52,.5,.47,opacity)
              else fog.add(temp,size,.68,.72,.74,opacity)
            }
            previous.copy(p)
            if(!painted&&exhaust&&b.engine>.27&&j+end*HZ<5){
              // A short, uneven blow-through at the damaged nozzle. After
              // the initial cough, only severe damage sustains a flame.
              const age=mark?s.tick-mark.tick+end*HZ:Infinity
              const flash=age>=0?clamp(1-age/37,0,1):0
              const flicker=.52+.31*Math.sin((s.tick-j)*.43)+.17*Math.cos((s.tick-j)*.79)
              const hot=clamp((b.engine-.27)/.35,0,1)*Math.max(flash,clamp((b.engine-.53)/.41,0,1))
              const burn=hot*(1-(j+end*HZ)/5)*(.49+.81*flicker)
              if(burn>0){
                light.add(p,2.8+1.78*burn,1,.27+.15*wind,.034,burn*2)
                if(j===0){
                  temp.set(0,.03,1.05+1.37*flicker).applyQuaternion(orientation(b)).add(p)
                  light.add(temp,2.2+wind,1,.43,.09,burn*1.6)
                }
              }
            }
          }
        }
      }else if(!end&&!a.realistic&&(a.life<71||a.engine>.13||a.wing>.36||a.tail>.31)){
        for(let j=1;j<=125;j++){
          if(s.tick-j<since)break
          const b=past(j),wing=Math.max(b.port,b.starboard),f=j/125,hot=b.life<34
          const intensity=hot?1:clamp(Math.max(b.engine-.1,wing-.31,b.tail-.29,(72-b.life)/80)*2,0,1)
          if(!intensity)continue
          const onWing=wing>Math.max(.31,b.engine,b.tail)
          const side=b.port>b.starboard?-1:1
          p.set(onWing?side*4.1:b.tail>b.engine?0:1.16,b.tail>b.engine&&!onWing?1.2:0,onWing?2:6.15)
            .applyQuaternion(orientation(b)).add(position(b))
          p.y+=f*10;p.x+=f*(rng(s.tick-j)-.5)*16
          fog.add(p,(2.6+16*f)*(hot?1.53:1.14),hot?.096:.29,hot?.091:.31,hot?.087:.35,(1-f)*(hot?.59:.32*intensity))
          if(hot&&j<6)light.add(p,3.65,1,.33,.04,.52)
        }
      }
      if(end&&path&&!breaks(path.kind)){
        this.descent(path,end,s.seed*7+id*577,painted)
        continue
      }
      if(!painted&&a.life<=0&&end>0){
        // Stable, staggered plumes. Rewinding to an instant must reproduce
        // both the silhouette of the smoke and the individual embers.
        const u=end,seed=id*577
        for(let j=0;j<60;j++){
          const h=u-rng(seed+j+135)*.31
          if(h<=0)continue
          const f=1-Math.exp(-h*3.6),band=j%7
          const az=band*2.4+rng(seed+j+215)*.81
          const reach=(3+9*rng(band+88)+rng(j+11)*5)*f
          p.set(Math.cos(az)*reach,(rng(band+49)*15-5+rng(j)*5)*f+9*h*h,Math.sin(az)*reach).add(origin)
          const r=(6+rng(j+15)*13)*(.28+f)
          const hot=Math.max(0,1-h/(.28+rng(j+312)*.55))
          const shade=.047+.073*rng(j+253)+.075*f
          fog.add(p,r*1.22,shade+hot*.49,shade+hot*.082,shade*.96,Math.min(.8,h*4.6)*(1-.38*f))
          if(hot)light.add(p,r*(.53+hot*.29),1,.074+.29*hot,.018,hot*(.33+.55*rng(j+35)))
        }
        const flash=Math.min(1,u*19)*Math.max(0,1-u*3.1)
        if(flash){
          light.add(origin,19+u*125,1,.58,.2,flash*2.1)
          light.add(origin,62+u*130,1,.2,.035,flash*.59)
        }
        // The outer smoke remains behind the tumbling sections. Every
        // wisp is evaluated at its own earlier release time on every seek.
        if(u>splitAt)for(const piece of [0,1,2,3]){
          for(let j=0;j<22;j++){
            const age=j*.031
            if(u-age<splitAt)break
            fragmentPosition(p,a,q,piece,u-age)
            const wind=rng(seed+piece*13+j)
            p.y+=age*(2.8+wind)
            p.x+=age*(wind-.5)*2
            const life=1-j/22,heat=life*Math.max(0,1-u*.68)
            fog.add(p,(piece===0?2.7:1.35)+age*(5+wind*2),.091,.082,.074,life*.39)
            if(j<5)light.add(p,(piece===0?4.2:2.4)*life,1,.2+.22*wind,.04,heat*(1-j/5)*.83)
          }
        }
        const colour=new T.Color()
        for(let j=0;j<88;j++){
          const key=seed+j
          const fade=1-u/(.42+rng(key+352)*.81)
          if(fade<=0)continue
          const speed=18+rng(key+190)*68,drag=Math.exp(-1.45*u)
          unit.set(rng(key)-.5,rng(key+45)-.35,rng(key+324)-.5).normalize()
          p.copy(origin).addScaledVector(unit,speed*(1-drag)/1.45)
          p.y-=13*u*u
          temp.copy(p).addScaledVector(unit,speed*drag)
          temp.y-=26*u
          const width=(.022+.04*rng(key+13))*(.46+fade)
          const length=Math.min(u,.017)*temp.distanceTo(p)*(.29+.54*rng(key+100))
          transform.position.copy(p)
          transform.lookAt(temp)
          transform.scale.set(width,width,length)
          transform.updateMatrix()
          if(this.embers.count>=this.embers.instanceMatrix.count)break
          this.embers.setMatrixAt(this.embers.count,transform.matrix)
          colour.setRGB(1,.13+.46*fade,.039+.15*fade).multiplyScalar(fade*1.75)
          this.embers.setColorAt(this.embers.count++,colour)
          if(j%4===0)light.add(p,.98,1,.23,.045,.42*fade)
        }
      }
    }
    this.chips.instanceMatrix.needsUpdate=true
    if(this.embers.count){
      this.embers.visible=true
      this.embers.instanceMatrix.needsUpdate=true
      this.embers.instanceColor!.needsUpdate=true
    }
    this.muzzles.flush();this.beams.flush(height);fog.flush(px);light.flush(px)
    const foreground=this.soot.used+this.heat.used>0
    this.heat.flush(px);this.soot.flush(px)
    return !!this.ink?.flush()||foreground||clear&&!!(this.beams.count||this.traces.count||this.muzzles.count||this.embers.count)
  }
}
