import * as T from 'three'
import type {Raid} from './types.ts'
import type {FXBrush} from './specialFx.ts'

const V=T.Vector3,tau=Math.PI*2,smooth=T.MathUtils.smoothstep
const hash=(n:number)=>{const x=22178.3*Math.sin(1.7+n*312.71);return x-Math.floor(x)}
const afterlife=151 // A 5520 m shot takes 39 ticks. Both fit the 200-tick seek window.
type Trace={
  from:T.Vector3,to:T.Vector3,dir:T.Vector3,side:T.Vector3,up:T.Vector3,
  first:number,last:number,speed:number,remaining:number,
  near:{p:T.Vector3,tick:number,plane:number,miss:number}[]
}

// Successive open conical wavefronts along the travelled path. Each skirt
// starts only when the round passes it, then breaks up into trailing vapour.
// All 56 sections share a material, one indexed mesh and one draw call.
const sides=32,sections=56,rows=7
function grid(){
  const g=new T.BufferGeometry(),index:number[]=[],position:number[]=[],phase:number[]=[]
  for(let k=0;k<sections;k++)for(let i=0;i<=rows;i++)for(let j=0;j<sides;j++){
    const a=j*tau/sides
    position.push(k*106+i*89/rows,Math.cos(a),Math.sin(a))
    phase.push(i/rows)
    if(i){
      const row=(k*(rows+1)+i-1)*sides
      const m=row+j,n=row+(j+1)%sides
      index.push(m,m+sides,n,n,m+sides,n+sides)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('phase',new T.Float32BufferAttribute(phase,1))
  g.setIndex(index)
  return g
}

class Sleeve extends T.Mesh<T.BufferGeometry,T.ShaderMaterial>{
  constructor(geo:T.BufferGeometry,frame?:T.WebGLRenderTarget){
    super(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,
      forceSinglePass:true,uniforms:{
        screen:{value:frame?.texture??null},zMap:{value:frame?.depthTexture??null},
        base:{value:new V()},axis:{value:new V()},wing:{value:new V()},top:{value:new V()},
        timing:{value:new T.Vector4()},bend:{value:0}
      },
      vertexShader:`
        attribute float phase;
        uniform vec3 base,axis,wing,top;
        uniform vec4 timing;
        varying vec3 radial,eye;
        varying vec4 coords;
        void main(){
          float u=min(position.x,timing.x);
          float age=clamp(timing.y-u*timing.z,0.,3.);
          float theta=u*.022+age*3.7;
          float roll=(position.y*sin(theta)+position.z*cos(theta));
          float wave=(1.-exp(-age*35.))*(8.7+2.35*age);
          float taper=pow(max(0.,1.-phase),.91);
          float vort=.21+wave*taper*(.97+(.091+.044*age)*roll);
          radial=wing*position.y+top*position.z;
          vec3 p=base+axis*u+radial*vort+top*(age*.47*sin(.044*u));
          eye=cameraPosition-p;
          coords=vec4(u,age,roll,phase);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        varying vec3 radial,eye;
        varying vec4 coords;
        uniform vec4 timing;
        uniform float bend;
        uniform sampler2D screen,zMap;
        void main(){
          float u=coords.x,age=coords.y,roll=coords.z,phase=coords.w;
          float range=length(eye);
          float k=smoothstep(6.,38.,range)*(1.-smoothstep(2700.,6200.,range));
          k*=(1.-smoothstep(.23,2.51,age))*smoothstep(0.,22.,min(u,timing.x-u));
          if(k<.007)discard;
          vec3 n=normalize(radial);
          float grazing=1.-abs(dot(n,normalize(eye)));
          float rim=pow(max(0.,grazing),3.);
          float crest=exp(-abs(phase-.125)*21.)+.39*exp(-abs(phase-.28)*44.);
          k*=smoothstep(.005,.106,phase)*(1.-smoothstep(.57,.99,phase));
          float heat=exp(-age*3.9);
          float fine=.5+.5*sin(.129*u+roll*12.+age*4.);
          float disturbance=(.51+.28*roll+.21*fine);
          vec3 warm=vec3(1.,.45,.091);
          vec3 chill=mix(vec3(.26,.42,.64),vec3(.85,.93,1.),disturbance*.44+crest*.51);
          vec3 medium=mix(chill,warm,heat*.65);
          float stroke=(.085+.27*rim+1.15*crest)*(.44+.56*disturbance);
          float density=stroke*(.59+.25*heat+.23*crest);
          vec3 col=medium;
          if(bend>.0){
            // The near, sorted layer samples the completed world target,
            // not the framebuffer being written. Guard the jet silhouette
            // at depth discontinuities so cockpit/wing edges stay rigid.
            vec2 texel=1./vec2(textureSize(screen,0));
            vec2 uv=gl_FragCoord.xy*texel;
            vec2 flow=(viewMatrix*vec4(n,0.)).xy;
            float amp=(1.8+7.*heat)*(crest+rim+.12)*(.59+disturbance);
            vec2 shift=flow*texel*amp*bend;
            vec2 uv2=clamp(uv+shift,texel,1.-texel);
            float z=texture2D(zMap,uv2).x;
            float weight=step(gl_FragCoord.z-.000005,z);
            float warp=(.13+.32*rim+.47*crest)*weight*bend;
            col=mix(col,texture2D(screen,uv2).rgb,warp*.77);
            density+=warp*.21;
          }
          gl_FragColor=vec4(col,min(.72,density)*k*timing.w);
          #include <colorspace_fragment>
        }`
    }))
    this.layers.set(1);this.renderOrder=2;this.frustumCulled=false;this.visible=false
  }
  place(path:Trace,tick:number,bend:number,weight:number){
    const u=this.material.uniforms
    u.base.value.copy(path.from);u.axis.value.copy(path.dir)
    u.top.value.copy(path.up);u.wing.value.copy(path.side)
    u.timing.value.set(path.from.distanceTo(path.to),(tick-path.first)/60,1/(60*path.speed),weight)
    u.bend.value=bend
    this.visible=true
  }
}

