import * as T from 'three'
import type {Plane} from './core.ts'
import {muzzle} from './gunMount.ts'
import {frameOf} from './projectiles.ts'
import {isE6} from './e6/revision.ts'
import {isE8} from './e8/revision.ts'
import type {Beam,Emitter} from './e6/laser.ts'

export const continuous=(a:Pick<Plane,'gun'>)=>a.gun==='laser'&&isE6(a)
export const beamOf=(a:Plane)=>continuous(a)?(a as Emitter).laserBeam:undefined

// A beam has no flight time. Interpolate range along the displayed bore,
// never sweep a distant endpoint through the target on first contact.
// In a replay, hold the last confirmed trigger and hit until the next tick.
export function interpolateBeam(a:Plane,b:Plane,out:Emitter,f:number,replay:boolean){
  if(!continuous(b))return
  const before=beamOf(a),after=beamOf(b)
  const selected=replay?before:after
  if(replay)out.flash=a.flash
  if(replay&&isE8(b)){
    // The elapsed illumination, hit counter and damage fraction must
    // agree with the same confirmed beam shown at this replay sample.
    out.beamHits=(a as Emitter).beamHits
    out.laserDose=(a as Emitter).laserDose
  }
  if(!selected){delete out.laserBeam;return}
  const distance=(p:Plane,e:Beam)=>muzzle(p,-1,'laser').distanceTo(e)
  const start=before&&distance(a,before),end=after&&distance(b,after)
  const length=start!==undefined&&end!==undefined&&before?.hit===after?.hit&&Math.abs(start-end)<32?
    start+(end-start)*f:(replay?start!:end!)
  const {x,y,z}=muzzle(out,-1,'laser').add(new T.Vector3(0,0,-length).applyQuaternion(frameOf(out)))
  out.laserBeam={x,y,z,hit:selected.hit}
}

// One depth-tested ribbon per emitter. Its centre runs from the actual
// port to the recorded stop. Expand only across that axis in screen space.
export class LaserBeams extends T.InstancedMesh<T.PlaneGeometry,T.ShaderMaterial>{
  private pose=new T.Matrix4()
  private direction=new T.Vector3()
  private forward=new T.Vector3(0,0,1)
  private bore=new T.Quaternion()
  private size=new T.Vector3(1,1,1)
  constructor(){
    const material=new T.ShaderMaterial({
      uniforms:{height:{value:720}},transparent:true,side:T.DoubleSide,premultipliedAlpha:true,
      forceSinglePass:true,depthWrite:false,toneMapped:false,
      vertexShader:`
        uniform float height;
        varying vec2 brush;
        void main(){
          mat4 pose=modelViewMatrix*instanceMatrix;
          bool ortho=projectionMatrix[3][3]>.5;
          vec3 origin=pose[3].xyz,ray=pose[2].xyz;
          float lo=0.,hi=1.;
          // The first-person camera may sit ahead of the physical port.
          // Clip the axis before perspective division without changing range.
          if(!ortho){
            float plane=-projectionMatrix[3][2]/(projectionMatrix[2][2]-1.)-.0001;
            if(min(origin.z,origin.z+ray.z)>plane){
              gl_Position=vec4(2.,2.,2.,1.);
              return;
            }
            if(origin.z>plane)lo=(plane-origin.z)/ray.z;
            if(origin.z+ray.z>plane)hi=(plane-origin.z)/ray.z;
          }
          vec4 a=projectionMatrix*vec4(origin+lo*ray,1.);
          vec4 b=projectionMatrix*vec4(origin+hi*ray,1.);
          vec2 halfFrame=.5*height*vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.);
          vec2 line=(b.xy/b.w-a.xy/a.w)*halfFrame;
          vec2 side=vec2(-line.y,line.x)/max(.00001,length(line));
          float u=position.y+.5;
          vec4 clip=mix(a,b,u);
          float scale=clamp(.38+.62*height/810.,.82,1.7);
          float across=position.x*3.45;
          clip.xy+=side*across*scale*clip.w/halfFrame;
          gl_Position=clip;
          // Constant apparent width on a stern pass, physical distance
          // along the beam for the gentle falloff.
          brush=vec2(across*clip.w,length(ray)*mix(lo,hi,u));
        }`,
      fragmentShader:`
        varying vec2 brush;
        void main(){
          float d=abs(brush.x*gl_FragCoord.w);
          float core=exp2(-1.5*d*d);
          float fall=1.-.28*smoothstep(80.,1050.,brush.y);
          float hot=.93*core*fall;
          // The pale centre carries the beam over water. Through sunlit
          // clouds a soft, desaturated teal shoulder supplies contrast.
          float edge=d-1.34;
          float rim=.56*exp2(-1.7*edge*edge)*fall*(1.-hot)*(1.-smoothstep(2.65,3.45,d));
          vec3 tint=mix(vec3(.17,.70,.71),vec3(.77,1.,.97),core);
          gl_FragColor=vec4(tint*hot+vec3(.085,.27,.29)*rim,hot+rim);
        }`
    })
    super(new T.PlaneGeometry(2,1,1,8),material,2)
    this.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.frustumCulled=false;this.renderOrder=4
    this.count=0;this.visible=false
  }
  emit(start:T.Vector3,end:T.Vector3){
    if(this.count>=2)return
    this.direction.subVectors(end,start)
    this.size.z=this.direction.length()
    if(this.size.z<.01)return
    this.bore.setFromUnitVectors(this.forward,this.direction.normalize())
    this.setMatrixAt(this.count++,this.pose.compose(start,this.bore,this.size))
  }
  flush(height:number){
    this.visible=this.count>0
    if(!this.visible)return
    this.material.uniforms.height.value=Math.max(1,height)
    this.instanceMatrix.needsUpdate=true
  }
}
