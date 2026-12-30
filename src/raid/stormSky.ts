import {eclipseSky} from './stormEclipse.ts'

// R2 sky dome, water reflection and aerial perspective. All computations
// are in linear colour. The near cloud layer still uses Atmosphere's volume
// and its real scene depth, including terrain occlusion of the setting sun.
const shared=`
uniform vec4 raidWeather;
float rqFacing(vec3 ray) {
 return max(0.,dot(ray,sun));
}
vec3 rqHorizon(vec3 ray) {
 float dusk=raidWeather.y;
 float facing=rqFacing(ray);
 if(raidWeather.x>1.5){
   float storm=1.-abs(dusk*2.-1.);
   vec3 cold=mix(vec3(.124,.212,.35),vec3(.231,.096,.148),dusk);
   cold+=vec3(.012,.054,.134)*storm;
   vec3 afterglow=mix(vec3(1.13,.49,.116),vec3(.93,.112,.041),dusk);
   afterglow=mix(afterglow,vec3(.762,.311,.124),.56*storm);
   return mix(cold,afterglow,.096+.76*pow(facing,3.44))+
          vec3(.16,.056,.014)*pow(facing,25.);
 }
 vec3 grey=mix(vec3(.252,.359,.488),vec3(.103,.156,.285),dusk);
 vec3 peach=mix(vec3(.924,.435,.147),vec3(.836,.208,.078),dusk);
 return mix(grey,peach,pow(facing,4.15))+
     vec3(.21,.146,.035)*pow(facing,38.);
}
`

