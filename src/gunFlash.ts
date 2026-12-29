import * as T from 'three'
import {guns,type Gun} from './catalog.ts'
import {guns as liveGuns,isE6} from './e6/weapons.ts'

export function shotAppearance(gun:Gun,flash:number,power?:number,frame?:object){
  const heavy=frame&&isE6(frame)?liveGuns.heavy:guns.heavy
  const size=gun==='heavy'?(power===heavy.damage?1.57:1.14):gun==='laser'?.59:gun==='stream'?.77:.96
  return {size,life:power!==undefined?1:flash===2?.39:.15}
}

// One draw for both aircraft and up to four linked pods. Sample a short
// volume facing local -Z so a side shot never resolves into a row of dots.
export class GunFlash extends T.InstancedMesh<T.BoxGeometry,T.ShaderMaterial>{
  private params=new T.InstancedBufferAttribute(new Float32Array(6*3),3).setUsage(T.DynamicDrawUsage)
  private size=new T.Vector3()
  private pose=new T.Matrix4()
  constructor(){
    const g=new T.BoxGeometry(2,2,1).translate(0,0,-.5)
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
      vertexShader:`
        attribute vec3 shot;
        varying vec3 eye,entry,fire;
        void main(){
          mat4 pose=modelMatrix*instanceMatrix;
          eye=(inverse(pose)*vec4(cameraPosition,1.)).xyz;
          entry=position;
          fire=shot;
          gl_Position=projectionMatrix*viewMatrix*pose*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 eye,entry,fire;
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
              float edge=.81+.15*sin(a*5.+fire.z+z*8.)+.08*cos(a*8.-fire.z+z*17.);
              float w=(.18+.38*smoothstep(.0,.24,z))*(1.-.75*z)*edge;
              float hot=exp(-3.*r*r/(w*w));
              float flare=exp(-.92*r*r/(w*w));
              // Twin gas jets over the heavy gun's brakes.
              float vent=fire.y*exp(-84.*pow(abs(z-.04-.22*abs(p.x)),2.)-48.*p.y*p.y)
                         *(1.-smoothstep(.18,.98,abs(p.x)));
              gas+=(vec3(2.8,1.8,.72)*hot+vec3(1.,.34,.055)*(flare+.76*vent))*
                   (1.-smoothstep(.23,.98,z));
            }
          }
          gl_FragColor=vec4(1.-exp(-gas*ds*fire.x*2.6),1.);
        }`
    })
    super(g,mat,6)
    g.setAttribute('shot',this.params)
    this.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.frustumCulled=false;this.renderOrder=6
    this.count=0;this.visible=false
  }
  emit(port:T.Vector3,q:T.Quaternion,gun:Gun,size:number,life:number,seed:number){
    if(this.count>=this.instanceMatrix.count)return
    const pulse=gun==='laser',heavy=gun==='heavy'
    const radius=size*(pulse?.28:heavy?.39:.33)
    this.size.set(radius,radius,size*(pulse?1.77:1.06)*(.45+.55*life))
    this.setMatrixAt(this.count,this.pose.compose(port,q,this.size))
    this.params.setXYZ(this.count++,life,pulse?-1:heavy?1:0,(seed*2.4)%(2*Math.PI))
  }
  flush(){
    this.visible=this.count>0
    if(!this.visible)return
    this.instanceMatrix.needsUpdate=true;this.params.needsUpdate=true
  }
}

// A long pulse can cover 180 m in one tick. Compute the apparent width at
// each end separately, so the remote tip cannot widen the segment at the lip.
export function gunTracers(){
  const shader=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    toneMapped:false,forceSinglePass:true,
    vertexShader:`
      varying vec2 brush;
      varying vec3 tint;
      void main(){
        mat4 pose=modelViewMatrix*instanceMatrix;
        vec4 p=pose*vec4(0.,0.,position.y,1.);
        vec3 wing=cross(pose[2].xyz,pose[3].xyz);
        vec3 lateral=dot(wing,wing)>.000001?normalize(wing):vec3(1.,0.,0.);
        float nearWidth=length(pose[0].xyz);
        float farWidth=min(1.6,abs(p.z)*.0031/projectionMatrix[1][1]);
        p.xyz+=lateral*position.x*max(nearWidth,farWidth);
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
        float ramp=(.07+.83*sqrt(max(0.,t)))*(.8+.55*smoothstep(.81,1.,t));
        gl_FragColor=vec4((tint*(.77*core+.46*halo)+vec3(.12*core))*ramp,1.);
      }`
  })
  const strokes=new T.InstancedMesh(new T.PlaneGeometry(2,1,1,4),shader,96)
  strokes.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return strokes
}
