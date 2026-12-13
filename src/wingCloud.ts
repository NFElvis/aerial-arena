import * as T from 'three'
import type {Plane} from './core.ts'
import {wings} from './planform.ts'
import {sun,type Weather,saturate} from './weather.ts'
import {vapour} from './airflow.ts'

const smooth=T.MathUtils.smoothstep
type FlowState=Pick<Plane,'load'|'speed'|'y'|'camImpulse'|'lift'|'turn'|'rollInput'|'port'|'starboard'>

// Visual response in the game's speed/altitude range. Crossing the dense
// band produces a temporary bloom. Sustained turns can still condense over
// the wings far below it. Neither one changes the simulated atmosphere.
export function cloudStrength(a:FlowState,humidity:number){
  const wet=smooth(humidity,.18,.99)
  const relative=a.speed/(336-14*saturate(a.y/3200))
  const band=smooth(relative,.831,.988)*(1-smooth(relative,1.001,1.14))
  const transient=smooth(Math.abs(a.camImpulse),.055,.84)
  const pulse=saturate(band*(.96*transient+.245*smooth(a.load,.24,1.26))*(.05+.95*wet))
  const lift=clampLoad(a.lift)
  const roll=clampLoad(a.rollInput)
  const skew=.154*roll+.088*clampLoad(a.turn)
  const side=(s:number,wear:number)=>{
    const sheet=vapour(a.load,a.speed,humidity,wear).sheet
    return saturate(sheet*(.75+.26*wet+skew*s)+pulse*.24*(1-smooth(wear,0,.76)))
  }
  return {left:side(-1,a.port),right:side(1,a.starboard),pulse,
    // Blend through zero on a push-over, without flipping the volume.
    lift:1-2*smooth(-lift,.085,.63)}
}
const clampLoad=(v:number)=>T.MathUtils.clamp(v,-1,1)

// Integrate only within the box around a near jet. Read the main pass depth
// so a wing occludes mist behind it, even for side-on views and rolls.
const vertex=`
uniform vec3 bounds;
varying vec3 eye,back;
varying float depth;
void main(){
  eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
  back=position*bounds;
  vec4 camera=modelViewMatrix*vec4(back,1.);
  depth=-camera.z;
  gl_Position=projectionMatrix*camera;
}`
const fragment=`
uniform highp sampler3D billows;
uniform sampler2D sceneDepth;
uniform vec3 bounds,lightDir,tint,shade;
uniform vec2 clipRange;
uniform vec4 station[4],strength;
uniform float clock,drift,opacity;
uniform int steps;
varying vec3 eye,back;
varying float depth;

vec3 section(float x){
  vec4 a=station[0],b=station[1];
  if(x>b.x){a=b;b=station[2];}
  if(x>b.x){a=b;b=station[3];}
  return mix(a.yzw,b.yzw,clamp((x-a.x)/max(.001,b.x-a.x),0.,1.));
}
void main(){
  vec3 ray=back-eye;
  float distanceToExit=length(ray);
  vec3 d=ray/distanceToExit;
  vec3 inv=sign(d)/max(abs(d),vec3(.00001));
  vec3 lo=min((-bounds-eye)*inv,(bounds-eye)*inv);
  float start=max(0.,max(lo.x,max(lo.y,lo.z)));
  float raw=texture2D(sceneDepth,gl_FragCoord.xy/vec2(textureSize(sceneDepth,0))).r;
  float z=clipRange.x*clipRange.y/(clipRange.y-raw*(clipRange.y-clipRange.x));
  float endAt=min(distanceToExit,z*distanceToExit/max(.01,depth));
  if(endAt<=start)discard;
  float span=endAt-start;
  float stride=span/float(steps);
  float optical=0.,shine=0.;
  float wingEnd=station[3].x;
  // A deterministic sub-step offset reduces visible layers head-on.
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int i=0;i<16;i++){
    if(i>=steps)break;
    vec3 p=eye+d*(start+stride*(float(i)+.33+.34*jitter));
    float x=abs(p.x);
    float steam=p.x<0.?strength.x:strength.y;
    vec3 wing=section(x);
    float chord=max(1.,wing.y-wing.x);
    float aft=(p.z-wing.x+.43)/(chord+2.62);
    float cover=smoothstep(-.025,.213,aft)*(1.-smoothstep(.44,1.09,aft));
    float across=clamp((x-station[0].x)/(wingEnd-station[0].x),0.,1.);
    float root=smoothstep(station[0].x*.72,station[0].x+.61,x)*(1.-smoothstep(.41,1.03,across));
    float center=wing.z+strength.w*(.31+.37*cover+.23*steam+.26*aft);
    float height=(p.y-center)/(.28+(.54+.47*steam)*cover*(1.-.61*across));
    float mist=steam*root*cover*exp(-1.5*height*height);
    // Short, hollow expansion collar with a soft leading edge and a broken
    // downstream skirt. The visible arc changes with the viewing angle.
    float longitudinal=p.z+.8;
    float radius=length(vec2(x*.91,p.y*1.13));
    float front=longitudinal-radius*1.06+2.48;
    float ring=smoothstep(-.36,.18,front)*(1.-smoothstep(.21,2.66,front));
    ring*=strength.z*smoothstep(.9,2.,radius)*(1.-smoothstep(4.05,6.21,radius));
    if(mist+ring<.003)continue;
    vec3 q=p*vec3(.151,.121,.063)-vec3(.021*clock,.01*clock,drift);
    float n=textureLod(billows,q,0.).r;
    // A second, flatter field keeps the fine streaks coherent through
    // the depth of the cloud. They spread out along the swept surface.
    vec3 sheet=vec3(q.x*3.37/(1.+.17*max(aft,0.)),q.y*.45+clock*.039,q.z*1.52+.084*n);
    float small=textureLod(billows,sheet,0.).r;
    float noise=(n-.48)*1.62+(small-.48)*1.32;
    float wisps=smoothstep(-.25,.35,noise+.12*cover-.09*aft);
    float local=mist*(.055+.78*wisps)+ring*(.115+.52*wisps);
    float slice=local*stride;
    optical+=slice;
    shine+=slice*clamp(.53+.32*noise+.17*dot(lightDir,normalize(p+vec3(.001,.01,0.))),.08,1.);
  }
  if(optical<.003)discard;
  float forward=.19*pow(max(0.,dot(d,lightDir)),5.);
  vec3 light=mix(shade,tint,clamp(shine/optical+forward,0.,1.));
  float alpha=opacity*(1.-exp(-optical*.92));
  gl_FragColor=vec4(light,min(.84,alpha));
  #include <colorspace_fragment>
}`

