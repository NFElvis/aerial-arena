import * as T from 'three'
import {guns,type Gun} from './catalog.ts'
import {guns as liveGuns,isE6} from './e6/weapons.ts'

// Physical rounds share incandescent metal colours on both sides. A belt
// index, not the frame number, identifies the tracer through its whole life.
// Length is the visible exposure in metres, independent of projectile speed.
const belts={
  stream:{luminous:true,every:3,tint:0xff8b34,length:18.8,width:.049,light:1.48},
  heavy:{luminous:true,every:1,tint:0xffae58,length:18.95,width:.065,light:1.72},
  classic:{luminous:true,every:2,tint:0xffce7b,length:12.3,width:.038,light:1.17},
  pod:{luminous:true,every:3,tint:0xff703a,length:8.6,width:.032,light:1.02},
  burst:{luminous:true,every:2,tint:0xffc273,length:6.9,width:.027,light:1.2}
}
export function roundStyle(gun:Gun,ordinal:number){
  if(gun==='laser')return {tint:guns.laser.tint,length:Infinity,width:.018,light:1.38,luminous:true}
  const belt=belts[gun],tracer=(ordinal-1)%belt.every===0
  return tracer?belt:{tint:0xffac69,length:6.4,width:.02,light:.42,luminous:false}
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

// Build a soft, finite exposure in *projected* pixels. A round travelling
// straight towards the eye resolves to one point, without an invented heading.
// The two extra strips carry the rounded ends at their real depth.
export function gunTracers(){
  const shader=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.NormalBlending,premultipliedAlpha:true,
    side:T.DoubleSide,toneMapped:false,forceSinglePass:true,
    uniforms:{height:{value:720}},
    vertexShader:`
      uniform float height;
      attribute float attached;
      attribute float luminous;
      varying vec2 brush;
      varying vec4 shape;
      varying vec3 tint;
      void main(){
        mat4 pose=modelViewMatrix*instanceMatrix;
        vec3 tail=pose[3].xyz-.5*pose[2].xyz;
        vec3 head=tail+pose[2].xyz;
        // Clip in view space before the perspective divide. A round which
        // has flown behind the camera must not flash across the whole screen.
        float plane=-projectionMatrix[3][2]/(projectionMatrix[2][2]-1.)-.0001;
        if(min(head.z,tail.z)>plane){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        if(tail.z>plane)tail=mix(tail,head,(plane-tail.z)/(head.z-tail.z));
        if(head.z>plane)head=mix(head,tail,(plane-head.z)/(tail.z-head.z));
        vec4 a=projectionMatrix*vec4(tail,1.);
        vec4 b=projectionMatrix*vec4(head,1.);
        float focus=.5*height*projectionMatrix[1][1];
        vec2 halfFrame=vec2(focus/projectionMatrix[0][0],.5*height);
        vec2 line=(b.xy/b.w-a.xy/a.w)*halfFrame;
        float span=length(line);
        vec2 axis=span>.0001?line/span:vec2(0.,1.);
        vec2 normal=vec2(-axis.y,axis.x);
        float scale=clamp(height/900.,.62,1.9);
        float width=length(pose[0].xyz);
        float nearSize=width*focus/max(1.,min(a.w,b.w));
        float radius=clamp(.72*scale+.52*nearSize,.70,1.36*scale+.30);
        float room=7.*radius;
        float side=position.x*room;
        float t=step(0.,position.y);
        float cap=sign(position.y)*step(.3,abs(position.y))*room;
        if(attached>.5&&t<.5)cap=0.;
        vec4 clip=mix(a,b,t);
        clip.xy+=(normal*side+axis*cap)*clip.w/halfFrame;
        gl_Position=clip;
        // Undo perspective interpolation for the distance in screen pixels.
        brush=vec2(side,cap+(t-1.)*span)*clip.w;
        shape=vec4(span,radius,luminous,max(a.w,b.w)*900./focus);
        tint=instanceColor;
      }`,
    fragmentShader:`
      varying vec2 brush;
      varying vec4 shape;
      varying vec3 tint;
      void main(){
        vec2 d=brush*gl_FragCoord.w;
        float span=shape.x, radius=shape.y, distanceToEye=shape.w;
        float t=1.+clamp(d.y/max(.0001,span),-1.,0.);
        float longStroke=smoothstep(.15,4.*radius,span);
        float progress=mix(1.,t,longStroke);
        float dr=d.y-clamp(d.y,-span,0.);
        float r2=(d.x*d.x+dr*dr)/(radius*radius);
        float hot=exp2(-1.65*r2/(.38+.62*progress));
        float amber=exp2(-.48*r2);
        float glow=exp2(-.11*r2);
        float tip=exp2(-.48*dot(d,d)/(radius*radius));
        float burn=smoothstep(.0,.87,progress)*(.37+.63*progress);
        float visibility=1.-.66*smoothstep(380.,1620.,distanceToEye);
        // Most of a belt is unlit ball ammunition. Its passing glint is
        // visible only nearby, never as a second row of orange dots.
        if(shape.z<.5){
          float glint=(1.-smoothstep(60.,246.,distanceToEye))*longStroke;
          float alpha=.48*hot*burn*glint*min(1.,tint.r/.42);
          gl_FragColor=vec4(vec3(1.,.79,.52)*alpha,alpha*.68);
          return;
        }
        float strength=min(1.18,max(tint.r,tint.b))*visibility;
        float core=hot*burn;
        float shell=amber*burn;
        vec3 fire=mix(vec3(1.,.33,.065),vec3(1.,.76+.18*tint.g,.38),progress);
        vec3 flame=vec3(1.,.32+.16*tint.g,.042);
        if(tint.b>tint.r){fire=vec3(.64,.94,1.);flame=vec3(.12,.53,1.);}
        // Soft amber radiance surrounds a fine, white-hot leading edge.
        // The premultiplied fringe adds light without an opaque dark rim.
        float alpha=clamp(strength*(core*.67+shell*.32+tip*.14),0.,1.);
        vec3 light=fire*core*.86+flame*(shell*.54+glow*burn*.116)+vec3(1.,.96,.77)*tip*.42;
        gl_FragColor=vec4(light*strength,alpha);
      }`
  })
  const strokes=new T.InstancedMesh(new T.PlaneGeometry(2,1,1,3),shader,96)
  for(const field of ['attached','luminous'])
    strokes.geometry.setAttribute(field,new T.InstancedBufferAttribute(new Float32Array(96),1).setUsage(T.DynamicDrawUsage))
  strokes.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return strokes
}
