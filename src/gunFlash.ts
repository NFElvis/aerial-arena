import * as T from 'three'
import {guns,type Gun} from './catalog.ts'
import {guns as liveGuns,isE6} from './e6/weapons.ts'

// Physical rounds share incandescent metal colours on both sides. A belt
// index, not the frame number, identifies the tracer through its whole life.
// Length is the visible exposure in metres, independent of projectile speed.
const belts={
  stream:{every:3,tint:0xff8b34,length:18.8,width:.049,light:1.48},
  heavy:{every:1,tint:0xffae58,length:18.95,width:.065,light:1.72},
  classic:{every:2,tint:0xffce7b,length:12.3,width:.038,light:1.17},
  pod:{every:3,tint:0xff703a,length:8.6,width:.032,light:1.02},
  burst:{every:2,tint:0xffc273,length:6.9,width:.027,light:1.2}
}
export function roundStyle(gun:Gun,ordinal:number){
  if(gun==='laser')return {tint:guns.laser.tint,length:Infinity,width:.018,light:1.38}
  const belt=belts[gun],tracer=(ordinal-1)%belt.every===0
  return tracer?belt:{tint:0xffac69,length:6.4,width:.02,light:.42}
}

export function shotAppearance(gun:Gun,flash:number,power?:number,frame?:object){
  const heavy=frame&&isE6(frame)?liveGuns.heavy:guns.heavy
  const size=gun==='heavy'?(power===heavy.damage?2.16:1.46):gun==='laser'?.59:gun==='stream'?1.65:1.12
  return {size,life:power!==undefined?1:flash===2?.44:gun==='stream'?.26:.13}
}

// One draw for both aircraft and up to four linked pods. Sample a short
// volume facing local -Z so a side shot never resolves into a row of dots.
export class GunFlash extends T.InstancedMesh<T.BoxGeometry,T.ShaderMaterial>{
  private params=new T.InstancedBufferAttribute(new Float32Array(6*4),4).setUsage(T.DynamicDrawUsage)
  private size=new T.Vector3()
  private pose=new T.Matrix4()
  constructor(){
    const g=new T.BoxGeometry(2,2,1).translate(0,0,-.5)
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,premultipliedAlpha:true,toneMapped:false,
      vertexShader:`
        attribute vec4 shot;
        varying vec3 eye,entry;
        varying vec4 fire;
        void main(){
          mat4 pose=modelMatrix*instanceMatrix;
          eye=(inverse(pose)*vec4(cameraPosition,1.)).xyz;
          entry=position;
          fire=shot;
          gl_Position=projectionMatrix*viewMatrix*pose*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 eye,entry;
        varying vec4 fire;
        void main(){
          vec3 ray=normalize(entry-eye);
          vec3 end=mix(vec3(-1.),vec3(1.,1.,0.),step(vec3(0.),ray));
          vec3 span=(end-entry)/mix(ray,vec3(.00001),lessThan(abs(ray),vec3(.00001)));
          float ds=min(span.x,min(span.y,span.z))*.1;
          if(ds<=0.)discard;
          vec3 gas=vec3(0.);
          for(int i=0;i<10;i++){
            vec3 p=entry+ray*((float(i)+.5)*ds);
            float z=-p.z,r=length(p.xy);
            if(fire.y<0.){
              float core=exp(-r*r*124.);
              float halo=exp(-r*r*8.)*exp(-z*4.);
              gas+=(core*vec3(1.7,2.8,2.7)+halo*vec3(.035,.79,.98))*(1.-smoothstep(.12,1.,z));
            }else{
              float a=atan(p.y,p.x+.00001);
              float spin=step(1.5,fire.y);
              float edge=.83+.16*sin(a*5.+fire.z+z*8.)+.11*cos(a*8.-fire.z+z*17.);
              float lobes=pow(max(0.,cos(a*3.+fire.z+z*1.8)),3.);
              float w=(.15+.45*smoothstep(.0,.24,z))*(1.-.72*z)*edge;
              w*=1.+spin*(.18+.58*lobes)*smoothstep(.06,.31,z);
              // At the lip gas still fits inside the bore. Let it expand
              // outside the gun, not over the whole shoulder of the jet.
              if(fire.w>0.)w=mix(fire.w,w,smoothstep(0.,.12,z));
              float hot=exp(-3.*r*r/(w*w));
              float flare=exp(-.92*r*r/(w*w));
              // Twin gas jets over the heavy gun's brakes.
              float vent=(1.-abs(fire.y-1.))*exp(-84.*pow(abs(z-.04-.22*abs(p.x)),2.)-48.*p.y*p.y)
                         *(1.-smoothstep(.18,.98,abs(p.x)));
              float tongue=spin*lobes*flare*smoothstep(.2,.54,z);
              gas+=(vec3(3.,2.14,1.05)*hot+vec3(1.3,.39,.049)*(flare+1.3*vent+1.8*tongue))*
                   (1.-smoothstep(.31,1.,z));
            }
          }
          // RGB already represents emitted light. On the transparent
          // hangar canvas an empty part of the volume must add no alpha.
          vec3 light=1.-exp(-gas*ds*fire.x*2.6);
          gl_FragColor=vec4(light,max(light.r,max(light.g,light.b)));
        }`
    })
    super(g,mat,6)
    g.setAttribute('shot',this.params)
    this.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.frustumCulled=false;this.renderOrder=6
    this.count=0;this.visible=false
  }
  emit(port:T.Vector3,q:T.Quaternion,gun:Gun,size:number,life:number,seed:number,aligned=false){
    if(this.count>=this.instanceMatrix.count)return
    const pulse=gun==='laser',heavy=gun==='heavy',rotary=gun==='stream'
    const radius=size*(pulse?.28:heavy?.53:rotary?.43:.34)
    const reach=pulse?1.77:rotary?1.46+.23*Math.sin(5.13*seed):heavy?1.22:1.06
    this.size.set(radius,radius,size*reach*(.34+.66*life))
    this.setMatrixAt(this.count,this.pose.compose(port,q,this.size))
    const bore=aligned?(rotary?.0109:heavy?.037:.024)*.65/radius:0
    this.params.setXYZW(this.count++,life,pulse?-1:heavy?1:rotary?2:0,(seed*2.4)%(2*Math.PI),bore)
  }
  flush(){
    this.visible=this.count>0
    if(!this.visible)return
    this.instanceMatrix.needsUpdate=true;this.params.needsUpdate=true
  }
}

