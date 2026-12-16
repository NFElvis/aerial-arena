import * as T from 'three'
import {guns,missiles} from './catalog.ts'
import {position,orientation,clamp,HZ,type Match} from './core.ts'
import {gameProp,storeSize} from './airframe.ts'
import {outlet} from './projectiles.ts'
import {components,type Component} from './damage.ts'
import {burnPatches} from './finaleBurn.ts'
import {filmPuffs,breakupMedium,residualHeat,separationHeat} from './finaleAtmosphere.ts'
import {climateBands,sun} from './weather.ts'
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

const rng=(n:number)=>{const x=Math.sin(n*162.757+1.74)*7441.392;return x-Math.floor(x)}
const V=T.Vector3
const cap=1300
// Two batched particle draws, reconstructed from game time so rewinding also
// rewinds smoke, flashes and embers. No GPU simulation or persistent particles.
class Layer {
  xyz=new Float32Array(cap*3)
  rgba=new Float32Array(cap*4)
  diam=new Float32Array(cap)
  film=new Float32Array(cap)
  geom=new T.BufferGeometry()
  mat:T.ShaderMaterial
  used=0
  constructor(scene:T.Scene,add:boolean){
    const g=this.geom
    for(const [k,a,n] of [['position',this.xyz,3],['colour',this.rgba,4],['diameter',this.diam,1],['film',this.film,1]] as const)
      g.setAttribute(k,new T.BufferAttribute(a,n).setUsage(T.DynamicDrawUsage))
    const mat=this.mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending,
      uniforms:{px:{value:1},sunView:{value:new T.Vector2(.65,.65)}},defines:add?{BLOOM:1}:{},
      vertexShader:`
        attribute vec4 colour;
        attribute float diameter;
        attribute float film;
        uniform float px;
        varying float smoke;
        varying vec4 tint;
        varying float phase;
        void main(){
          vec4 q=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*q;
          float depth=projectionMatrix[3][3]>.5?1.:max(1.,-q.z);
          gl_PointSize=clamp(diameter*px/depth,1.5,318.);
          tint=colour; phase=diameter;smoke=film;
        }`,
      fragmentShader:`
        varying vec4 tint; varying float phase;
        varying float smoke;
        uniform vec2 sunView;
        float rand(vec2 p){return fract(sin(dot(p,vec2(14.21,47.33)))*746.251);}
        float n(vec2 p){
          vec2 i=floor(p),f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+vec2(1,1)),f.x),f.y);
        }
        void main(){
          vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);if(r>1.)discard;
          #ifdef BLOOM
            if(smoke>0.){
              // Reuse the layer's film field for the screen-space spark axis.
              // A short sharp head tapers into its own trailing afterimage.
              float theta=smoke-4.;
              vec2 axis=vec2(cos(theta),sin(theta));
              float l=dot(d,axis),w=dot(d,vec2(-axis.y,axis.x));
              float taper=mix(8.6,5.2,smoothstep(-.67,.26,l));
              float fall=exp(-w*w*taper*taper)*smoothstep(-.84,-.17,l)
                *(1.-smoothstep(.16,.69,l))*(.43+.57*smoothstep(-.60,.30,l));
              gl_FragColor=vec4(tint.rgb,tint.a*fall);
              return;
            }
            float fall=pow(1.-sqrt(r),2.85);
            if(phase>14.){
              vec2 q=d*4.+phase*.31;
              float turbulence=.26+n(q)*.59+n(q*2.25)*.42+n(q*6.)*.31;
              fall*=max(.0,turbulence-.26)*.89;
            }
            gl_FragColor=vec4(tint.rgb+vec3(.34,.32,.25)*pow(fall,5.),tint.a*fall);
          #else
            vec2 p=d*3.+phase*.16;
            if(smoke>=2.)p+=vec2(31.1,73.9)*(smoke-2.);
            float q=n(p)*.45+n(p*2.2)*.24+n(p*4.4)*.13+n(p*11.)*.08;
            float opacity=1.-smoothstep(.03,.98,r+.75*(.46-q));
            if(smoke>1.5){
              // A normal-blended hot patch. The lacy edge breaks up in a
              // narrowing flow instead of stacking overexposed light bulbs.
              float filament=max(0.,n(p*1.6+vec2(d.y*1.45,d.x*.92))*.61+q*.66-.35);
              float edge=1.-smoothstep(.05,.96,r+(.54-q)*1.13);
              gl_FragColor=vec4(tint.rgb*(.56+q*.58),tint.a*edge*filament);
            }else if(smoke>0.){
              // Light a soft hemispherical volume in the actual direction
              // of the world light, not from a fixed edge of the billboard.
              float lit=clamp(.50+.55*dot(d*vec2(1.,-1.),sunView),.15,1.);
              float fluff=clamp((q-.29)*2.4,.15,1.);
              vec3 c=tint.rgb*(.53+lit*.71+fluff*.29);
              gl_FragColor=vec4(c,opacity*tint.a*fluff);
            }else gl_FragColor=vec4(tint.rgb*(.67+q*.7-d.y*.15),opacity*tint.a);
          #endif
        }`
    })
    const points=new T.Points(g,mat);points.frustumCulled=false;points.renderOrder=add?6:5
    scene.add(points)
  }
  add(p:T.Vector3,size:number,r:number,g:number,b:number,a:number,film=0){
    if(this.used>=cap||a<=.001)return
    const i=this.used++
    this.xyz[i*3]=p.x;this.xyz[i*3+1]=p.y;this.xyz[i*3+2]=p.z
    this.diam[i]=size;this.film[i]=film
    this.rgba[i*4]=r;this.rgba[i*4+1]=g;this.rgba[i*4+2]=b;this.rgba[i*4+3]=a
  }
  flush(px:number,camera:T.Camera){
    const e=camera.matrixWorldInverse.elements
    ;(this.mat.uniforms.sunView.value as T.Vector2).set(
      e[0]*sun.x+e[4]*sun.y+e[8]*sun.z,e[1]*sun.x+e[5]*sun.y+e[9]*sun.z)
    this.mat.uniforms.px.value=px
    if(this.used)for(const a of Object.values(this.geom.attributes))if(a instanceof T.BufferAttribute){
      a.clearUpdateRanges()
      a.addUpdateRange(0,this.used*a.itemSize)
      a.needsUpdate=true
    }
    this.geom.setDrawRange(0,this.used);this.used=0
  }
}