export class WingCloud extends T.Mesh<T.BoxGeometry,T.ShaderMaterial>{
  private inv=new T.Quaternion()
  constructor(weather:Weather){
    const material=new T.ShaderMaterial({
      vertexShader:vertex,fragmentShader:fragment,transparent:true,side:T.BackSide,
      depthTest:false,depthWrite:false,toneMapped:false,
      uniforms:{billows:{value:weather.shape},sceneDepth:{value:null},clipRange:{value:new T.Vector2()},
        lightDir:{value:new T.Vector3()},
        station:{value:Array.from({length:4},()=>new T.Vector4())},
        bounds:{value:new T.Vector3()},strength:{value:new T.Vector4()},
        shade:{value:new T.Color()},tint:{value:new T.Color()},opacity:{value:1},
        clock:{value:0},drift:{value:0},steps:{value:10}}
    })
    super(new T.BoxGeometry(2,2,2),material)
    this.frustumCulled=false;this.visible=false
    this.layers.set(1);this.renderOrder=-2
  }
  prepare(a:Plane,t:number,cam:T.PerspectiveCamera,weather:Weather,depth:T.DepthTexture,
    quality:number,scale:number,enabled:boolean,sample?:ReturnType<Weather['sample']>){
    this.visible=false
    if(!enabled||quality===0||a.life<=0)return 0
    const distance=Math.hypot(cam.position.x-a.x,cam.position.y-a.y,cam.position.z-a.z)
    const blend=1-smooth(distance,62,107)
    if(blend<=0)return 0
    const local=sample??weather.sample(a)
    const {left,right,pulse,lift}=cloudStrength(a,local.humidity)
    if(Math.max(left,right,pulse)<=.004)return blend
    this.position.set(a.x,a.y,a.z)
    this.rotation.set(a.pitch,a.yaw,a.bank+a.spin,'YXZ')
    const u=this.material.uniforms,stations=wings[a.jet]
    for(let i=0;i<4;i++)u.station.value[i].fromArray(stations[Math.min(i,stations.length-1)])
    const size=stations.at(-1)![0]
    // Tighten the empty space when only wing-root fog is present.
    u.bounds.value.set(Math.max(7.35,size+.36),3.05+3.15*smooth(pulse,0,.05),9.5)
    u.lightDir.value.copy(sun).applyQuaternion(this.inv.copy(this.quaternion).invert())
    u.strength.value.set(left,right,pulse,lift)
    u.opacity.value=blend*(.96-.24*local.inside)
    u.steps.value=quality===2&&scale>=.85?16:scale>=.74?11:8
    u.clock.value=t
    u.drift.value=a.flowDistance*.00263
    u.sceneDepth.value=depth
    u.clipRange.value.set(cam.near,cam.far)
    const shade=weather.uniforms.cloudShade.value
    u.tint.value.copy(weather.uniforms.cloudTop.value).lerp(shade,.08+.44*local.shade)
    u.shade.value.copy(shade).lerp(u.tint.value,.287)
    this.visible=true
    return blend
  }
}
