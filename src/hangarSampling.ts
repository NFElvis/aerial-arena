import * as T from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

const vertexShader=`
  varying vec2 vUv;
  void main(){
    vUv=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`

// The central image is immediately usable. Add two balanced subpixel
// pairs once the camera is at rest, with no more than one draw per frame.
const offsets=[[.125,.375],[-.125,-.375],[.375,-.125],[-.375,.125]]
export class HangarSampling {
  private history?:T.FramebufferTexture
  private extra=0
  private quad=new FullScreenQuad()
  private edges=new T.ShaderMaterial({
    uniforms:{tDiffuse:{value:null},resolution:{value:new T.Vector2()}},
    vertexShader,
    // In motion filter just along high-contrast edges. The copied
    // framebuffer has a single mip level, so all taps use explicit LOD.
    fragmentShader:`
      uniform sampler2D tDiffuse;
      uniform vec2 resolution;
      varying vec2 vUv;
      vec3 sampleAt(vec2 offset){
        return textureLod(tDiffuse,vUv+offset*resolution,0.).rgb;
      }
      float luma(vec2 offset){
        return dot(sampleAt(offset),vec3(.2126,.7152,.0722));
      }
      void main(){
        vec3 colour=sampleAt(vec2(0.));
        float a=luma(vec2(-.5,.5)), b=luma(vec2(.5,.5));
        float c=luma(vec2(-.5,-.5)),d=luma(vec2(.5,-.5));
        float hi=max(max(a,b),max(c,d)),lo=min(min(a,b),min(c,d));
        if(hi-lo>max(.035,hi*.09)){
          vec2 tangent=vec2(c+d-a-b,b+d-a-c);
          tangent*=.76/max(.05,max(abs(tangent.x),abs(tangent.y)));
          vec3 along=(sampleAt(tangent)+sampleAt(-tangent))*.5;
          colour=mix(colour,along,.66);
        }
        gl_FragColor=vec4(colour,1.);
      }`,
    depthTest:false,depthWrite:false,toneMapped:false
  })
  private blend=new T.ShaderMaterial({
    uniforms:{previous:{value:null},weight:{value:0}},
    vertexShader,
    fragmentShader:`
      uniform sampler2D previous;
      uniform float weight;
      varying vec2 vUv;
      void main(){
        gl_FragColor=vec4(texture2D(previous,vUv).rgb,weight);
      }`,
    depthTest:false,depthWrite:false,toneMapped:false,transparent:true
  })
  // A new pose, texture or resolution invalidates every earlier sample.
  // An isolated UI redraw never restarts an already complete scene.
  begin(changed:boolean,full:boolean){
    if(changed){this.extra=0;return true}
    if(!full||this.extra>=offsets.length)return false
    this.extra++
    return true
  }
  get refining(){return this.extra>0}
  offset(projection:number[],w:number,h:number){
    if(!this.extra)return
    const [x,y]=offsets[this.extra-1]
    projection[8]+=2*x/w
    projection[9]+=2*y/h
  }
  finish(r:T.WebGLRenderer,w:number,h:number){
    if(!this.history||this.history.image.width!==w||this.history.image.height!==h){
      this.history?.dispose()
      this.history=new T.FramebufferTexture(w,h)
      this.history.magFilter=this.history.minFilter=T.LinearFilter
      this.edges.uniforms.tDiffuse.value=this.blend.uniforms.previous.value=this.history
      this.edges.uniforms.resolution.value.set(1/w,1/h)
    }
    // Both paths use the same display-space texture. No readback, no
    // image of the previous pose and no multi-sample resolve during drag.
    if(!this.extra){
      r.copyFramebufferToTexture(this.history)
      this.quad.material=this.edges
    }else{
      this.blend.uniforms.weight.value=this.extra/(this.extra+1)
      this.quad.material=this.blend
    }
    const clear=r.autoClear
    r.autoClear=false
    try{this.quad.render(r)}finally{r.autoClear=clear}
    if(this.extra>0&&this.extra<offsets.length)r.copyFramebufferToTexture(this.history)
    return this.extra<offsets.length
  }
}