// A translucent strip connects adjacent samples of one recorded path.
// The centre follows the simulation, and only the edges disperse with age.
class VapourPath extends T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>{
  private across=new V()
  constructor(){
    const g=new T.BufferGeometry()
    const n=4*60*6
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage))
    const idx=[]
    for(let i=0;i<n;i+=6)idx.push(i,i+1,i+3,i+1,i+4,i+3,i+1,i+2,i+4,i+2,i+5,i+4)
    g.setIndex(idx)
    super(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false}))
    this.frustumCulled=false;this.renderOrder=3
  }
  draw(s:Match,history:Match[],camera:T.Camera){
    const {position,color}=this.geometry.attributes
    const direction=new V(),p=new V()
    const ends=new Map<number,PathEnd>()
    let count=0
    for(let k=0;k<=58;k++){
      const frame=k?history[s.tick-k]:s
      if(!frame)break
      for(const item of frame.projectiles){
        if(item.kind!=='chaser'||frame.tick-item.born<2)continue
        const next=ends.get(item.id)
        if(next&&next.tick===frame.tick+1){
          p.set(item.x,item.y,item.z)
          direction.subVectors(next.p,p)
          this.across.subVectors(p,camera.position).cross(direction).normalize()
          for(const end of [next.p,p]){
            const age=(k-(end===p?0:1))/58
            const width=clamp(end.distanceTo(camera.position)*.0012,.5,4.2)+age*3.6
            const strength=(1-age)**1.45*(.43+.09*rng(frame.tick+item.id))*Math.min(1,(frame.tick-item.born-1)/6)
            const i=count*6+(end===p?3:0)
            for(let j=-1;j<=1;j++){
              const span=width*j
              position.setXYZ(i+j+1,end.x+this.across.x*span,end.y+this.across.y*span,end.z+this.across.z*span)
              color.setXYZW(i+j+1,.93,.935,.97,j?0:strength)
            }
          }
          count++
        }
        if(next){next.p.set(item.x,item.y,item.z);next.tick=frame.tick}
        else ends.set(item.id,{tick:frame.tick,p:new V(item.x,item.y,item.z)})
      }
    }
    this.geometry.setDrawRange(0,count*12)
    this.visible=count>0
    if(count){position.needsUpdate=true;color.needsUpdate=true}
  }
}
type PathEnd={p:T.Vector3,tick:number}