export class LanceWake extends T.Group{
  private traces=new Map<number,Trace>()
  private geometry?:T.BufferGeometry
  private sleeves:Sleeve[]=[]
  private frame?:T.WebGLRenderTarget
  private p=new V()
  private q=new V()
  private d=new V()
  constructor(frame?:T.WebGLRenderTarget){super();this.frame=frame}
  reset(){this.traces.clear();this.visible=false}
  private advance(s:Raid,line:Trace,end:T.Vector3){
    const d=this.d.subVectors(end,line.to)
    const len=d.lengthSq()
    if(len<.01)return
    for(let j=1;j<s.p.length;j++){
      const a=s.p[j]
      if(!a.life||line.near.some(h=>h.plane===j))continue
      const u=this.p.subVectors(a,line.to).dot(d)/len
      if(u<0||u>1)continue
      const spot=this.p.copy(line.to).addScaledVector(d,u)
      const miss=spot.distanceTo(a)
      if(miss<104)line.near.push({p:spot.clone(),tick:s.tick,plane:j,miss})
    }
    line.to.copy(end);line.last=s.tick
  }
  record(s:Raid){
    for(const q of s.projectiles)if(q.special==='lance'){
      let l=this.traces.get(q.id)
      if(!l){
        const dir=new V(q.dx,q.dy,q.dz).normalize()
        const side=dir.clone().cross(new V(0,1,0))
        if(side.lengthSq()<.00001)side.set(1,0,0)
        side.normalize()
        const from=new V(q.x,q.y,q.z)
        l={from,to:from.clone(),dir,side,up:dir.clone().cross(side),
          first:s.tick,last:s.tick,speed:q.pace,remaining:q.remaining,near:[]}
        this.traces.set(q.id,l)
      }else this.advance(s,l,this.q.copy(q))
      l.remaining=q.remaining
    }
    for(const h of s.contacts)if(h.special==='lance'){
      const l=this.traces.get(h.id)
      if(!l)continue
      this.advance(s,l,this.q.copy(h));l.remaining=0
    }
    for(const [id,l] of this.traces){
      if(s.tick-l.last>=afterlife)this.traces.delete(id)
      else if(l.last===s.tick-1&&l.remaining>0&&l.remaining<=l.speed){
        // A range expiry has no hit record. Integrate only the final,
        // shortened step, never the portion beyond a terrain impact.
        this.advance(s,l,this.q.copy(l.to).addScaledVector(l.dir,l.remaining));l.remaining=0
      }
    }
  }
  draw(s:Raid,fx:FXBrush,tick:number){
    const {light,haze,ribbon,halo,cam,size}=fx
    this.visible=true
    let used=0
    const bend=this.frame?.depthTexture&&!s.p.some(a=>a.clouded)?1:0
    const opacity=this.traces.size>1?.81:1
    for(const l of this.traces.values()){
      const length=l.from.distanceTo(l.to),clock=tick-l.first
      if(length<.1||tick-l.last>=afterlife)continue
      if(!this.sleeves[used]){
        const sleeve=new Sleeve(this.geometry??=grid(),this.frame)
        this.sleeves.push(sleeve);this.add(sleeve)
      }
      this.sleeves[used++].place(l,tick,bend,opacity)
      const head=this.p,tail=this.q
      // Thin high-temperature streak, opaque in its centre even over
      // bright clouds. After it cools, the wake unravels in the sea wind.
      for(let u=0;u<length;u+=44){
        const t=clock-u/l.speed
        if(t>afterlife||t<0)continue
        const age=t/60,k=(1-smooth(t,13,afterlife))*opacity
        const heat=Math.exp(-age*2.16)
        const at=(p:T.Vector3,q:number)=>p.copy(l.from).addScaledVector(l.dir,q)
          .addScaledVector(l.side,age*.77*Math.sin(q*.041+age*3))
          .addScaledVector(l.up,age*.66*Math.cos(q*.041+age*3))
        at(head,Math.min(length,u+44));at(tail,u)
        const near=smooth(cam.position.distanceTo(head),5,26)
        const opacityCore=k*near
        const w=Math.max(.19+age*.19,size(head)*(1.35+heat*.48))
        ribbon.stroke(head,tail,w*1.78,w*1.78,[.145,.193,.235],.43*opacityCore,.43*opacityCore,cam)
        ribbon.stroke(head,tail,w,w,heat>.15?[1,.94,.76]:[.79,.88,.97],opacityCore*.93,opacityCore*.93,cam)
        halo.stroke(head,tail,w*6,w*6,[1,.37,.073],heat*near*.89,heat*near*.89,cam)
        if(t<43&&u%132===0)light.addPoint(head,w*11,1,.38,.12,heat*.69*near)
        if(u%88===0)haze.addPoint(head,3.9+age*4.6,.75,.81,.86,.24*opacityCore)
      }
      // A nearby pass convects the air around the actual centre of the
      // crossing. No camera shake or tint, and the effect stays in replays.
      for(const h of l.near){
        const t=(tick-h.tick)/60
        if(t<0||t>1.1||cam.position.distanceToSquared(h.p)>950**2)continue
        const k=(1-smooth(h.miss,21,104))*(1-smooth(t,.07,1.1))*opacity
        const center=this.d.copy(h.p).addScaledVector(l.dir,5*t)
        const r=3.4+42*(1-Math.exp(-t*3.32))
        const hot=Math.max(0,1-1.8*t)
        for(let i=0;i<56;i++){
          const a=i*tau/56,f=hash(i)
          const rad=r*(1+.067*Math.sin(a*5+t*7))
          head.copy(center).addScaledVector(l.side,Math.cos(a)*rad).addScaledVector(l.up,Math.sin(a)*rad)
            .addScaledVector(l.dir,(f-.5)*r*.37)
          haze.addPoint(head,2.1+rad*.205,.78,.84,.92,k*(.088+.145*f))
          if(i%6||hot<=0)continue
          tail.copy(head).addScaledVector(l.dir,-12-21*f)
          halo.stroke(head,tail,.15,.034,[1,.59,.28],.6*k*hot,0,cam)
          light.addPoint(head,.73+f,1,.69,.35,hot*k*.7)
        }
      }
    }
    for(let i=used;i<this.sleeves.length;i++)this.sleeves[i].visible=false
    return used>0
  }
}
