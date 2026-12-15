import * as T from 'three'
import {EDGE,type Plane} from './core.ts'
import {boundaryState} from './boundary.ts'

// A narrow, open band centred on flight altitude. Only sparse dashes and
// upright ticks are visible. Depth testing keeps them behind terrain and jets.
export class BoundaryFence extends T.Mesh<T.CylinderGeometry,T.ShaderMaterial>{
  constructor(){
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
      uniforms:{strength:{value:0},warning:{value:0},drop:{value:0}},
      vertexShader:`
        varying vec3 world;
        varying vec2 mark;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          mark=vec2(uv.x*96.,position.y);
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader:`
        varying vec3 world;
        varying vec2 mark;
        uniform float strength,warning,drop;
        void main(){
          float range=length(world-cameraPosition);
          float fade=strength*(1.-smoothstep(3600.,5100.,range));
          vec2 px=max(fwidth(mark),vec2(.00001));
          float x=abs(fract(mark.x+.5)-.5);
          float y=abs(mark.y+drop);
          float post=x/px.x;
          float band=y/px.y;
          float dash=1.-smoothstep(.31,.34,abs(fract(mark.x*8.+.5)-.5));
          float cap=1.-smoothstep(8.,15.,y/px.y);
          float vertical=(1.-smoothstep(35.,260.,y))*(.05+.47*step(.55,fract(world.y/46.)));
          float tick=max(cap,vertical)*(1.-smoothstep(.027,.11,px.x));
          float ink=max((1.-smoothstep(.45,1.55,band))*dash,(1.-smoothstep(.55,1.65,post))*tick);
          float rim=max((1.-smoothstep(1.3,3.1,band))*dash,(1.-smoothstep(1.3,3.,post))*tick);
          float alpha=max(ink,rim*.58)*fade;
          if(alpha<.015) discard;
          vec3 light=mix(vec3(1.,.60,.055),vec3(1.,.15,.028),warning);
          gl_FragColor=vec4(mix(vec3(.074,.022,.005),light,ink),alpha);
          #include <colorspace_fragment>
        }`
    })
    material.forceSinglePass=true
    super(new T.CylinderGeometry(EDGE,EDGE,1000,720,1,true),material)
    // Use the post-cloud pass. Its restored depth still occludes the
    // guidance at mountains, the cockpit and the pilot's own aircraft.
    this.layers.set(1)
    this.visible=false
  }
  update(a:Plane,enabled:boolean){
    const b=boundaryState(a)
    this.visible=enabled&&b.opacity>0
    if(!this.visible)return
    this.position.y=a.y
    const u=this.material.uniforms
    u.drop.value=Math.min(105,Math.max(6,a.y*.14))
    u.strength.value=b.opacity*(b.urgent?.93:b.approaching?.84:.56)
    u.warning.value=b.urgent?1:0
  }
}
