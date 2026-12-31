import {since} from './rules.ts'
import * as T from 'three'
import type {Raid} from './types.ts'
import type {FXBrush} from './specialFx.ts'

const V=T.Vector3,tau=Math.PI*2,smooth=T.MathUtils.smoothstep
const hash=(n:number)=>{const x=22178.3*Math.sin(1.7+n*312.71);return x-Math.floor(x)}
const afterlife=151 // A 5520 m shot takes 39 ticks. Both fit the 200-tick seek window.
type Trace={
  from:T.Vector3,to:T.Vector3,dir:T.Vector3,side:T.Vector3,up:T.Vector3,
  first:number,last:number,speed:number,remaining:number,
  near:{p:T.Vector3,tick:number,plane:number,miss:number,side:T.Vector3}[]
}

// The final three sections are reserved for local pressure fronts. Each can
// belong to one flight member that the round actually passed. The cones live
// on the recorded path, so switching cameras does not move their origins.
const sides=36,sections=56,rows=9,passes=3
function grid(){
  const g=new T.BufferGeometry(),index:number[]=[],position:number[]=[],phase:number[]=[],local:number[]=[]
  for(let k=0;k<sections+passes;k++)for(let i=0;i<=rows;i++)for(let j=0;j<sides;j++){
    const a=j*tau/sides
    const begin=k*106+19*(hash(k)-.5)
    position.push(begin+(74+17*hash(k+59))*i/rows,Math.cos(a),Math.sin(a))
    phase.push(i/rows)
    local.push(k-sections)
    if(i){
      const row=(k*(rows+1)+i-1)*sides
      const m=row+j,n=row+(j+1)%sides
      index.push(m,m+sides,n,n,m+sides,n+sides)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('phase',new T.Float32BufferAttribute(phase,1))
  g.setAttribute('passIndex',new T.Float32BufferAttribute(local,1))
  g.setIndex(index)
  return g
}

class Sleeve extends T.Mesh<T.BufferGeometry,T.ShaderMaterial>{
  constructor(geo:T.BufferGeometry,frame?:T.WebGLRenderTarget){
    super(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,
      forceSinglePass:true,uniforms:{
        screen:{value:frame?.texture??null},zMap:{value:frame?.depthTexture??null},
        base:{value:new V()},axis:{value:new V()},wing:{value:new V()},top:{value:new V()},
        timing:{value:new T.Vector4()},bend:{value:0},shear:{value:0},
        approach:{value:Array.from({length:passes},()=>new T.Vector4())},
        outward:{value:Array.from({length:passes},()=>new V())}
      },
      vertexShader:`
        attribute float phase,passIndex;
        uniform vec3 base,axis,wing,top;
        uniform vec3 outward[3];
        uniform float shear;
        uniform vec4 timing,approach[3];
        varying vec3 radial,eye;
        varying vec4 coords;
        varying vec2 front;
        varying float arc;
        void main(){
          front=vec2(0.);
          arc=0.;
          radial=wing*position.y+top*position.z;
          float u=clamp(position.x,0.,timing.x);
          if(passIndex>=0.){
            vec4 f=approach[int(passIndex)];
            if(f.z<=.001){
              radial=eye=vec3(0.);
              coords=vec4(0.);
              gl_Position=vec4(0.,0.,2.,1.);
              return;
            }
            front=vec2(f.y,f.z);
            vec3 away=outward[int(passIndex)];
            if(dot(away,away)>.01)arc=1.001+dot(radial,away);
            // An oblique rim born upstream of the pass. The narrow end
            // follows the projectile briefly, never beyond its last contact.
            u=clamp(f.x-(1.-phase)*f.w+f.y*17.,0.,timing.x);
          }
          float age=clamp(timing.y-u*timing.z,0.,3.);
          float theta=u*.022+age*3.7;
          float roll=(position.y*sin(theta)+position.z*cos(theta));
          float wave=(1.-exp(-age*35.))*(6.6+2.35*age)*(1.+.19*sin(u*.027));
          float taper=pow(max(0.,1.-phase),.91);
          float vort=.21+wave*taper*(.97+(.091+.044*age)*roll);
          if(shear>.5&&passIndex<0.){
            // Beyond the first pressure front the air unravels into a
            // turbulent column. Avoid stacking dozens of sharp regular
            // cones behind the projectile when crossing the flight path.
            float wobble=.16*sin(.039*u+age*3.1)+.11*roll;
            vort=.23+wave*(.53+.31*taper+wobble);
          }
          if(front.y>0.){
            float rise=1.-exp(-front.x*6.9);
            float lip=2.7+38.*rise;
            float fold=sin(roll*8.+u*.014-front.x*2.);
            vort=.6+lip*taper*(1.+.066*roll+.022*fold*rise);
          }
          // The near shock front travels outwards in the plane normal to
          // the shot. Break the circular edge on the side facing the jet.
          if(arc>0.)vort*=.872+.128*arc;
          vec3 p=base+axis*u+radial*vort+top*(age*.47*sin(.044*u));
          eye=cameraPosition-p;
          coords=vec4(u,age,roll,phase);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        varying vec3 radial,eye;
        varying vec4 coords;
        varying vec2 front;
        varying float arc;
        uniform vec4 timing;
        uniform vec3 axis;
        uniform float bend,shear;
        uniform sampler2D screen,zMap;
        void main(){
          float u=coords.x,age=coords.y,roll=coords.z,phase=coords.w;
          float range=length(eye);
          bool closePass=front.y>0.;
          float k=smoothstep(12.,46.,range)*(1.-smoothstep(2700.,6200.,range));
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
          if(closePass){
            float lip=.126+.028*sin(roll*6.+front.x*3.);
            float seam=phase-lip;
            crest=exp(-abs(seam)*36.)+.22*exp(-abs(seam-.083)*51.);
            disturbance*=.81+.19*sin(roll*14.-front.x*5.);
            // Thin the back of the near cone when the camera grazes its
            // side. Only the compression lip should read as a hard edge.
            k*=front.y*(1.-.88*smoothstep(.19,.48,phase));
          }else{
            // The ordinary wake should not stack into a string of opaque
            // concentric discs when looking straight into the barrel.
            k*=.28+.56*smoothstep(.065,.48,length(cross(normalize(eye),axis)));
            if(shear>.5){
              float eddy=.46+.27*sin(u*.034+age*6.+roll*4.)+.27*cos(u*.053+roll*6.);
              k*=.86*(1.-smoothstep(.19,1.32,age))*(.47+.68*eddy);
              crest*=.4;
            }
          }
          if(k<.004)discard;
          vec3 warm=vec3(1.,.45,.091);
          vec3 chill=mix(vec3(.26,.42,.64),vec3(.85,.93,1.),disturbance*.44+crest*.51);
          vec3 medium=mix(chill,warm,heat*(closePass?.19:.44));
          float stroke=(.085+.27*rim+1.15*crest)*(.44+.56*disturbance);
          float density=stroke*(.59+.25*heat+.23*crest);
          if(closePass){
            // A sharp, sunlit compression followed by a soft shadow and
            // a thinning skirt. Keep the centre transparent over the jet.
            float trough=exp(-abs(phase-.18)*38.);
            medium=mix(vec3(.48,.56,.61),vec3(1.,.96,.84),crest+.25*fine);
            medium=mix(medium,vec3(.044,.065,.081),trough);
            density=(.053+.78*crest+.33*trough+.064*rim)*(.39+.61*disturbance);
            if(arc>0.){
              // An asymmetric daylight crescent and one short dark trough
              // give the direction of the pass away, even against white sky.
              float shoulder=smoothstep(.18,1.76,arc);
              k*=.19+.94*shoulder;
              float bow=exp(-abs(phase-.079-.014*roll)*62.);
              medium=mix(medium,vec3(.91,.98,1.),bow*.72);
              medium=mix(medium,vec3(.04,.059,.086),trough*.41);
              density+=shoulder*(.23*bow+.29*trough+.12*crest);
            }
          }
          vec3 col=medium;
          if(bend>.0){
            // The near, sorted layer samples the completed world target,
            // not the framebuffer being written. Guard the jet silhouette
            // at depth discontinuities so cockpit/wing edges stay rigid.
            vec2 texel=1./vec2(textureSize(screen,0));
            vec2 uv=gl_FragCoord.xy*texel;
            vec2 flow=(viewMatrix*vec4(n,0.)).xy;
            float amp=closePass?(1.-2.*smoothstep(.128,.185,phase))*(2.+12.*heat)*(crest+.38):
              (1.8+7.*heat)*(crest+rim+.12)*(.59+disturbance);
            vec2 shift=flow*texel*amp*bend;
            vec2 uv2=clamp(uv+shift,texel,1.-texel);
            float z=texture2D(zMap,uv2).x;
            float weight=step(gl_FragCoord.z-.000005,z);
            float warp=(closePass?.52+.26*crest:.13+.32*rim+.47*crest)*weight*bend;
            col=mix(col,texture2D(screen,uv2).rgb,warp*.77);
            density+=warp*.21;
          }
          gl_FragColor=vec4(col,min(.72,density)*k*timing.w);
          #include <colorspace_fragment>
        }`
    }))
    this.layers.set(1);this.renderOrder=2;this.frustumCulled=false;this.visible=false
  }
  place(path:Trace,tick:number,bend:number,weight:number,asymmetric:boolean){
    const u=this.material.uniforms
    u.base.value.copy(path.from);u.axis.value.copy(path.dir)
    u.top.value.copy(path.up);u.wing.value.copy(path.side)
    u.timing.value.set(path.from.distanceTo(path.to),(tick-path.first)/60,1/(60*path.speed),weight)
    u.bend.value=bend
    u.shear.value=asymmetric?1:0
    for(let j=0;j<passes;j++){
      const out=u.approach.value[j] as T.Vector4,h=path.near[j]
      if(!h){out.set(0,0,0,0);continue}
      const v=u.outward.value[j] as T.Vector3
      if(asymmetric)v.copy(h.side)
      else v.set(0,0,0)
      const dt=(tick-h.tick)/60
      const k=(1-smooth(h.miss,27,104))*(1-smooth(dt,.12,.79))
      out.set(h.p.distanceTo(path.from),dt,k,107+.48*h.miss)
    }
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
      if(miss<104)line.near.push({p:spot.clone(),tick:s.tick,plane:j,miss,
        side:miss>1?spot.clone().sub(a).normalize():new V()})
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
      const r7=since(s.config.rules,7)
      this.sleeves[used++].place(l,tick,bend,opacity,r7)
      const head=this.p,tail=this.q
      if(l.remaining>0&&tick-l.last<1){
        // Only one luminous projectile. From an on-axis viewpoint a ribbon
        // degenerates to a point, so give the leading edge its own exposure.
        const m=size(l.to),k=smooth(cam.position.distanceTo(l.to),14,47)
        light.addPoint(l.to,Math.max(2.4,16*m),1,.91,.62,1.47*k)
        light.addPoint(l.to,Math.max(5.2,33*m),1,.38,.12,.56*k)
      }
      // Thin high-temperature streak, opaque in its centre even over
      // bright clouds. After it cools, the wake unravels in the sea wind.
      for(let u=0;u<length;u+=44){
        const t=clock-u/l.speed
        if(t>afterlife||t<0)continue
        const age=t/60,k=(1-smooth(t,13,afterlife))*opacity
        const heat=Math.exp(-age*2.16)
        const at=(p:T.Vector3,q:number)=>{
          const dt=Math.max(0,(clock-q/l.speed)/60)
          return p.copy(l.from).addScaledVector(l.dir,q)
            .addScaledVector(l.side,dt*.89*Math.sin(q*.041+dt*3))
            .addScaledVector(l.up,dt*.81*Math.cos(q*.041+dt*3))
        }
        at(head,Math.min(length,u+44));at(tail,u)
        const a=smooth(cam.position.distanceTo(head),5,24)*k
        const b=smooth(cam.position.distanceTo(tail),5,24)*k
        const core=.12+age*.16,width=1.15+heat*.9
        const w=Math.max(core,size(head)*width),v=Math.max(core,size(tail)*width)
        ribbon.stroke(head,tail,w*1.87,v*1.87,[.09,.13,.17],.47*a,.47*b,cam)
        ribbon.stroke(head,tail,w,v,[.81+.19*heat,.89+.1*heat,.94-.22*heat],a*.97,b*.97,cam)
        const warmth=r7?heat*(1-.58*smooth(age,.07,.41)):heat
        halo.stroke(head,tail,w*5.5,v*5.5,[1,.37,.073],warmth*a*.94,warmth*b*.94,cam)
        if(u%88===0)haze.addPoint(head,3.9+age*4.6,.75,.81,.86,.19*a)
      }
      // A nearby pass convects the air around the actual centre of the
      // crossing. No camera shake or tint, and the effect stays in replays.
      for(const h of l.near){
        const t=(tick-h.tick)/60
        if(t<0||t>1.1||cam.position.distanceToSquared(h.p)>950**2)continue
        const k=(1-smooth(h.miss,21,104))*(1-smooth(t,.07,1.1))*opacity
        const center=this.d.copy(h.p).addScaledVector(l.dir,-64+11*t)
        const r=2.7+25*(1-Math.exp(-t*5.5))
        for(let i=0;i<42;i++){
          const a=i*tau/42,f=hash(i)
          const rad=r*(1+.12*Math.sin(a*5+t*7))
          head.copy(center).addScaledVector(l.side,Math.cos(a)*rad).addScaledVector(l.up,Math.sin(a)*rad)
            .addScaledVector(l.dir,(f-.5)*r*.71)
          const fade=k*smooth(cam.position.distanceTo(head),14,53)
          const bias=r7?.67+.55*(h.side.dot(l.side)*Math.cos(a)+h.side.dot(l.up)*Math.sin(a)):1
          haze.addPoint(head,2.1+rad*(.18+.15*f),.89,.91,.92,fade*(.068+.119*f)*bias)
          if(r7&&bias>.72&&i%2===0){
            // A few short shear filaments pulled downstream on the far
            // shoulder of the wave. They never start at the camera.
            const tailLen=(6+16*f)*(1-smooth(t,.07,.51))
            if(tailLen<.15)continue
            tail.copy(head).addScaledVector(l.dir,tailLen)
              .addScaledVector(l.side,-3.7*Math.cos(a)).addScaledVector(l.up,-3.7*Math.sin(a))
            const w=.145+.33*f+size(head)*.82
            ribbon.stroke(head,tail,w,.06,[.87,.92,.95],bias*fade*.36,0,cam)
          }
        }
      }
    }
    for(let i=used;i<this.sleeves.length;i++)this.sleeves[i].visible=false
    return used>0
  }
}
