import * as T from 'three'
import {sun,type Weather} from './weather.ts'
import type {Plane} from './core.ts'
import type {Arena} from './catalog.ts'

const presets:Record<Arena,number[]>={
  coast:[0x92c8fc,0x335c6b,0xffe3bb],canyon:[0x88b7dd,0xad6e4c,0xffc28b],
  fjord:[0x629adc,0x78a0b8,0xf2c1b8],city:[0x546fa2,0x403d57,0xfe9176],
  caldera:[0xb07a8d,0x603c38,0xffaa61],pillars:[0x9dc7d4,0x4e6352,0xffe2b3]
}
const n=96,tau=Math.PI*2
const directions=Array.from({length:n},(_,i)=>[Math.sin(tau*(i+.5)/n),-Math.cos(tau*(i+.5)/n)])
const radii=[28,53,83,117,155,197,242,290,342,398,458,524,595,674,760,850,955,1064,1180,1310,1460,1620,1820,2050,2310,2620,2960,3360,3820,4350,4950,5630,6440]

// A tiny angular skyline sampled from the baked terrain. The red channel
// stores the silhouette elevation and green stores sky cover in each
// direction. This supplements the filtered panorama without six scene draws.
export class Radiance{
  readonly data=new Uint8Array(n*4)
  readonly profile=new T.DataTexture(this.data,n,1)
  readonly uniforms={
    skyline:{value:this.profile},zenithTint:{value:new T.Color(0xb7d3e8)},
    bounceTint:{value:new T.Color(0x756f66)},directTint:{value:new T.Color(0xffdfb9)},
    lightVector:{value:sun.clone()},skyStrength:{value:1},fireSource:{value:new T.Vector4(0,0,0,0)}
  }
  direct=1
  openSky=1
  constructor(){
    this.profile.wrapS=T.RepeatWrapping
    this.profile.minFilter=this.profile.magFilter=T.LinearFilter
    for(let i=0;i<n;i++)this.data.set([123,75,0,255],4*i)
    this.profile.needsUpdate=true
    this.uniforms.lightVector.value.set(-10,15,-6).normalize()
  }
  update(a:Pick<Plane,'x'|'y'|'z'|'map'>,weather:Weather,heights:Float32Array,size:number,shade:number){
    const scale=size/24000,u=this.uniforms,colors=presets[a.map]
    u.zenithTint.value.setHex(colors[0]);u.bounceTint.value.setHex(colors[1])
    u.directTint.value.setHex(colors[2]);u.lightVector.value.copy(sun)
    const X=a.x*scale+size*.5-.5,Z=a.z*scale+size*.5-.5
    const sample=(x:number,z:number)=>{
      const i=Math.floor(x),j=Math.floor(z)
      if(i<0||j<0||i>=size-1||j>=size-1)return 0
      const p=j*size+i,f=x-i,g=z-j
      return (heights[p]*(1-f)+heights[p+1]*f)*(1-g)+(heights[p+size]*(1-f)+heights[p+size+1]*f)*g
    }
    let cover=0,visibility=1
    for(let i=0;i<n;i++){
      const [dx,dz]=directions[i]
      let slope=-a.y/14000
      for(const r of radii){
        const y=sample(X+dx*r*scale,Z+dz*r*scale)
        slope=Math.max(slope,(y-a.y)/r)
      }
      const edge=slope/Math.sqrt(1+slope*slope)
      this.data[4*i]=Math.round(127.5*(1+edge))
      this.data[4*i+1]=Math.round(255*weather.cover(a.x+dx*1440,a.z+dz*1440))
      cover+=Math.max(0,edge)
    }
    // Penumbra accounts for the cached terrain's cell width. Sample at
    // aircraft height, not at the floor of the valley underneath it.
    for(let r=22;r<7000;r+=Math.min(79,22+r*.038)){
      const dy=sample(X+sun.x*r*scale,Z+sun.z*r*scale)-(a.y+sun.y*r)
      const softness=16+.016*r
      visibility=Math.min(visibility,1-T.MathUtils.smoothstep(dy,-softness,softness))
      if(!visibility)break
    }
    this.direct=visibility*(1-.84*shade)
    this.openSky=1-cover/n
    u.skyStrength.value=(.54+.46*this.openSky)*(1-.32*shade)
    u.directTint.value.multiplyScalar(this.direct)
    this.profile.needsUpdate=true
  }
}