// Resolve the bright tip at low render scales. Use the actual distance of
// each vertex so a long-lens camera cannot widen the streak at the gun.
export function gunTracers(){
  const shader=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.NormalBlending,side:T.DoubleSide,
    toneMapped:false,forceSinglePass:true,
    uniforms:{height:{value:720}},
    vertexShader:`
      uniform float height;
      attribute float attached;
      varying vec2 brush;
      varying vec3 tint;
      void main(){
        mat4 pose=modelViewMatrix*instanceMatrix;
        vec4 p=pose*vec4(0.,0.,position.y,1.);
        vec3 wing=cross(pose[2].xyz,pose[3].xyz);
        vec3 lateral=dot(wing,wing)>.000001?normalize(wing):vec3(1.,0.,0.);
        float nearWidth=length(pose[0].xyz);
        float pixel=2.*max(.01,-p.z)/(height*projectionMatrix[1][1]);
        float width=clamp(nearWidth*1.55,2.3*pixel,3.9*pixel);
        p.xyz+=lateral*position.x*width;
        // Foreshortening can hide the entire glowing tail on a stern
        // pass. Expose a short extra stroke backwards along its tangent.
        vec2 axis=vec2(lateral.y,-lateral.x);
        if(dot(axis,pose[2].xy*(-p.z)+p.xy*pose[2].z)<0.)axis=-axis;
        float back=.5-position.y;
        float projected=abs(dot(axis,pose[2].xy+p.xy*pose[2].z/max(.01,-p.z)))/pixel;
        // A first stroke already terminates at the visible gun. Extending
        // its screen-space tail behind the port would put it in the skin.
        p.xy-=axis*back*pixel*(1.-attached)*max(0.,(instanceColor.r>.9?8.:3.8)-projected);
        gl_Position=projectionMatrix*p;
        brush=vec2(position.x,position.y+.5);
        tint=instanceColor;
      }`,
    fragmentShader:`
      varying vec2 brush;
      varying vec3 tint;
      void main(){
        float x=brush.x*brush.x, t=brush.y;
        float core=exp(-11.*x);
        float halo=exp(-3.4*x);
        float ramp=smoothstep(.0,.73,t)*(.52+.59*t);
        float head=smoothstep(.69,.94,t)*(1.-smoothstep(.97,1.,t));
        float strength=min(1.,tint.r);
        vec3 gold=mix(vec3(.42,.095,.017),vec3(1.,.47+.29*tint.g,.12),smoothstep(.0,.7,t));
        vec3 heat=mix(gold,vec3(1.,.985,.81),.95*core*head);
        vec3 rim=mix(vec3(.21,.069,.018),heat,smoothstep(.1,.67,halo));
        float alpha=(1.-smoothstep(.32,1.,x))*smoothstep(.0,.32,t)*strength;
        gl_FragColor=vec4(rim,alpha*.97);
        if(tint.b>tint.r)gl_FragColor=vec4(tint,(.83*core+.46*halo)*ramp);
      }`
  })
  const strokes=new T.InstancedMesh(new T.PlaneGeometry(2,1,1,4),shader,96)
  strokes.geometry.setAttribute('attached',new T.InstancedBufferAttribute(new Float32Array(96),1).setUsage(T.DynamicDrawUsage))
  strokes.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return strokes
}
