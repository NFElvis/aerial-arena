import * as T from 'three'
import type {Missile} from './catalog.ts'
import type {Round} from './e6/guidance.ts'
import {slots} from './payload.ts'

export const engineOf=(item:Round)=>item.engineOn

// Visual envelope only. Each motor is sampled at its recorded age, including
// older smoke samples and the two independent departures of a twin rack.
export const plume:Record<Missile,{width:number,life:number,tone:number,fade:number}>={
  standard:{width:1,life:51,tone:.64,fade:91},swift:{width:.64,life:32,tone:.79,fade:65},
  horizon:{width:.95,life:59,tone:.83,fade:149},twin:{width:.78,life:43,tone:.67,fade:86},
  nova:{width:1.07,life:39,tone:.55,fade:102},comet:{width:1.42,life:59,tone:.46,fade:118},
  pulse:{width:.66,life:35,tone:.71,fade:77},relay:{width:.98,life:51,tone:.74,fade:104}
}
const ease=T.MathUtils.smoothstep
export function motorLight(kind:Missile,age:number,powered?:boolean){
  // Newer recordings carry ignition and burnout on each individual round.
  if(powered!==undefined)return powered?1:0
  const ignition=ease(age,1,6),fade=plume[kind].fade
  const boost=kind==='horizon'?1-.76*ease(age,22,33)+.76*ease(age,44,52):1
  return ignition*boost*(1-.54*ease(age,fade*.48,fade))*(1-ease(age,fade,fade+32))
}

// One world-space volume per lit nozzle, submitted in a single draw. Local
// +Z is aft on the carried and released models. Nothing extends ahead of
// the throat, so the casing can occlude the flame on a head-on pass.
export class MissileExhaust extends T.InstancedMesh<T.BoxGeometry,T.ShaderMaterial>{
  private pose=new T.Matrix4()
  private size=new T.Vector3()
  private heat=new T.InstancedBufferAttribute(new Float32Array(slots*2*3),3).setUsage(T.DynamicDrawUsage)
  constructor(){
    const geometry=new T.BoxGeometry(2,2,1).translate(0,0,.5)
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
      vertexShader:`
        attribute vec3 motor;
        varying vec3 eye,entry,jet;
        void main(){
          mat4 pose=modelMatrix*instanceMatrix;
          eye=(inverse(pose)*vec4(cameraPosition,1.)).xyz;
          entry=position;
          jet=motor;
          gl_Position=projectionMatrix*viewMatrix*pose*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 eye,entry,jet;
        void main(){
          vec3 ray=normalize(entry-eye);
          vec3 edge=mix(vec3(-1.,-1.,0.),vec3(1.),step(vec3(0.),ray));
          vec3 farSide=(edge-entry)/mix(ray,vec3(.00001),lessThan(abs(ray),vec3(.00001)));
          float stepSize=min(farSide.z,min(farSide.x,farSide.y))/12.;
          if(stepSize<=0.)discard;
          vec3 gas=vec3(0.);
          for(int i=0;i<12;i++){
            vec3 p=entry+ray*(stepSize*(float(i)+.5));
            float z=p.z,phase=z*29.-jet.b;
            // The hot column expands beyond the rim and tapers into the
            // trail. Slightly uneven compression bands move with the gas.
            float band=.5+.5*cos(z*32.-z*z*6.+.23*sin(phase));
            float width=(.31+.15*smoothstep(0.,.17,z))*(1.-.61*z)*(.86+.2*band);
            p.xy+=z*z*.057*vec2(sin(phase),cos(phase*.84));
            float r=dot(p.xy,p.xy)/(width*width);
            float hot=exp(-r*2.9)*(.96+1.25*band)*(1.-smoothstep(.06,.74,z));
            float sheath=exp(-r*.83)*(1.-smoothstep(.05,1.,z));
            vec3 inner=mix(vec3(.86,.93,1.),vec3(1.,.68,.33),smoothstep(0.,.53,z));
            gas+=(hot*inner+sheath*vec3(.97,jet.g*.53,.045))*stepSize;
          }
          gl_FragColor=vec4(1.-exp(-gas*jet.r*1.49),1.);
        }`
    })
    super(geometry,material,slots*2)
    geometry.setAttribute('motor',this.heat)
    this.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.frustumCulled=false
    this.renderOrder=6
    this.count=0
    this.visible=false
  }
  emit(model:T.Mesh,nozzle:T.Vector3,kind:Missile,age:number,seed:number,brightness:number){
    if(brightness<.005||this.count>=this.instanceMatrix.count)return
    const style=plume[kind],radius=.32*model.scale.x
    const phase=(age*.91+seed*1.33)%(Math.PI*2)
    const length=(.42+brightness*(1.45+style.width))*(1+.046*Math.sin(phase))
    this.size.set(radius,radius,length)
    this.pose.compose(nozzle,model.quaternion,this.size)
    this.setMatrixAt(this.count,this.pose)
    this.heat.setXYZ(this.count,brightness,style.tone,phase)
    this.count++
  }
  flush(){
    this.visible=this.count>0
    if(!this.visible)return
    this.instanceMatrix.needsUpdate=true
    this.heat.needsUpdate=true
  }
}