export const reflectionInputs=`
uniform sampler2D skyline;
uniform vec3 zenithTint,bounceTint,directTint,lightVector;
uniform float skyStrength;
uniform vec4 fireSource;
vec3 fireBounce(vec3 eye,vec3 n,vec3 r){
  if(fireSource.w<=0.)return vec3(0.);
  vec3 delta=(viewMatrix*vec4(fireSource.xyz,1.)).xyz+eye;
  float r2=dot(delta,delta);
  vec3 l=delta*inversesqrt(max(r2,.001));
  float diffuse=.14+.86*max(0.,dot(n,l));
  float specular=pow(max(0.,dot(l,r)),12.);
  float heat=fireSource.w*(1.-smoothstep(55.,240.,r2))/(1.+.13*r2);
  return heat*(diffuse*vec3(1.1,.194,.022)+specular*vec3(1.81,.67,.21));
}
vec3 environmentBand(vec3 r,float spread){
  float u=atan(r.x,-r.z)*.15915494;
  vec2 field=texture2D(skyline,vec2(u,.5)).rg;
  float edge=field.x*2.-1.;
  float sky=smoothstep(edge-spread,edge+spread,r.y);
  float h=clamp(r.y,0.,1.);
  float glint=pow(max(0.,dot(r,lightVector)),10.);
  vec3 air=mix(zenithTint*1.6+vec3(.28,.2,.16),zenithTint*.59,sqrt(h));
  air=mix(air,vec3(.85,.89,.9),field.y*(.48+.39*h));
  vec3 land=bounceTint*(.28+.65*max(0.,1.+r.y));
  return mix(land,air+directTint*glint,sky)*skyStrength;
}
`
export const enamelLight=`
  vec3 eyeN=normalize(vViewPosition);
  vec3 bounce=inverseTransformDirection(reflect(-eyeN,normal),viewMatrix);
  float facing=clamp(dot(eyeN,normal),0.,1.);
  float grazing=pow(1.-facing,4.);
  float polish=1.-smoothstep(.21,.84,roughnessFactor);
  vec3 band=environmentBand(bounce,.042+.42*roughnessFactor);
  // Powder coat has a muted broad highlight. Reserve the sharp sky strip
  // for machined edges, fasteners and unpainted exhaust leaves.
  vec3 surfaceTint=mix(vec3(.67),diffuseColor.rgb,metalnessFactor*.48);
  float rim=(.011+.115*metalnessFactor+.139*grazing)*polish;
  outgoingLight+=band*surfaceTint*rim;
  // Restrict the warm streak to sun-facing edges and bare alloy.
  float glint=pow(max(0.,dot(bounce,lightVector)),mix(36.,148.,polish));
  outgoingLight+=directTint*glint*polish*(.026+.33*metalnessFactor);
  outgoingLight+=fireBounce(vViewPosition,normal,reflect(-eyeN,normal));
  #include <opaque_fragment>
`
export const canopyLight=`
  vec3 eyeN=normalize(vViewPosition);
  vec3 bounce=inverseTransformDirection(reflect(-eyeN,normal),viewMatrix);
  float facing=clamp(abs(dot(eyeN,normal)),0.,1.);
  float edge=pow(1.-facing,3.);
  vec3 band=environmentBand(bounce,.028);
  float gleam=pow(max(0.,dot(bounce,lightVector)),840.);
  // A narrow reflected skyline crosses the curved dome, never a stripe
  // fixed to the camera. Only the canopy pays for this fine horizon sample.
  float ridge=texture2D(skyline,vec2(atan(bounce.x,-bounce.z)*.15915494,.5)).r*2.-1.;
  float height=bounce.y-ridge;
  float haze=1.-smoothstep(.012,.154,abs(height-.071));
  float line=1.-smoothstep(.004,.032,abs(height-.013));
  vec3 film=min(vec3(1.),diffuseColor.rgb*5.1+.17);
  vec3 coat=mix(vec3(1.08,.79,.5),vec3(.68,.91,1.07),facing);
  vec3 sheen=film*directTint*(.13*haze+.29*line);
  outgoingLight=outgoingLight*.38+diffuseColor.rgb*(.19+edge*.34)
    +band*coat*(.075+.76*edge)+sheen*skyStrength+directTint*gleam*1.52;
  outgoingLight+=fireBounce(vViewPosition,normal,reflect(-eyeN,normal))*.63;
  diffuseColor.a=clamp(.25+.695*edge+.105*haze+dot(outgoingLight,vec3(.22,.36,.11)),.265,.975);
  #include <opaque_fragment>
`