export class Effects {
  vapour=new VapourPath()
  fog:Layer;light:Layer
  streaks=Array.from({length:4},()=>{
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
  traces=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,6).rotateX(Math.PI/2),
    new T.MeshBasicMaterial({transparent:true,opacity:.95,depthWrite:false,blending:T.AdditiveBlending}),96)
  private motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):undefined
  constructor(scene:T.Scene){
    this.traces.frustumCulled=false
    this.chips.frustumCulled=false
    this.embers.frustumCulled=false
    this.embers.renderOrder=7
    scene.add(...this.streaks,this.traces,this.vapour,this.chips,this.embers)
    this.fog=new Layer(scene,false);this.light=new Layer(scene,true)
  }
  // Every puff and loose panel comes from the moving shell at its own
  // release time. A reverse seek therefore has no lingering future trail.
  private descent(path:FlightPath,age:number,seed:number,cinematic:boolean){
    const {kind,side,origin:a}=path,fire=kind==='burn',torn=kind==='wing'
    const pass=kind==='pass'
    const broken=cinematic&&fire
    const quiet=this.motion?.matches===true
    const [windX,windZ]=climateBands[a.map].wind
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
        const alternate=Math.round(t*samples/window)%5===0
        if(loose)tornPosition(p,q,path,t)
        else{
          pathPose(path,t,p,q)
          if(pass)offset.set(...vents[a.engine-vents.engine.start>=wear?'engine':'hull'].at)
          else if(broken){
            const wake=(Math.sin(t*9+seed*.17)+.46*Math.cos(t*17+seed))*.5
            const fork=alternate?-1:1
            offset.set(side*(1.64+fork*.44*life+wake*life),.72+life*fork*.8,
              5.52+(fork>0?life*2.32:-life*1.5))
          }else offset.set(torn?2.1*side:fire?.73*side:0,.38,torn?2.1:5.9)
          p.add(offset.applyQuaternion(q))
        }
        p.x+=((rng(key)-.5)*life*7+windX)*life*.8
        p.z+=((rng(key+47)-.5)*life*6+windZ)*life*.8
        p.y+=life*(2+5*rng(key+58))
        const envelope=(1-u)**1.2
        const radius=(4.5+u*21)*(1+.35*rng(key+8))*spread
        const grey=pass?.14:fire?.052:torn?.156:kind==='spiral'?.26:.51
        const undertow=broken?(alternate?.54:.63+.37*Math.sin(t*12+seed*.71)**2):1
        this.fog.add(p,radius,grey,grey*.94,grey*.88,envelope*(.28+.38*rng(key+4))*power*undertow,1)
        if(torn&&life<.07&&age<.52)this.light.add(p,2.7,1,.29,.046,(1-life/.07)*(.54-age))
      }
    }
    plume(false)
    if(pass)return
    // Sample the hot core much more finely than the soot. Three uneven
    // tongues curl around one another and stay attached to the rolling jet.
    if(broken){
      burnPatches(a.jet,side,age,path.limit,seed,quiet,(t,x,y,z,width,heat,alpha,grain)=>{
        pathPose(path,t,p,q)
        p.add(offset.set(x,y,z).applyQuaternion(q))
        const ember=.53+.79*heat
        this.fog.add(p,width,ember,.085+.50*heat,.020+.057*heat,alpha*(quiet?1.12:1.40),2+grain*.75)
        if(!quiet&&heat>.34&&alpha>.025)this.light.add(p,width*.67,1,.32,.076,(heat-.34)*Math.min(.58,alpha*2.2))
      })
    }else if(fire){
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
          this.light.add(p,3.3+heat*2.5,1,.12+.24*heat,.018,heat*.35)
          if(!strand)this.light.add(p,2.45+u,1,.69,.18,heat*.47)
        }
      }
    }
    if(torn&&age>wingRelease)plume(true)
    // A scrape sheds a handful of flecks. A broken surface sheds a fan
    // of sheet metal with a second, finer stream from the exposed edge.
    const count=fire?38:torn?44:kind==='spiral'?21:8
    for(let i=0;i<count&&this.chips.count<this.chips.instanceMatrix.count;i++){
      const key=seed+1301+i*13
      const born=(i<7?.055:fire?1.52:torn?.88:.54)*rng(key)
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
      const size=(.08+rng(key+7)**3*(torn?.62:.35))*Math.min(1,(1.22-dt)*3)
      m.scale.set(size*1.5,size*.17,size*.69)
      m.rotation.set(key+dt*11,key*.15+dt*17,key*.4-dt*7)
      m.updateMatrix()
      this.chips.setMatrixAt(this.chips.count++,m.matrix)
      if((fire||torn)&&dt<.24)this.light.add(m.position,1.34,1,.31,.025,(1-dt/.24)*1.2)
    }
    if(age>path.limit&&age<path.limit+.65){
      const dt=age-path.limit
      pathPose(path,path.limit,p,q)
      this.fog.add(p,9+dt*47,.26,.235,.19,.64-dt)
    }
  }
  draw(s:Match,history:Match[],camera:T.PerspectiveCamera|T.OrthographicCamera,height:number,end:number,focus=0,rivalSince=0,paths?:FatePair,cinematic=false){
    const {fog,light}=this
    const px=.5*height*camera.projectionMatrix.elements[5]
    const top=camera instanceof T.OrthographicCamera
    this.vapour.visible=!top&&!end
    if(this.vapour.visible)this.vapour.draw(s,history,camera)
    const p=new V(),temp=new V()
    const reduced=this.motion?.matches===true
    const axisFrom=new V(),axisTo=new V()
    for(const m of this.streaks)m.visible=false
    const bump=s.collision
    if(bump&&!top){
      const age=(s.tick-bump.tick)/HZ+end
      if(age>=0&&age<.24){
        const fade=1-age/.24,size=Math.min(1,.26+Math.max(...bump.loss)/55)
        p.set(bump.x,bump.y,bump.z)
        light.add(p,5*size*(cinematic?.68:1),1,.67,.27,(cinematic?.72:1.64)*fade*fade)
        for(let j=0;j<17;j++){
          const seed=bump.tick+17*j
          temp.set(rng(seed)-.5,rng(seed+1)-.48,rng(seed+2)-.5)
            .multiplyScalar((1+age*58)*size).add(p)
          light.add(temp,(.41+rng(seed+3)*.46)*size*(cinematic?.62:1),1,.35+.44*fade,.08,fade*(cinematic?.74:1.4))
        }
      }
    }
    // Only game coordinates and saved history feed the effects. Do not
    // reconstruct a path by connecting the two avatars when rendering.
    const traces=this.traces,transform=new T.Object3D()
    traces.count=0;this.chips.count=0;this.embers.count=0;this.embers.visible=false
    const trace=(owner:number,start:T.Vector3,finish:T.Vector3)=>{
      const length=start.distanceTo(finish)
      if(length<.01||traces.count>=96||top)return
      const spec=guns[s.p[owner].gun]
      const w=clamp(.034+camera.position.distanceTo(finish)*.00072,.04,.94)*(spec.damage>5?1.4:1)
      transform.position.copy(start).lerp(finish,.5)
      transform.lookAt(finish)
      transform.scale.set(w,w,length)
      transform.updateMatrix()
      traces.setMatrixAt(traces.count,transform.matrix)
      traces.setColorAt(traces.count++,new T.Color(owner===1?0xff7447:spec.tint).multiplyScalar(1.8))
    }
    const unit=new V()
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
          trace(item.owner,temp.lerp(p,.27),p)
          const c=new T.Color(guns[s.p[item.owner].gun].tint)
          if(!top)light.add(p,clamp(camera.position.distanceTo(p)*.011,.58,12),c.r,c.g,c.b,.94)
        }
        continue
      }
      const m=this.streaks[item.owner*2+item.lane%2]
      const tint=new T.Color(missiles[s.p[item.owner].missile].tint)
      m.visible=true;m.position.copy(p);m.scale.copy(storeSize(s.p[item.owner].missile))
      m.lookAt(temp.copy(p).sub(unit))
      ;(m.material as T.MeshStandardMaterial).color.setHex(0xffffff).lerp(tint,.18)
      const bright=clamp((age-2)/6,0,1)
      temp.copy(p).addScaledVector(unit,-1.47*m.scale.z)
      const size=top?clamp(14/px,4,100):clamp(temp.distanceTo(camera.position)*.022,3.7,68)
      light.add(temp,size*1.2,tint.r,tint.g,tint.b,1.36*bright)
      light.add(temp,size*.39,1,.92,.7,1.95*bright)
    }
    // When a piece ends, keep its final segment and place the flash on the
    // actual contact point, including a wing tip, water or a wall.
    for(let k=0;k<=58;k++){
      const frame=k?history[s.tick-k]:s
      if(!frame)continue
      if(k>0&&!end)for(const item of frame.projectiles){
        if(item.kind!=='chaser'||frame.tick-item.born<4)continue
        const r=k/58,seed=item.id+frame.tick
        p.set(item.x+r*(rng(seed)-.5)*3,item.y+r*(rng(seed+54)-.4)*3,item.z)
        const radius=top?clamp(3/px,1.3,12):clamp(p.distanceTo(camera.position)*.007,1.5,13)
        fog.add(p,(.86+1.38*r)*radius+9*r,.8,.82,.83,(top?.59:.29)*(1-r)*Math.min(1,(frame.tick-item.born-3)/8))
        if(k<6)light.add(p,1.92*radius,1,.63,.24,.42*(1-k/6))
      }
      // Sample the same hit event on each replay frame. No debris is kept
      // after a seek, and a narrow miss never spawns a broken panel.
      if(!top&&k/HZ+end<.96)for(const hit of frame.contacts){
        if(!hit.side||hit.splash)continue
        const victim=frame.p[1-hit.owner],old=history[frame.tick-1]?.p[1-hit.owner]
        const part=hit.side<0?'port':'starboard'
        const detached=hit.surface==='wing'&&victim[part]>=.6&&(old?.[part]??0)<.6
        const age=k/HZ+end,motion=(1-Math.exp(-age*3.6))/3.6
        const count=hit.kind==='chaser'?7:detached?4:1,pose=orientation(victim)
        for(let j=0;j<count&&this.chips.count<56;j++){
          const seed=hit.id+j*63,large=detached&&!j
          const radius=(large?1.28:.13+.25*rng(seed)) * Math.min(1,(.96-age)*4)
          temp.set(hit.side*(5+16*rng(seed+1)),rng(seed+2)*21-6,3+9*rng(seed+3)).applyQuaternion(pose)
          transform.position.set(hit.x+(temp.x+victim.vx)*motion,hit.y+(temp.y+victim.vy)*motion-age*age*17,
            hit.z+(temp.z+victim.vz)*motion)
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
        if(u>=1)continue
        p.set(hit.x,hit.y,hit.z)
        if(!k&&!heavy&&!end)trace(hit.owner,temp.set(hit.fromX,hit.fromY,hit.fromZ),p)
        const size=hit.splash?3.5:heavy?2.7:1
        const filmBurst=cinematic&&!top&&!water&&heavy&&!hit.splash
        const airframe=filmBurst?frame.p[1-hit.owner]:undefined
        if(hit.splash&&u<.7)for(let j=0;j<(cinematic?9:20);j++){
          const seed=hit.id+13*j
          const phi=j*Math.PI/10+rng(seed)*.24
          temp.set(Math.sin(phi),rng(seed+27)-.5,Math.cos(phi))
            .multiplyScalar((3+u*30)*(.7+.58*rng(seed+12))).add(p)
          fog.add(temp,4+u*8,.77,.68,.56,(.71-u)*.4)
          light.add(temp,2+rng(seed+32)*(cinematic?1.8:4),1,.52,.21,(.76-u)*(cinematic?.31:.64))
        }
        const count=heavy?25:10
        const near=top?0:clamp(1-camera.position.distanceTo(p)/92,0,1)
        const flashSize=Math.max(size*(5.6-2.4*near),top?10/px:camera.position.distanceTo(p)*.028)
        if(!water&&u<.48){
          const subdued=cinematic&&!top
          const exposure=subdued?(this.motion?.matches?.33:1.06):2.52-1.02*near
          light.add(p,flashSize*(1+u)*(subdued?.53:1),1,.69,.36,
            (1-u*2)*exposure)
        }
        for(let j=0;j<count;j++){
          const seed=hit.id+j*13
          temp.set(rng(seed)-.5,water?rng(seed+6)+.15:rng(seed+6)-.32,rng(seed+8)-.5)
            .multiplyScalar((.12+u)*size*(7+16*rng(seed+9))).add(p)
          temp.y-=u*u*5
          if(water)fog.add(temp,(2+u*5)*size,.82,.93,.99,.85*(1-u))
          else{
            const bead=(.41+rng(seed)*1.03)*size*(1-near*.67)*(cinematic?.62:1)
            const hue=.39+.41*rng(seed+4)
            if(!filmBurst)light.add(temp,bead,1,hue,.1,(cinematic?.70:1.15-.24*near)*(1-u))
            else if(!reduced&&j%5!==0){
              // Both endpoints are from the visual spark sample, not the
              // shot path. Perspective also foreshortens end-on streaks.
              axisFrom.copy(temp).project(camera)
              axisTo.copy(temp).lerp(p,-.105)
              axisTo.y-=.25*u*u
              axisTo.project(camera)
              const x=(axisTo.x-axisFrom.x)*camera.aspect,y=axisFrom.y-axisTo.y
              const length=Math.hypot(x,y)*height*.5
              if(length>.72&&Number.isFinite(length)){
                const view=camera.matrixWorldInverse.elements
                const depth=-(view[2]*temp.x+view[6]*temp.y+view[10]*temp.z+view[14])
                // Bound the stroke in screen pixels: a close hot fleck
                // should not turn into an oversized optical smear.
                const diameter=clamp(length*1.18+1.8,3.1,clamp(height*.022,5,12))
                light.add(temp,diameter*Math.max(1,depth)/px,
                  1,hue*.85,.077,(.34+.22*rng(seed+32))*(1-u),4+Math.atan2(y,x))
              }else light.add(temp,bead*.61,1,hue,.10,.51*(1-u))
            }else if(!reduced||j%5===0)light.add(temp,bead*.70,1,hue,.09,.52*(1-u))
            if(j%3===0){
              if(!airframe)fog.add(temp,(2+u*9)*size,.24,.25,.25,(1-u)*.64)
              else if(j%9===0){
                // Small dark source pockets stay close to the existing
                // mark; larger veils shear away instead of blanketing it.
                temp.lerp(p,.24)
                fog.add(temp,(1.24+u*3.9)*size,.105,.113,.127,(1-u)*(.49+.15*rng(seed+31)),1)
              }else{
                const slip=(.013+.027*rng(seed+31))*u
                temp.x-=airframe.vx*slip;temp.y+=.7+u*(1.1+3*rng(seed+71));temp.z-=airframe.vz*slip
                fog.add(temp,(2.85+u*(7.2+2*rng(seed+39)))*size,.25,.267,.289,(1-u)*(.27+.16*rng(seed+51)),1)
              }
            }
          }
        }
      }
    }
    this.chips.instanceMatrix.needsUpdate=true
    traces.instanceMatrix.needsUpdate=true
    if(traces.instanceColor)traces.instanceColor.needsUpdate=true
    for(const id of [0,1] as const){
      const since=id===focus?0:rivalSince
      if(s.free&&id===1||s.tick<since)continue
      const a=s.p[id],origin=position(a),dist=top?0:camera.position.distanceTo(origin),mult=clamp(dist*.0023,1,4)
      const past=(k:number)=>(history[s.tick-k]??s).p[id]
      const q=orientation(a)
      const path=paths?.[id]
      if(a.flash&&a.life>0&&!end){
        const c=new T.Color(guns[a.gun].tint)
        for(const lane of a.gun==='pod'?[-1,-2]:[-1]){
          p.copy(outlet(a,lane))
          light.add(p,a.gun==='heavy'?8.1:a.gun==='pod'?4.2:5.3,c.r,c.g,c.b,.98)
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
        for(let j=0;j<14;j++)for(let k=0;k<=6;k++){
          const age=a.flareAge-k*.031-rng(j)*.26
          if(age<0||age>1.85)continue
          const back=Math.max(0,Math.round((a.flareAge-rng(j)*.26)*HZ))
          if(s.tick-back<since)continue
          const old=past(back)
          const side=j%2?1:-1
          p.set(side*(4+age*(38+53*rng(j+15))),age*(27*rng(j+4)-12)-31*age*age,8+age*68)
            .applyQuaternion(orientation(old)).add(position(old))
          const f=(1-age/1.85)*(1-k/8)
          const limit=Math.min(1,Math.max(.035,p.distanceTo(camera.position)*.0105))
          light.add(p,(k?3.4:8.5)*mult*limit,1,.55,.17,f*1.34)
          if(!k)light.add(p,2.7*mult*limit,1,1,.76,1.74*f)
          fog.add(p,(k+1)*1.48*limit,.98,.93,.87,.26*f)
        }
      }
      // The smoke thins as it diffuses and persists briefly behind the jet.
      if((!end||path)&&a.realistic&&a.life<100){
        // Read each site's historical wear. Never backfill a new trail into
        // earlier frames, or stack missing frames on a stationary exhaust.
        let budget=0
        for(const id of components)if(a[id]>vents[id].start)budget+=vents[id].frames
        const stride=budget>145?2:1
        const previous=new V()
        for(const site of components){
          const {at,start,frames}=vents[site],exhaust=site==='engine'
          if(a[site]<=start)continue
          const seed=site==='port'?17:site==='starboard'?41:73
          for(let j=0;j+end*HZ<frames;j+=stride){
            const b=j?history[s.tick-j]?.p[id]:path?.origin??a
            if(s.tick-j<since||!b||b[site]<=start)break
            const intensity=(b[site]-start)/(1-start),f=(j+end*HZ)/frames
            const smoke=exhaust||site==='hull'
            const wind=rng(s.tick-j+seed)
            p.set(...at).applyQuaternion(orientation(b)).add(position(b))
            p.x+=f*(wind-.5)*(exhaust?14:5)
            p.y+=f*(exhaust?10:2)+(rng(s.tick-j+11)-.5)*f*3
            const size=(exhaust?2.55+18*f:1.27+6*f)*(.9+.2*wind)
            const opacity=(1-f)*intensity*(smoke?.32:.19)
            // At speed a frame can span several sprite widths. Fill only
            // the near part of that gap, reusing the existing sprite batch.
            const gap=j?previous.distanceTo(p):0
            if(gap>stride*14)break
            const count=top||j>17||dist>550?1:clamp(Math.ceil(gap/(.53*size)),1,8)
            for(let i=count-1;i>=0;i--){
              temp.copy(p).lerp(previous,i/count)
              if(smoke)fog.add(temp,size,.135,.144,.16,opacity)
              else fog.add(temp,size,.56,.62,.67,opacity)
            }
            previous.copy(p)
            if(exhaust&&intensity>.82&&j+end*HZ<3)light.add(p,1.94,1,.33,.04,(1-(j+end*HZ)/3)*(.28+.23*wind))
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
        this.descent(path,end,s.seed*7+id*577,cinematic)
        continue
      }
      if(a.life<=0&&end>0){
        const u=end,seed=s.seed*11+id*577
        const medium=breakupMedium(a),wet=medium==='spray'
        const [windX,windZ]=climateBands[a.map].wind
        const soft=this.motion?.matches===true
        filmPuffs(a,u,seed,p,(item,d,r,g,b,alpha)=>fog.add(item,d,r,g,b,alpha,1),cinematic&&!soft)
        const heat=this.motion?.matches||wet?0:residualHeat(u)
        if(heat)light.add(origin,6+u*29,1,.42,.13,heat*.88)
        // The outer smoke remains behind the tumbling sections. Every
        // wisp is evaluated at its own earlier release time on every seek.
        if(u>splitAt)for(const piece of [0,1,2,3]){
          for(let j=0;j<22;j++){
            const age=j*.031
            if(u-age<splitAt)break
            fragmentPosition(p,a,q,piece,u-age)
            const wind=rng(seed+piece*13+j)
            p.y+=age*(2.8+wind)
            p.x+=age*((wind-.5)*2+windX*.74);p.z+=age*windZ*.74
            const life=1-j/22,heat=life*Math.max(0,1-u*.68)
            if(!wet)fog.add(p,(piece===0?2.7:1.35)+age*(5+wind*2),.11,.105,.101,life*.32,1)
            if(j<4&&!wet&&!this.motion?.matches)light.add(p,(piece===0?3.4:2.0)*life,1,.24+.20*wind,.065,heat*(1-j/4)*.55)
          }
        }
        const colour=new T.Color()
        const sparks=wet?0:soft?12:cinematic?54:88
        const lipHeat=!cinematic||soft||medium!=='air'?0:separationHeat(u-splitAt)
        for(let j=0;j<sparks;j++){
          const key=seed+j
          const fade=1-u/(.42+rng(key+352)*.81)
          if(fade<=0)continue
          const speed=12+rng(key+190)*54,drag=Math.exp(-1.45*u)
          unit.set(rng(key)-.5,rng(key+45)-.35,rng(key+324)-.5).normalize()
          p.copy(origin).addScaledVector(unit,speed*(1-drag)/1.45)
          p.y-=13*u*u
          temp.copy(p).addScaledVector(unit,speed*drag)
          temp.y-=26*u
          // A few short metal slivers share the direction of the tumbling
          // shell instead of radiating as round lights from the centre.
          const hotLip=j<8&&cinematic&&!soft&&medium==='air'
          if(hotLip){
            if(lipHeat<=0)continue
            const piece=j%4
            fragmentPosition(p,a,q,piece,u)
            fragmentPosition(temp,a,q,piece,Math.max(splitAt,u-.018))
            p.addScaledVector(unit,1.76+(j<4?.65:0))
            temp.addScaledVector(unit,1.34)
            temp.sub(p).multiplyScalar(-48).add(p)
          }
          const width=(.022+.04*rng(key+13))*(.46+fade)*(hotLip?1.42:1)
          const length=Math.min(u,hotLip?.023:.012)*temp.distanceTo(p)*(.29+.54*rng(key+100))
          transform.position.copy(p)
          transform.lookAt(temp)
          transform.scale.set(width,width,length)
          transform.updateMatrix()
          this.embers.setMatrixAt(this.embers.count,transform.matrix)
          colour.setRGB(1,.13+.46*fade+(hotLip?.32*lipHeat:0),.039+.15*fade)
            .multiplyScalar(hotLip?lipHeat*2.9:fade*1.2)
          this.embers.setColorAt(this.embers.count++,colour)
          if(j%5===0&&!soft&&!hotLip)light.add(p,.81,1,.31,.08,.21*fade)
        }
      }
    }
    this.chips.instanceMatrix.needsUpdate=true
    if(this.embers.count){
      this.embers.visible=true
      this.embers.instanceMatrix.needsUpdate=true
      this.embers.instanceColor!.needsUpdate=true
    }
    fog.flush(px,camera);light.flush(px,camera)
  }
}
