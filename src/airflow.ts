import * as T from 'three'
import {HZ,type Plane,type Match,type Slot} from './core.ts'
import {fleet} from './fleet.ts'
import {sectionAt} from './planform.ts'
import {climateBands,saturate,type Weather} from './weather.ts'

const ramp=(x:number)=>{const f=saturate(x);return f*f*(3-2*f)}
export function vapour(load:number,speed:number,humidity:number,wear=0){
  const pressure=load*(.71+.36*ramp((speed-100)/185))
  const wet=ramp((pressure-.49+.24*humidity)/.61)
  const lift=ramp((pressure-.72+.29*humidity)/.53)
  const air=(.36+.64*humidity)*(1-ramp(wear/.71))
  return {trail:wet*air,sheet:lift*air}
}

// Integrate light through a small volume in each nozzle's local frame.
// This avoids bright tube edges when the camera moves from behind to abeam.
export function exhaust(){
  const geometry=new T.BoxGeometry(1.52,1.52,1).translate(0,0,.5)
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{heat:{value:0},clock:{value:0},boost:{value:0}},
    vertexShader:`
      varying vec3 origin,entry;
      void main(){
        origin=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        entry=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 origin,entry;
      uniform float heat,clock,boost;
      void main(){
        vec3 d=normalize(entry-origin);
        vec3 edge=mix(vec3(-.76,-.76,0.),vec3(.76,.76,1.),step(vec3(0.),d));
        vec3 exitAt=(edge-entry)/mix(d,vec3(.00001),lessThan(abs(d),vec3(.00001)));
        float span=min(exitAt.z,min(exitAt.x,exitAt.y));
        if(span<=.001)discard;
        vec3 light=vec3(0.);
        float dl=span/16.;
        for(int i=0;i<16;i++){
          vec3 p=entry+d*(dl*(float(i)+.5));
          float z=p.z;
          // Broad, staggered ribbons of light inside a tapered volume.
          // Discrete bright dots turn into a necklace in the escort view.
          float u=z*(24.+boost*6.+4.*z)-.19*sin(13.*clock);
          float wave=sin(z*29.-clock*22.+p.y*9.)+sin(z*45.-clock*27.+p.x*13.);
          p.xy+=z*z*.042*vec2(sin(z*16.-clock*7.),cos(z*21.-clock*6.));
          float radius=.47*(1.-.17*z-.38*z*z)*(.97+.064*sin(u)+.043*wave);
          float r=length(p.xy)/max(.04,radius);
          float core=exp(-r*r*3.82);
          float halo=1.-smoothstep(.21,1.46,r);
          float focus=smoothstep(-.88,.97,cos(u+3.16*r+.21*wave));
          float throat=exp(-z*8.1);
          vec3 gas=mix(vec3(.104,.218,.73),vec3(1.,.395,.115),throat);
          vec3 glow=mix(vec3(.465,.608,1.),vec3(1.,.76,.49),throat);
          vec3 intensity=gas*(.214*halo+.584*core)
            +glow*core*(.34+.63*focus+throat*1.47);
          float fade=1.-smoothstep(.048,1.,z+.03*wave);
          light+=intensity*fade*(1.+.135*wave)*dl;
        }
        float chord=length(d*vec3(1.,1.,1.6+boost*6.));
        vec3 energy=light*heat*min(chord,2.8)*1.21;
        gl_FragColor=vec4(energy,1.);
        #ifdef TONE_MAPPING
          // This pass adds light over the already displayed background.
          gl_FragColor.rgb=.76*pow(energy,vec3(.86));
        #endif
      }`
  })
  return new T.Mesh(geometry,material)
}

