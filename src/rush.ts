import * as T from 'three'
import {pace} from './ride.ts'
import type {Plane} from './core.ts'

// Backlit airborne specks at fixed world locations. Wrap the sample cube at
// the faded edges. The projected motion is local to the velocity of the jet.
export class Rush extends T.LineSegments<T.BufferGeometry,T.ShaderMaterial>{
  constructor(){
    const g=new T.BufferGeometry(),points:number[]=[],ends:number[]=[]
    let seed=84
    function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    for(let i=0;i<720;i++){
      const x=rnd()*148,y=rnd()*148,z=rnd()*148
      points.push(x,y,z,x,y,z);ends.push(0,1)
    }
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setAttribute('edge',new T.Float32BufferAttribute(ends,1))
    const m=new T.ShaderMaterial({
      uniforms:{wind:{value:new T.Vector3()},power:{value:0},moisture:{value:0}},
      vertexShader:`
        uniform vec3 wind;uniform float power,moisture;
        attribute float edge;varying float opacity;
        void main(){
          vec3 anchor=mod(position-cameraPosition+74.,148.)-74.;
          vec3 view=(viewMatrix*vec4(anchor,0.)).xyz;
          float dist=length(anchor);
          float strength=smoothstep(8.,17.,dist)*(1.-smoothstep(43.,73.,dist));
          float rim=smoothstep(.32,.82,length(view.xy)/max(1.,-view.z));
          float seed=fract(position.x*.144+position.z*.071);
          float density=mix(.27,1.,seed)*smoothstep(.32-moisture*.43,.51-moisture*.43,seed);
          opacity=power*strength*rim*density*(1.-.98*edge);
          gl_Position=projectionMatrix*vec4(view+mat3(viewMatrix)*wind*edge*(.34+.66*seed),1.);
        }`,
      fragmentShader:`varying float opacity;void main(){gl_FragColor=vec4(.9,.96,1.,opacity);}`,
      transparent:true,blending:T.AdditiveBlending,depthWrite:false
    })
    super(g,m)
    this.frustumCulled=false
  }
  update(a:Plane,enabled:boolean,inside=0){
    this.visible=enabled&&a.speed>140
    if(!this.visible)return
    const fast=pace(a.speed),u=this.material.uniforms
    u.moisture.value=inside
    u.wind.value.set(a.vx,a.vy,a.vz).multiplyScalar(.0025+.0071*fast+.0027*a.surge+.0036*inside)
    u.power.value=(.008+.061*fast+.028*a.surge+.014*a.load)*(1+inside*1.89)
  }
}