const dome=`
uniform sampler2D raidFork;
${eclipseSky}
vec3 rqSky(vec3 ray){
 if(raidWeather.x>1.5)return r3Sky(ray);
 float dusk=raidWeather.y;
 float beam=rqFacing(ray);
 float around=clamp(dot(normalize(ray.xz+vec2(.0001)),normalize(sun.xz)),0.,1.);
 float altitude=smoothstep(900.,4600.,cameraPosition.y);
 float elev=asin(clamp(ray.y,-1.,1.));
 vec2 axes=normalize(sun.xz);
 float angle=atan(ray.x*axes.y-ray.z*axes.x,dot(ray.xz,axes));
 float u=.628+angle*.159154943;
 // Compress only the far bank vertically. The panorama's existing
 // cumulus edges meet the physical solar disc at the lower elevation.
 float h=max(0.,elev+.012*altitude);
 float v=.444+.318*h+.103*(1.-exp(-12.5*h));
 vec3 base=textureLod(sky,vec2(u,v),.12).rgb;
 float seam=smoothstep(.44,.5,abs(fract(u)-.5));
 base=mix(base,textureLod(sky,vec2(1.-u,v),.12).rgb,.5*seam);
 float luma=dot(base,vec3(.3,.59,.11));
 float warm=pow(around,3.7);
 float halo=pow(beam,19.);
 float top=smoothstep(.04,.78,h);
 vec3 blue=mix(vec3(.024,.086,.174),vec3(.019,.028,.091),dusk);
 vec3 purple=mix(vec3(.068,.102,.171),vec3(.086,.062,.137),dusk);
 vec3 light=mix(vec3(1.,.727,.477),vec3(1.,.471,.225),dusk);
 vec3 horizon=rqHorizon(ray);
 vec3 skyAir=mix(horizon,blue,1.-exp(-h*5.3));
 float bank=smoothstep(.10,.67,luma+.27*base.r-.15*base.b);
 vec3 shadow=mix(purple,vec3(.205,.23,.33),luma);
 vec3 cloud=mix(shadow,mix(vec3(.74,.76,.84),light,warm*.89+.11),bank*bank);
 vec3 col=mix(skyAir+base*vec3(.16,.15,.12),cloud,clamp(bank*1.3,0.,1.));
 col+=light*(.36+.15*warm)*pow(max(0.,base.r-base.b),1.08);
 col*=mix(1.,.67,top*altitude);
 // Wind-sheared high clouds. Wrapping on the unit sphere avoids a seam
 // during camera cuts. A fixed gap lets the low sun graze the underside.
 vec2 axis=ray.xz*vec2(.87,1.04);
 vec2 dome=axis/(max(0.,ray.y)*.80+.64);
 vec2 front=dome*.79+vec2(-.00057,.00021)*tm+.0000025*cameraPosition.xz;
 float coarse=texture2D(noiseTex,front).r;
 vec2 swirl=front*2.74+vec2(.57,.69)+vec2(.065,-.087)*coarse;
 float lumps=texture2D(noiseTex,swirl).r;
 float grain=texture2D(noiseTex,swirl*3.46+vec2(-.12,.12)*lumps).r;
 float depth=.58*coarse+.29*lumps+.13*grain;
 float shelf=depth+.037*sin(8.*axis.x+axis.y*5.)-.04*warm;
 float gate=smoothstep(.063,.240,h)*smoothstep(.34,.615,shelf+.086*dusk);
 gate*=1.-.67*pow(beam,56.);
 float hollow=texture2D(noiseTex,front+.022*axes).r;
 float edge=clamp(2.85*(coarse-hollow)+.47*(grain-.4)+.25,0.,1.);
 vec3 rim=light*(.20+.8*warm)*edge*(1.-smoothstep(.35,.7,h));
 vec3 thick=mix(purple,blue,.55+.28*lumps)*(.70+.93*grain-.44*dusk)+rim*.53;
 vec3 under=vec3(.31,.137,.069)*exp(-abs(h-.09)*9.)*(.42+.58*warm);
 col=mix(col,thick+under,gate*.96);
 // Isolated lightning embedded at the base of the distant cloud bank.
 if(raidWeather.z>.001){
   vec2 dir=vec2(sin(raidWeather.w),cos(raidWeather.w));
   vec2 q=vec2(dot(ray.xz,vec2(dir.y,-dir.x)),elev-.096);
   float near=smoothstep(.90,.98,dot(ray.xz,dir));
   vec2 coord=q*vec2(4.3,4.8)+.5;
   float fork=texture2D(raidFork,clamp(coord,.0,1.)).a;
   float lightPool=exp(-45.*dot(q,q))*(.16+gate*.34)*(.38+depth);
   float bolt=fork*smoothstep(.003,.029,elev)*(1.-smoothstep(.148,.20,elev));
   col+=vec3(.57,.74,1.)*(lightPool+bolt*2.2)*near*raidWeather.z;
 }
 float dist=length(ray-sun);
 float disc=1.-smoothstep(.012,.0145,dist);
 vec3 gold=mix(vec3(1.,.71,.34),vec3(1.,.44,.17),dusk);
 float slit=.45+.55*grain;
 col+=gold*(.21*halo+.20*pow(beam,155.)+.69*pow(beam,2100.))*(1.-.68*gate);
 col+=vec3(1.32,1.10,.81)*disc;
 col+=gold*(.019+.044*slit)*exp(-abs(ray.y-sun.y)*95.)*halo;
 return mix(horizon,col,smoothstep(.0,.05,h));
}
`
// Inject only in the local RaidView material instances. The original shader
// remains present behind a uniform branch for old replays.
export function shapeSky(fs:string){
  return fs.replace('void main(){',shared+dome+'void main(){')
    .replace('vec3 d=normalize(v);',
      'vec3 d=normalize(v); if(raidWeather.x>.5){gl_FragColor=vec4(rqSky(d),1.);\n#include <colorspace_fragment>\nreturn;}')
}
export function shapeWater(fs:string){
  return fs.replace('float blocked=0.;',`
    if(raidWeather.x>.5){
      float beam=rqFacing(refl);
      float height=smoothstep(.025,.56,refl.y);
      vec3 overcast=mix(vec3(.071,.13,.228),vec3(.045,.068,.137),raidWeather.y);
      cloud=mix(rqHorizon(refl),overcast,height);
      cloud+=vec3(.116,.132,.148)*(.4+.6*wind)*smoothstep(.2,.85,refl.y);
      cloud+=mix(vec3(.49,.26,.077),vec3(.57,.196,.049),raidWeather.y)*pow(beam,47.);
      color*=mix(vec3(.82,.91,1.),vec3(.73,.77,.91),raidWeather.y);
      color+=vec3(.011,.014,.025);
      if(raidWeather.x>1.5){
        float dusk=raidWeather.y;
        vec3 glint=mix(vec3(1.,.532,.132),vec3(1.,.191,.036),dusk);
        float wake=pow(max(0.,dot(normalize(look.xz+vec2(.000001)),normalize(sun.xz))),46.);
        cloud*=mix(vec3(.65,.76,.91),vec3(.74,.45,.61),dusk);
        cloud+=glint*pow(beam,138.)*1.18;
        float glitter=smoothstep(.42,.735,pattern+.18*br.x+.25*wind);
        color=color*vec3(.48,.68,.85)+glint*wake*glitter*.29;
        float delta=atan(look.x,look.z)-raidWeather.w;
        float fork=mod(delta+1.0472,2.0944)-1.0472;
        cloud+=vec3(.36,.54,1.)*exp(-90.*fork*fork)*raidWeather.z*glitter;
      }
    }
    float blocked=0.;`)
   .replace('color+=vec3(1.,.81,.56)*(1.56*glare/(.99+glare))*(1.-blocked*.94);',`
    vec3 sunColor=raidWeather.x>.5?mix(vec3(1.,.68,.31),vec3(1.,.44,.18),raidWeather.y):vec3(1.,.81,.56);
    color+=sunColor*(1.56*glare/(.99+glare))*(1.-blocked*.94);`)
   .replace('if(overhead<.5) distant=mix(distant,horizonColor(look),',
     'if(overhead<.5) distant=mix(distant,raidWeather.x>.5?rqHorizon(look):horizonColor(look),')
}
export function shapeLand(fs:string){
  return fs.replace('vec3 haze(vec3 color,vec3 d){',shared+'vec3 haze(vec3 color,vec3 d){')
    .replace('return mix(color,fog,1.-(1.-veil)*exp(-pow(path,1.38)));',`
 if(raidWeather.x>.5){
   float dusk=raidWeather.y;
   fog=mix(vec3(.097,.159,.255),rqHorizon(normalize(d)),.49+.30*smoothstep(1700.,8400.,l));
   float hue=smoothstep(.04,.53,dot(color,vec3(.24,.57,.19)));
   color=color*mix(vec3(.78,.88,1.13),vec3(1.25,.94,.72),hue)+vec3(.011,.014,.019);
   color*=mix(vec3(1.),vec3(.81,.84,.98),dusk);
   if(raidWeather.x>1.5){
     float farBank=smoothstep(300.,6500.,l);
     vec3 toward=normalize(d);
     float rim=pow(rqFacing(toward),6.);
     vec3 night=mix(vec3(.036,.083,.165),vec3(.068,.037,.095),dusk);
     fog=mix(night,rqHorizon(toward),.126+.76*farBank);
     color*=mix(vec3(.83,.91,1.06),vec3(1.13,.646,.474),hue*.58+rim*.34);
     color+=night*.147;
     veil*=.54;
   }
   path*=1.06;
 }
 return mix(color,fog,1.-(1.-veil)*exp(-pow(path,1.38)));`)
}