const samples=96,period=2,daylight=new T.Color(0xe6f3fc)
function interpolateAngle(v:number,f:number,w=v){
  return f?v+f*Math.atan2(Math.sin(w-v),Math.cos(w-v)):v
}
// Reconstruct each section from the flight record, including its original
// load. No persistent particles to leak across a seek, restart or takeover.
export class Wake extends T.Mesh<T.BufferGeometry,T.ShaderMaterial>{
  private p=new T.Vector3()
  private cross=new T.Vector3()
  private previousCross=new T.Vector3()
  private dir=new T.Vector3()
  private euler=new T.Euler()
  constructor(){
    const g=new T.BufferGeometry(),indices:number[]=[]
    for(let i=2;i<samples*2;i+=2)indices.push(i-2,i-1,i,i,i-1,i+1)
    g.setIndex(indices)
    for(const name of ['position','flow'])g.setAttribute(name,
      new T.BufferAttribute(new Float32Array(samples*6),3).setUsage(T.DynamicDrawUsage))
    const m=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{tint:{value:new T.Color()},twist:{value:0}},
      vertexShader:`
        attribute vec3 flow;varying vec3 f;
        void main(){f=flow;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`
        varying vec3 f;uniform vec3 tint;uniform float twist;
        void main(){
          float age=f.y,theta=age*(24.-2.*age)+twist;
          // Tight initial winding relaxes as the wake expands. The
          // strand and its halo have different widths and breakup times.
          float winding=7.5*log(1.+age*19.)+.8*twist;
          float scatter=sin(2.27*winding+.55*sin(theta*3.5));
          float rollup=smoothstep(.0,.052,age);
          float core=f.x+rollup*(.12*sin(theta*1.43)+.062*scatter);
          float coil=core+rollup*(.46+.067*scatter)*sin(winding);
          float breakup=.67+.33*sin(theta*2.17+.25*sin(31.*age));
          float density=.33*exp(-core*core*6.4)+.44*exp(-core*core*47.);
          density+=.46*breakup*exp(-coil*coil*42.);
          density*=.95+rollup*(.11*scatter+.086*sin(4.3*winding));
          density*=1.-smoothstep(.72,1.,abs(f.x));
          gl_FragColor=vec4(tint,min(.86,density*f.z));
          #include <colorspace_fragment>
        }`
    })
    m.forceSinglePass=true
    super(g,m);this.frustumCulled=false;this.renderOrder=-3
  }
  trace(history:Match[],s:Match,id:Slot,side:number,cam:T.Camera,weather:Weather,renderTick=s.tick,since=0){
    const a=s.p[id],design=fleet[a.jet],g=this.geometry
    const profile=climateBands[a.map],wind=profile.wind
    const near=Math.hypot(cam.position.x-a.x,cam.position.y-a.y,cam.position.z-a.z)<=90
    const haze=near?weather.sample(cam.position).inside:0
    const [,front,rear,level]=sectionAt(a.jet,design.tip)
    const z=Math.max(front,Math.min(rear,design.trailZ))
    const {p,cross,dir,previousCross,euler:e}=this
    const sub=Math.min(1,Math.max(0,s.tick-renderTick))
    const look=this.material.uniforms
    look.twist.value=renderTick*.087+side*1.98
    previousCross.set(0,0,0)
    const attr=g.attributes.position,flow=g.attributes.flow
    let previous:Plane|undefined,count=0,active=false
    const tint=this.material.uniforms.tint.value as T.Color
    tint.setHex(profile.top).lerp(weather.uniforms.cloudShade.value,.12).lerp(daylight,.25)
    for(let i=0;i<samples;i++){
      const tick=s.tick-i*period,old=i?history[tick]?.p[id]:a
      if(tick<since||!old||!old.life||old.jet!==a.jet)break
      if(previous&&Math.hypot(previous.x-old.x,previous.y-old.y,previous.z-old.z)>40)break
      previous=old
      const prior=i&&sub&&tick>since?history[tick-1]?.p[id]:undefined
      const delta=prior&&prior.jet===old.jet&&Math.abs(prior.y-old.y)<60?sub:0
      const x=old.x+((prior?.x??old.x)-old.x)*delta
      const y=old.y+((prior?.y??old.y)-old.y)*delta
      const along=old.z+((prior?.z??old.z)-old.z)*delta
      const age=i*period/HZ,swirl=(tick-sub)*.116+age*2.5+side*1.8
      // Shift old samples with the wind before reading the current field.
      const dx=age*wind[0],dz=age*wind[1]
      const load=old.load+((prior?.load??old.load)-old.load)*delta
      let trail=0,opacity=0
      // Below this load even saturated air cannot produce a trail.
      if(load>.23){
        const {humidity,shade,inside}=weather.sample({x:x+dx,y,z:along+dz})
        trail=vapour(load,old.speed,humidity,side<0?old.port:old.starboard).trail
        const fade=1-ramp(age/(.89+1.57*humidity+.62*trail))
        const breakup=1-ramp(age*.57)*(.51+.34*Math.sin((tick-sub)*.213)+.15*Math.cos((tick-sub)*.495))
        const fog=near?Math.exp(-age*(haze+inside)*.73):1
        opacity=trail*fade*breakup*(1-.29*shade)*fog
      }
      const radius=age*(.271+.133*Math.sin((tick-sub)*.063+side))
      e.set(interpolateAngle(old.pitch,delta,prior?.pitch),interpolateAngle(old.yaw,delta,prior?.yaw),
        interpolateAngle(old.bank+old.spin,delta,prior?prior.bank+prior.spin:undefined),'YXZ')
      const curl=.146*ramp(age/.23)*Math.sin(age*17+look.twist.value)*trail
      p.set(side*(design.tip+radius*Math.cos(swirl)-.41*ramp(age/.64)*trail+curl),
        level+.04+radius*Math.sin(swirl)-.68*trail*ramp(age/.96)+curl,z).applyEuler(e)
      p.x+=x+dx;p.y+=y-age*age*.67;p.z+=along+dz
      dir.set(old.vx,old.vy,old.vz)
      if(dir.lengthSq()<1)dir.set(0,0,-1).applyEuler(e)
      cross.subVectors(p,cam.position)
      const distance=cross.length()
      const size=.23+.222*trail+age*(.41+.5*age)
      const width=Math.max(size,Math.min(2,distance*.0017))
      cross.cross(dir)
      if(cross.lengthSq()<1e-9)cross.set(1,0,0).applyQuaternion(cam.quaternion)
      if(previousCross.dot(cross)<0)cross.negate()
      previousCross.copy(cross)
      cross.normalize().multiplyScalar(width)
      if(opacity>.002)active=true
      for(let k=0;k<2;k++){
        const q=k*2-1,n=i*2+k
        attr.setXYZ(n,p.x+q*cross.x,p.y+q*cross.y,p.z+q*cross.z)
        flow.setXYZ(n,q,age,opacity*.73*ramp((distance-3)/15)*size/width/(1+age*.61))
      }
      count++
    }
    this.visible=active&&count>1
    if(this.visible)attr.needsUpdate=flow.needsUpdate=true
    g.setDrawRange(0,Math.max(0,(count-1)*6))
  }
}
