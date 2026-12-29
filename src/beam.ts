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

// One thin, depth-tested ribbon per active emitter. Size both edges in
// the current lens, so a distant hit never widens the line in the cockpit.
// A translucent cyan fringe keeps the pale core readable against clouds.
export class LaserBeams extends T.InstancedMesh<T.PlaneGeometry,T.ShaderMaterial>{
  private pose=new T.Matrix4()
  private direction=new T.Vector3()
  private forward=new T.Vector3(0,0,1)
  private bore=new T.Quaternion()
  private size=new T.Vector3(1,1,1)
  constructor(){
    const material=new T.ShaderMaterial({
      uniforms:{height:{value:720}},transparent:true,side:T.DoubleSide,
      forceSinglePass:true,depthWrite:false,toneMapped:false,
      vertexShader:`
        uniform float height;
        varying vec2 brush;
        void main(){
          mat4 pose=modelViewMatrix*instanceMatrix;
          float u=position.y+.5;
          vec4 p=pose*vec4(0.,0.,u,1.);
          bool ortho=projectionMatrix[3][3]>.5;
          vec3 wing=cross(pose[2].xyz,ortho?vec3(0.,0.,-1.):pose[3].xyz);
          vec3 side=dot(wing,wing)>.000001?normalize(wing):vec3(1.,0.,0.);
          float pixel=2.*(ortho?1.:max(.01,-p.z))/(height*projectionMatrix[1][1]);
          p.xyz+=side*position.x*clamp(.037,2.35*pixel,3.8*pixel);
          gl_Position=projectionMatrix*p;
          brush=vec2(position.x,length(pose[2].xyz)*u);
        }`,
      fragmentShader:`
        varying vec2 brush;
        void main(){
          float r=brush.x*brush.x;
          float core=exp(-11.*r);
          float scatter=exp(-3.5*r);
          float fall=exp(-.00069*brush.y);
          vec3 tint=mix(vec3(.19,.57,.56),vec3(.82,.99,.96),core);
          gl_FragColor=vec4(tint,(.49*core+.18*scatter)*fall);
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
