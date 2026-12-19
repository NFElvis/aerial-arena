import * as T from 'three'
import {cloudField,sun,type Weather} from './weather.ts'
import type {Jet} from './jet.ts'
import type {Match,Slot} from './core.ts'
import {fleet} from './fleet.ts'
import {sectionAt} from './planform.ts'
import type {Wake} from './airflow.ts'

const screen=`
varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const cameraRay=`
varying vec2 coord;
uniform sampler2D zMap;
uniform mat4 invProjection,camWorld;
uniform vec2 clipRange;
vec3 eyeRay(vec2 uv){return normalize((invProjection*vec4(2.*uv-1.,1.,1.)).xyz);}
float eyeDepth(vec2 uv){
 float z=texture2D(zMap,uv).r;
 return clipRange.x*clipRange.y/(clipRange.y-z*(clipRange.y-clipRange.x));
}
`
// The cloud body moves with the wind. Bake density and self-shadow once
// per map, in wind space, so a frame needs only one lookup per empty step.
const deckShader=cloudField+`
varying vec2 coord;
uniform highp sampler3D body;
uniform float slice;
uniform vec3 sun;
float field(vec3 q){
 float h=q.y/layer.y;
 float m=textureLod(weatherMap,q.xz*layer.z+.5,0.).r;
 if(h<.015||h>.994||m<.075)return 0.;
 vec3 uv=q*vec3(.00049,.00056,.00049);
 float n=textureLod(body,uv,0.).r;
 float b=textureLod(body,uv*2.46+.42,0.).r;
 float f=textureLod(body,uv*5.61+.18,0.).r;
 float structure=1.25*(n-.47)+.55*(b-.47)+.25*(f-.48);
 float top=.21+.6*m+.74*structure;
 float base=smoothstep(.015,.165,h+.16*structure);
 float profile=base*(1.-smoothstep(top-.17,top+.12,h));
 float core=1.2*structure+.51*m+.23*profile;
 return profile*smoothstep(.26,.82,core)*smoothstep(.07,.48,m);
}
// Precompute light transport through the same field as the simulation.
// Store sun, diffuse skylight and local sun-facing relief separately.
void main(){
 vec3 p=vec3((coord.x-.5)/layer.z,layer.y*slice,(coord.y-.5)/layer.z);
 float density=field(p);
 if(density<.001){gl_FragColor=vec4(0.,1.,1.,.5);return;}
 float nearSun=field(p+sun*77.);
 float optical=.46*nearSun+.78*field(p+sun*172.)+.88*field(p+sun*332.)+
               .80*field(p+sun*570.)+.58*field(p+sun*937.)+.33*field(p+sun*1470.);
 float direct=exp(-optical*1.16);
 float overhead=.50*field(p+vec3(0.,116.,0.))+.31*field(p+vec3(0.,267.,0.))+
                .19*field(p+vec3(0.,492.,0.));
 float facing=clamp(.5+1.2*(density-nearSun),0.,1.);
 gl_FragColor=vec4(density,direct,1.-overhead,facing);
}
`
const volume=cameraRay+cloudField+`
uniform highp sampler3D body,deck;
uniform vec3 sun;
uniform float clock;
uniform int steps;
void main(){
 vec3 eye=eyeRay(coord),ray=mat3(camWorld)*eye,origin=camWorld[3].xyz;
 if((origin.y<layer.x&&ray.y<=0.)||(origin.y>layer.x+layer.y&&ray.y>=0.)){
   gl_FragColor=vec4(0.);return;
 }
 float slope=abs(ray.y)<.0001?(ray.y<0.?-.0001:.0001):ray.y;
 vec2 range=(vec2(layer.x,layer.x+layer.y)-origin.y)/slope;
 float start=max(0.,min(range.x,range.y)),end=min(12500.,max(range.x,range.y));
 float z=eyeDepth(coord)/-eye.z;
 // Do not bake a low-resolution jet silhouette into the sky.
 if(z>95.)end=min(end,z);
 // Low-angle sunlight scattered between the viewer and cloud base.
 float phase=clamp(dot(ray,sun),0.,1.);
 vec3 shafts=vec3(0.);
 if(steps>20&&phase>.52&&origin.y<layer.x){
   float path=ray.y>0.?min(start,5400.):5400.;
   path=z>95.?min(z,path):path;
   float exposure=0.;
   for(int j=0;j<8;j++){
     vec3 loc=origin+path*ray*((float(j)+.5)/8.);
     float h=max(0.,(layer.x+.28*layer.y-loc.y)/sun.y);
     vec2 lookup=(loc.xz+sun.xz*h-drift)*layer.z+.5;
     exposure+=1.-smoothstep(.12,.83,textureLod(weatherMap,lookup,0.).r);
   }
   shafts=cloudTop*smoothstep(.0,.105,ray.y)*(exposure*.0125)*pow(phase,5.)*smoothstep(0.,4200.,path)*smoothstep(0.,285.,layer.x-origin.y);
 }
 if(end<=start){gl_FragColor=vec4(shafts,0.);return;}
 // Keep samples on a smooth sequence along the view ray. Only the last
 // interval is clipped by geometry. The old per-pixel phase shift made
 // a grazing cloud edge look like stationary grit while the camera moved.
 float forward=.16*pow(phase,7.)+.55*pow(phase,54.)+.62*pow(phase,360.);
 float trans=1.;
 vec3 scattering=shafts;
 // At full quality the shallowest ray crosses the 12.5 km range in
 // 175 intervals. The vertical cap keeps thin layers from disappearing.
 float stride0=49.*40./float(steps);
 float rise=max(abs(ray.y),.01);
 float vertical=layer.y/(rise*(9.+float(steps)*.21));
 float travel=start;
 for(int i=0;i<192;i++){
   if(travel>=end||trans<.012)break;
   float stride=min(end-travel,min(vertical,stride0*(1.+travel*.00025)));
   float d=travel+.5*stride;
   travel+=stride;
   vec3 p=origin+d*ray;
   float h=(p.y-layer.x)/layer.y;
   vec3 wind=vec3(p.x-drift.x,p.y-layer.x,p.z-drift.y);
   vec3 sampleUV=vec3(wind.xz*layer.z+.5,h);
   vec4 cloud=textureLod(deck,sampleUV,0.);
   if(cloud.r<.028)continue;
   // Sculpt the transitions in world space, fading small eddies before
   // their wavelength falls below the spacing between integration points.
   vec3 uv=wind*.00142+vec3(.0011*clock,.21,.0014*clock);
   float shape=textureLod(body,uv,0.).r-.48;
   float detail=0.;
   if(steps>20&&d<8500.){
     vec3 curl=uv.zxy*2.45+vec3(.37,.13,.71)+shape*.15;
     detail=(textureLod(body,curl,0.).r-.48)*(1.-smoothstep(3500.,8500.,d));
     if(d<5200.)detail+=.48*(textureLod(body,curl.yzx*2.37+detail*.11,0.).r-.48)*(1.-smoothstep(2000.,5200.,d));
   }
   float edge=1.-smoothstep(.34,.96,cloud.r);
   float relief=shape+.69*detail;
   float rho=cloud.r*smoothstep(.105,.65,cloud.r+relief*1.27*edge);
   float sky=cloud.b;
   float direct=cloud.g;
   float facing=cloud.a;
   float silver=(1.-rho)*(.06+forward)*(.11+.89*direct);
   float diffuse=.004+.12*h+.155*sky+.068*phase*phase;
   float lit=direct*(.42+.39*facing+forward)+silver;
   float lobes=(.11+.18*sky)*(facing-.5)+relief*(.19+.145*sky);
   vec3 light=cloudShade*(.58+.22*sky)+cloudTop*max(.015,diffuse+lit+lobes);
   float haze=1.-exp(-.000080*d);
   light=mix(light,mix(cloudShade,cloudTop,.32+phase*.19),haze);
   float extinction=rho*stride*.0062*(1.-smoothstep(9000.,12500.,d));
   float alpha=1.-exp(-extinction);
   scattering+=trans*alpha*light;
   trans*=1.-alpha;
 }
 gl_FragColor=vec4(scattering,1.-trans);
}
`
// Distortion is in screen space, restricted to projected hot exhaust volumes.
// The foreground depth test keeps nearby wings and cockpit instruments rigid.
const composite=cameraRay+cloudField+`
uniform sampler2D frame,clouds;
uniform highp sampler3D body;
uniform vec2 resolution;
uniform vec4 segment[4],heat[4];
uniform int engines,filaments;
uniform vec4 stream[4],current[4];
uniform float clock,inside;
uniform vec3 travel;
// Filter premultiplied scattering and opacity together. The two outer
// cubic weights have zero value and slope at the edge. The inner two
// preserve the centre of the footprint. Pair them for four linear taps.
vec4 cloudSample(vec2 uv){
 vec2 size=vec2(textureSize(clouds,0));
 vec2 p=uv*size-.5;
 vec2 f=fract(p),b=1.-f;
 // At a texel centre the weights are [.23, .54, .23, 0].
 vec2 left=b*b*(.23-.04*f),last=f*f*(.23-.04*b);
 vec2 right=f+left-last;
 vec2 cell=floor(p)+.5;
 vec2 lo=(cell-left/(1.-right))/size;
 vec2 hi=(cell+1.+last/right)/size;
 return mix(mix(texture2D(clouds,lo),texture2D(clouds,vec2(hi.x,lo.y)),right.x),
            mix(texture2D(clouds,vec2(lo.x,hi.y)),texture2D(clouds,hi),right.x),right.y);
}
// Short exposure in camera space, projected at the actual scene depth.
// Avoid blending across depth discontinuities or over the focal aircraft.
vec3 peripheral(vec3 center,vec2 uv,float z){
 if(travel.z==0.||z<6.||z>360.)return center;
 vec2 local=uv-.5;
 // Preserve the aircraft and instrument centre. The outside third gains
 // parallax both along the ground and beside steep canyon walls.
 float extent=smoothstep(.265,.54,length(local*vec2(1.04,1.1)))*(1.-smoothstep(155.,360.,z));
 if(extent<=.01)return center;
 vec2 lens=.5/vec2(invProjection[0][0],invProjection[1][1]);
 vec2 shift=(travel.xy*lens+local*travel.z)*extent/z;
 float size=length(shift*resolution);
 if(size<.68)return center;
 shift*=min(1.,.008*resolution.y/size);
 vec3 sum=center;
 float mass=1.;
 for(int i=-2;i<=2;i++){
   if(i==0)continue;
   vec2 q=uv+shift*(float(i)*.5);
   float gain=1.-smoothstep(.03,.14,abs(eyeDepth(q)/z-1.));
   sum+=texture2D(frame,q).rgb*gain;
   mass+=gain;
 }
 return sum/mass;
}
vec2 shimmer(vec2 pixel,float sceneZ){
 vec2 offset=vec2(0.);
 for(int i=0;i<4;i++){
   if(i>=engines)break;
   vec4 h=heat[i],line=segment[i];
   vec2 axis=line.zw-line.xy,local=pixel-line.xy;
   float l2=dot(axis,axis);
   float f=clamp(dot(local,axis)/max(l2,1.),0.,1.);
   float radius=h.x*(1.+f*1.85+1.12*(1.-smoothstep(.1,3.,l2/(h.x*h.x))));
   vec2 radial=local-axis*f;
   float r2=dot(radial,radial)/(radius*radius);
   if(r2>=1.||sceneZ<max(h.y,h.z)+2.)continue;
   float mask=(1.-smoothstep(.01,1.,r2))*(1.-smoothstep(.48,1.,f));
   vec2 flow=local/(max(5.,h.x)*4.7)-axis*inversesqrt(max(l2,1.))*clock*1.9;
   vec3 q=vec3(flow,clock*.58+float(i));
   float x=textureLod(body,q,0.).r;
   float y=textureLod(body,q*.93+.46,0.).r;
   vec2 eddies=vec2(x,y)-.48;
   eddies+=.43*(vec2(textureLod(body,q*2.8,0.).r,textureLod(body,q*2.8+.3,0.).r)-.48);
   offset+=eddies*mask*min(14.,h.x*.33)*h.w;
 }
 // Bend only distant scenery behind the two wing roots and the fresh
 // trailing vortices. Work in screen pixels after the perspective divide.
 for(int i=0;i<4;i++){
   if(i>=filaments)break;
   vec4 h=current[i],line=stream[i];
   vec2 axis=line.zw-line.xy,local=pixel-line.xy;
   float l2=dot(axis,axis);
   float f=clamp(dot(local,axis)/max(l2,1.),0.,1.);
   float radius=h.x*(.54+f*.94);
   vec2 radial=local-axis*f;
   float r2=dot(radial,radial)/(radius*radius);
   if(r2>=1.||sceneZ<max(h.y,h.z)+1.)continue;
   float fade=(1.-smoothstep(.09,1.,r2))*(1.-smoothstep(.45,1.,f));
   vec2 tangent=axis*inversesqrt(max(l2,1.));
   vec2 perp=vec2(-tangent.y,tangent.x);
   vec3 q=vec3(radial/max(h.x,2.)*.42+tangent*(f*1.3-clock*2.1),clock*.39+.2*float(i));
   vec2 swirl=vec2(textureLod(body,q,0.).r,textureLod(body,q+.35,0.).r)-.48;
   offset+=(perp*swirl.x+tangent*.52*swirl.y)*fade*h.w*min(9.,h.x*.49);
 }
 return offset;
}
void main(){
 float z=eyeDepth(coord);
 vec2 uv=coord;
 if(engines>0||filaments>0){
   vec2 displace=shimmer(coord*resolution,z);
   uv=clamp(coord+displace/resolution,.0,1.);
   if(dot(displace,displace)>.01){
     float sampled=eyeDepth(uv);
     if(sampled<min(z*.65,290.))uv=coord;
     else z=sampled;
   }
 }
 vec3 color=texture2D(frame,uv).rgb;
 // Smooth remaining high-contrast edges on the near aircraft.
 if(z<85.){
   vec2 d=.58/resolution;
   vec3 n=texture2D(frame,uv+vec2(0.,d.y)).rgb;
   vec3 s=texture2D(frame,uv-vec2(0.,d.y)).rgb;
   vec3 e=texture2D(frame,uv+vec2(d.x,0.)).rgb;
   vec3 w=texture2D(frame,uv-vec2(d.x,0.)).rgb;
   vec3 lum=vec3(.22,.71,.07);
   vec2 slope=vec2(dot(n-s,lum),dot(w-e,lum));
   float edge=length(slope);
   if(edge>.055){
     vec2 t=slope/edge*.84/resolution;
     vec3 line=.5*(texture2D(frame,uv+t).rgb+texture2D(frame,uv-t).rgb);
     color=mix(color,line,smoothstep(.055,.51,edge)*.61);
   }
 }
 color=peripheral(color,uv,z);
 vec4 cloud=cloudSample(uv);
 vec3 eye=eyeRay(uv),ray=mat3(camWorld)*eye;
 float dist=z/-eye.z,alt=camWorld[3].y;
 float bounds=clamp(alt,layer.x,layer.x+layer.y)-alt;
 float reaches=abs(bounds)<.01?1.:smoothstep(-.01,.025,ray.y*sign(bounds))*
     smoothstep(-6.,12.,abs(ray.y)*dist-abs(bounds));
 // Resolve sub-pixel silhouettes from the full-resolution depth buffer.
 float local=inside*(1.-exp(-dist*.0047));
 float blend=smoothstep(95.,174.,dist)*reaches;
 vec3 fog=mix(cloudShade,cloudTop,.31);
 vec4 nearCloud=vec4(fog*local,local);
 vec3 sunHaze=cloud.a<.001?cloud.rgb:vec3(0.);
 cloud=mix(nearCloud,cloud,blend);
 cloud.rgb+=sunHaze*(1.-reaches)*smoothstep(140.,500.,dist);
 color=color*(1.-cloud.a)+cloud.rgb;
 // A soft shoulder for bright clouds and sunlight reflected by water.
 // Keep the HUD outside this pass and preserve shadow colour in valleys.
 vec3 bright=max(color-.67,vec3(0.));
 color=min(color,vec3(.67))+bright/(1.+2.45*bright);
 float grey=dot(color,vec3(.2126,.7152,.0722));
 color=mix(vec3(grey),color,.943);
 float filmEdge=dot(coord-.5,coord-.5);
 color*=1.-.27*filmEdge*filmEdge;
 gl_FragDepth=texture2D(zMap,coord).r;
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}
`
export function cloudResolution(w:number,h:number,level:number){
  const k=Math.min(1,Math.sqrt([48000,126000,316000][level]/(w*h)))
  return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))]
}
export class Atmosphere {
  get worldTarget(){return this.color}
  private color=new T.WebGLRenderTarget(1,1,{colorSpace:T.SRGBColorSpace,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  private clouds=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  private camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  private quad:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  private deck=new T.WebGL3DRenderTarget(256,256,32,{depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
  private bake:T.ShaderMaterial
  private baked=''
  private fog:T.ShaderMaterial
  private mix:T.ShaderMaterial
  private line=Array.from({length:4},()=>new T.Vector4())
  private streams=Array.from({length:4},()=>new T.Vector4())
  private currents=Array.from({length:4},()=>new T.Vector4())
  private start=new T.Vector3()
  private finish=new T.Vector3()
  get depth(){return this.color.depthTexture!}
  private heat=Array.from({length:4},()=>new T.Vector4())
  private u={
    zMap:{value:this.color.depthTexture},frame:{value:this.color.texture},clouds:{value:this.clouds.texture},
    invProjection:{value:new T.Matrix4()},camWorld:{value:new T.Matrix4()},clipRange:{value:new T.Vector2()},
    stream:{value:this.streams},current:{value:this.currents},filaments:{value:0},
    travel:{value:new T.Vector3()},segment:{value:this.line},heat:{value:this.heat},engines:{value:0},sun:{value:sun},
    resolution:{value:new T.Vector2()},clock:{value:0},inside:{value:0},steps:{value:40}
  }
  private weather:Weather
  constructor(weather:Weather){
    this.weather=weather
    const uniforms={...this.u,...weather.uniforms,body:{value:weather.shape},deck:{value:this.deck.texture},slice:{value:0}}
    const options={uniforms,vertexShader:screen,depthTest:false,depthWrite:false,toneMapped:false}
    this.bake=new T.ShaderMaterial({...options,fragmentShader:deckShader})
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.bake)
    this.fog=new T.ShaderMaterial({...options,fragmentShader:volume})
    this.mix=new T.ShaderMaterial({...options,fragmentShader:composite,depthFunc:T.AlwaysDepth})
    this.quad.frustumCulled=false
  }
  // These three passes use no scene lights. The caller restores the
  // previously bound target before drawing the first actual frame.
  prepare(renderer:T.WebGLRenderer){
    for(const [target,material] of [[this.deck,this.bake],[this.clouds,this.fog],[null,this.mix]] as const){
      renderer.setRenderTarget(target)
      const quad=new T.Mesh(this.quad.geometry,material)
      renderer.compile(quad,this.camera)
    }
  }
  resize(renderer:T.WebGLRenderer,quality:number,scale=1){
    const {x:w,y:h}=renderer.getDrawingBufferSize(this.u.resolution.value)
    const aa=scale<.8?Math.max(0,quality-1):quality
    const samples=aa===0?0:Math.min(aa===1?2:4,renderer.capabilities.maxSamples)
    if(samples!==this.color.samples){this.color.dispose();this.color.samples=samples}
    this.color.setSize(w,h)
    const [cw,ch]=cloudResolution(w,h,quality)
    this.clouds.setSize(Math.max(1,Math.round(cw*scale)),Math.max(1,Math.round(ch*scale)))
    this.u.steps.value=Math.max(16,Math.round([20,40,60][quality]*scale))
  }
  private engines(lens:T.PerspectiveCamera,jets:Jet[],s:Match){
    const {x:w,y:h}=this.u.resolution.value,from=new T.Vector3(),to=new T.Vector3()
    let n=0
    for(const [j,jet] of jets.entries()){
      const a=s.p[j]
      if(!jet.visible||!a.life||jet.position.distanceToSquared(lens.position)>280**2)continue
      for(const plume of jet.plumes){
        const k=Math.sqrt(plume.scale.x*plume.scale.y)
        from.copy(plume.position).applyMatrix4(jet.matrixWorld).applyMatrix4(lens.matrixWorldInverse)
        to.copy(plume.position);to.z+=k*(8+9*a.surge)
        to.applyMatrix4(jet.matrixWorld).applyMatrix4(lens.matrixWorldInverse)
        if(from.z> -2)continue
        if(to.z> -2)to.lerp(from,Math.min(1,(to.z+2)/(to.z-from.z)))
        const radius=k*(1.14+.61*a.surge)*lens.projectionMatrix.elements[5]*h/(-2*from.z)
        const intensity=(.27+.28*a.throttle+.83*a.surge)*(1-a.engine*.55)
        if(intensity<=.02||radius<1.3||n===4)continue
        this.heat[n].set(radius,-from.z,-to.z,intensity)
        from.applyMatrix4(lens.projectionMatrix);to.applyMatrix4(lens.projectionMatrix)
        this.line[n++].set((from.x+1)*w*.5,(from.y+1)*h*.5,(to.x+1)*w*.5,(to.y+1)*h*.5)
      }
    }
    return n
  }
  private turbulence(lens:T.PerspectiveCamera,jet:Jet,s:Match,id:Slot,wakes:Wake[]){
    if(!jet.visible||jet.position.distanceToSquared(lens.position)>105**2)return 0
    const a=s.p[id],tip=fleet[a.jet].tip
    const speed=T.MathUtils.smoothstep(a.speed,193,338)
    if(speed<.015||a.zoom>.06)return 0
    const {x:w,y:h}=this.u.resolution.value
    const start=this.start,finish=this.finish,projection=lens.projectionMatrix
    let count=0
    for(const i of [0,1]){
      const side=i?-1:1
      const wake=wakes[id*2+i],points=wake.geometry.attributes.position
      for(const outer of [false,true]){
        const r=outer?tip:tip*.394
        const [,fore,rear,level]=sectionAt(a.jet,r)
        const aft=outer?Math.min(rear,Math.max(fore,fleet[a.jet].trailZ)):rear
        start.set(side*r,level+.04,aft).applyMatrix4(jet.matrixWorld)
        if(outer&&wake.visible&&wake.geometry.drawRange.count>=12){
          finish.set((points.getX(4)+points.getX(5))*.5,(points.getY(4)+points.getY(5))*.5,(points.getZ(4)+points.getZ(5))*.5)
        }else finish.set(side*r,level-.21-a.lift*.84,aft+(outer?14:8)).applyMatrix4(jet.matrixWorld)
        start.applyMatrix4(lens.matrixWorldInverse)
        finish.applyMatrix4(lens.matrixWorldInverse)
        if(start.z> -3)continue
        if(finish.z> -6)finish.lerp(start,Math.min(1,(finish.z+6)/Math.max(.001,finish.z-start.z)))
        const radius=(outer?.397:.86)*projection.elements[5]*h/(-2*start.z)
        const power=speed*(.24+.68*a.load+.35*a.surge)*(outer?.94:.7)
        if(radius<1.6||power<.031)continue
        this.currents[count].set(radius,-start.z,-finish.z,power)
        start.applyMatrix4(projection);finish.applyMatrix4(projection)
        this.streams[count++].set((start.x+1)*w*.5,(start.y+1)*h*.5,(finish.x+1)*w*.5,(finish.y+1)*h*.5)
      }
    }
    return count
  }
  draw(renderer:T.WebGLRenderer,scene:T.Scene,lens:T.PerspectiveCamera,jets:Jet[],s:Match,t:number,shimmer:boolean,motion?:Match['p'][0],overlay=false,wakes?:Wake[],focus:Slot=0){
    const u=this.u
    u.clock.value=t
    u.travel.value.set(0,0,0)
    if(motion&&motion.speed>110){
      const exposure=(.0034+.00155*motion.surge+.00065*motion.load)*T.MathUtils.smoothstep(motion.speed,110,245)
      u.travel.value.set(motion.vx,motion.vy,motion.vz)
        .transformDirection(lens.matrixWorldInverse).multiplyScalar(motion.speed*exposure)
    }
    u.clipRange.value.set(lens.near,lens.far)
    u.invProjection.value.copy(lens.projectionMatrixInverse)
    u.camWorld.value.copy(lens.matrixWorld)
    u.inside.value=this.weather.sample(lens.position).inside
    if(this.baked!==this.weather.map){
      this.quad.material=this.bake
      for(let i=0;i<this.deck.depth;i++){
        this.bake.uniforms.slice.value=(i+.5)/this.deck.depth
        renderer.setRenderTarget(this.deck,i)
        renderer.render(this.quad,this.camera)
      }
      this.baked=this.weather.map
    }
    // Draw translucent gas in front of distant clouds but behind solid
    // objects. Distant aircraft and their wakes remain in the main pass.
    const foreground:T.Object3D[]=[]
    for(const [index,jet] of jets.entries()){
      if(!jet.visible||jet.position.distanceToSquared(lens.position)>90**2)continue
      for(const plume of jet.plumes)if(plume.visible){
        plume.layers.set(1)
        foreground.push(plume)
      }
      if(wakes)for(let i=index*2;i<index*2+2;i++){
        const wake=wakes[i]
        if(!wake?.visible)continue
        wake.layers.set(1)
        foreground.push(wake)
      }
    }
    renderer.setRenderTarget(this.color)
    renderer.render(scene,lens)
    u.filaments.value=shimmer&&wakes?this.turbulence(lens,jets[focus],s,focus,wakes):0
    u.engines.value=shimmer?this.engines(lens,jets,s):0
    renderer.setRenderTarget(this.clouds)
    this.quad.material=this.fog
    renderer.render(this.quad,this.camera)
    renderer.setRenderTarget(null)
    // Reuse this depth-preserving pass for the sorted ash and fine bridge stays.
    const front=overlay||foreground.length>0||scene.userData?.scenicOverlay===true
    this.mix.depthTest=this.mix.depthWrite=front
    this.quad.material=this.mix
    renderer.render(this.quad,this.camera)
    if(front){
      const mask=lens.layers.mask,clear=renderer.autoClear
      try{
        renderer.autoClear=false
        lens.layers.set(1)
        renderer.render(scene,lens)
      }finally{
        renderer.autoClear=clear;lens.layers.mask=mask
        for(const object of foreground)object.layers.set(0)
      }
    }
  }
}
