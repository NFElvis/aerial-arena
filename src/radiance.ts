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
    lightVector:{value:sun.clone()},skyStrength:{value:1}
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
  vec3 surfaceTint=mix(vec3(.8),diffuseColor.rgb,metalnessFactor*.65);
  float rim=(.018+.073*metalnessFactor+.176*grazing)*polish;
  outgoingLight+=band*surfaceTint*rim;
  // Restrict the warm streak to sun-facing edges and bare alloy.
  float glint=pow(max(0.,dot(bounce,lightVector)),mix(36.,148.,polish));
  outgoingLight+=directTint*glint*polish*(.055+.24*metalnessFactor);
  #include <opaque_fragment>
`
// The skin takes a broad, world-facing reflection across the pressed
// shoulder panels. It is not an outline: both grazing angles and details
// smaller than several pixels lose this local response.
export const shoulderInputs=`
uniform vec4 shoulderStations;
`
export const shoulderLight=`
  float railU=clamp((panelPoint.z-shoulderStations.x)/
    max(.01,shoulderStations.y-shoulderStations.x),0.,1.);
  float rail=mix(shoulderStations.z,shoulderStations.w,railU);
  float railSpan=abs(panelPoint.x)-rail;
  float hullTop=smoothstep(.055,.31,panelPoint.y);
  float foreAft=smoothstep(-.48,.12,panelPoint.z-shoulderStations.x)*
    (1.-smoothstep(-.07,.66,panelPoint.z-shoulderStations.y));
  float panelFoot=length(fwidth(panelPoint));
  float resolved=1.-smoothstep(.11,.51,panelFoot);
  float fold=1.-smoothstep(.09,.49,abs(railSpan-.08));
  float seam=1.-smoothstep(.065,.30,abs(railSpan-.46));
  float skin=hullTop*foreAft*resolved;
  float middle=smoothstep(.12,.49,facing)*(1.-.36*smoothstep(.77,1.,facing));
  float opened=1.-smoothstep(.38,.88,roughnessFactor);
  // A local indirect-light exchange gives the cover a soft sky reflection
  // and the adjacent seam a little shelter, independent of pigment.
  vec3 reflector=band*mix(vec3(.82,.86,.92),surfaceTint,.48);
  outgoingLight+=reflector*skin*fold*middle*opened*.46;
  outgoingLight-=max(vec3(0.),reflectedLight.indirectDiffuse)*skin*seam*.24;
  #include <opaque_fragment>
`

// The deep keel and the tucked roots receive less indirect sky light than
// open panels. The broad reflected face still catches the local horizon;
// do not darken direct light, paint colours or the backed cockpit geometry.
export const bellyLight=`
  vec3 worldN=inverseTransformDirection(normal,viewMatrix);
  float sheltered=smoothstep(.14,.69,-panelPoint.y);
  float bx=abs(panelPoint.x);
  float bellyLength=smoothstep(-8.6,-3.1,panelPoint.z)*(1.-smoothstep(4.4,7.4,panelPoint.z));
  float chine=1.-smoothstep(.16,.88,abs(bx-1.34));
  float intake=smoothstep(-4.4,-3.0,panelPoint.z)*(1.-smoothstep(-.35,1.8,panelPoint.z));
  float recess=sheltered*bellyLength*(.12+.18*chine+.10*chine*intake);
  outgoingLight-=max(vec3(0.),reflectedLight.indirectDiffuse)*recess;
  vec3 grounded=bounceTint*(.57-.21*worldN.y)*skyStrength;
  float satin=1.-smoothstep(.24,.80,roughnessFactor);
  float sweep=.042+.082*pow(1.-facing,2.);
  outgoingLight+=sheltered*(band*.87+grounded*.13)*surfaceTint*satin*sweep;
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
  float haze=1.-smoothstep(.022,.203,abs(height-.060));
  float line=1.-smoothstep(.006,.037,abs(height-.016));
  vec3 film=min(vec3(1.),diffuseColor.rgb*5.1+.17);
  float crossDome=smoothstep(.13,.44,facing)*(1.-smoothstep(.78,.98,facing));
  float clearSky=smoothstep(-.038,.099,height);
  vec3 coat=mix(vec3(1.07,.84,.60),vec3(.76,.93,1.12),facing);
  vec3 inner=diffuseColor.rgb*(.25+edge*.33);
  vec3 reflected=band*coat*(.061+.62*edge+clearSky*crossDome*.176);
  vec3 sheen=film*directTint*(.10*haze+.20*line);
  outgoingLight=outgoingLight*.48+inner+reflected+sheen*skyStrength+directTint*gleam*1.43;
  diffuseColor.a=clamp(.300+.62*edge+.09*haze+dot(reflected,vec3(.21,.32,.12)),.30,.962);
  #include <opaque_fragment>
`
