import {fjordRock,fjordWater} from './realismFjord.ts'
import {cityFoothills,cityWater} from './realismCity.ts'
// These snippets share the procedural detail textures of the original coast.
// Lighting and terrain profiles are selected together with the simulation map.
export const climate=`
uniform int biome;
uniform float tm;
const int COAST=0,CANYON=1,FJORD=2,CITY=3,CALDERA=4,PILLARS=5;
vec3 horizonColor(vec3 ray) {
 float beam=pow(max(dot(ray,normalize(vec3(.55,.08,-.79))),0.),6.);
 if(biome==CANYON)return mix(vec3(.74,.39,.19),vec3(1.12,.81,.43),beam);
 if(biome==FJORD)return mix(vec3(.176,.294,.413),vec3(.69,.525,.465),beam);
 if(biome==CITY)return mix(vec3(.139,.16,.245),vec3(.877,.34,.159),beam*.85);
 if(biome==CALDERA)return mix(vec3(.39,.18,.166),vec3(1.,.337,.078),beam);
 if(biome==PILLARS)return mix(vec3(.36,.526,.57),vec3(1.02,.84,.566),beam);
 return mix(vec3(.377,.556,.725),vec3(.97,.702,.444),beam*.81);
}
`
export const atmosphere=`
  float lum=dot(col,vec3(.28,.61,.11));
  float high=smoothstep(.01,.61,d.y);
  if(biome==PILLARS){
    col=mix(col*vec3(.89,.93,.88),vec3(.165,.345,.455),.21+.08*high);
    col+=vec3(.24,.14,.046)*smoothstep(.4,.89,lum);
  }else if(biome==CANYON){
    col=mix(vec3(.57,.263,.112),vec3(.034,.14,.23),high)*.68+col*vec3(1.33,.847,.46);
    col+=vec3(.69,.235,.037)*pow(clamp(lum,0.,1.),4.);
  }else if(biome==FJORD){
    col=col*vec3(.122,.195,.255)+mix(vec3(.14,.169,.232),vec3(.009,.028,.062),high);
    float x=d.x-.43*d.z;
    float arc=.32+.134*sin(x*4.+tm*.103)+.05*sin(11.*x+.6*sin(tm*.21))+.017*sin(x*41.-tm*.21);
    float streak=.38+.19*sin(x*53.+tm*.62)+.17*sin(x*81.+tm*.4)+.22*sin(x*148.+tm*.19);
    float a=d.y-arc;
    float ribbon=smoothstep(-.04,.018,a)*(1.-smoothstep(.012,.34,a))*
       (.27+.78*streak)*smoothstep(.05,.35,d.y);
    col+=mix(vec3(.042,.295,.221),vec3(.128,.103,.242),smoothstep(.02,.25,a))*ribbon;
    col+=vec3(.026,.091,.081)*exp(-abs(a+.062)*18.)*(.34+streak*.26);
  }else if(biome==CITY){
    col=mix(vec3(.122,.135,.222),vec3(.005,.022,.069),high)+col*vec3(.135,.127,.167);
    col+=vec3(.75,.238,.117)*pow(max(lum,0.),2.6)*(1.-high);
  }else if(biome==CALDERA){
    col=vec3(.055,.013,.024)+col*vec3(.64,.194,.108)+vec3(.035,.021,.05)*high;
    col+=vec3(1.05,.246,.028)*pow(max(lum,0.),3.)*(1.-high*.72);
  }
  if(biome==CITY||biome==FJORD){
    vec3 cell=floor(d*453.);
    float seed=fract(sin(dot(cell,vec3(37.4,95.71,18.27)))*1756.91);
    float star=max(0.,1.-length(fract(d*453.)-.5)*2.);
    col+=vec3(.88,.94,1.)*star*smoothstep(.995,1.,seed)*high;
  }
`
export const landscapePaint=`
  if(biome==PILLARS){
    vec2 rockPlane=vec2(v.x+.67*v.z+.8*grain.r,v.y);
    float weathering=texture2D(noiseTex,rockPlane*vec2(.00192,.00079)+.027*b.r).r;
    float flute=texture2D(noiseTex,rockPlane*vec2(.0046,.00034)).r;
    float joint=texture2D(noiseTex,rockPlane*vec2(.022,.00112)+.068*flute).r;
    float horizon=v.y+v.x*.023+v.z*.009+5.4*b.r+1.6*c.r;
    float bands=.83+.12*sin(horizon*.22)+.07*sin(horizon*.58)+.24*(strata-.41);
    float stains=smoothstep(.36,.7,flute+.36*(joint-.48));
    float ledge=smoothstep(.12,.43,norm.y+.55*(weathering-.46)+.23*(r-.45)+.24*(grain.r-.45));
    vec3 bark=mix(vec3(.078,.094,.095),vec3(.43,.341,.249),stains);
    bark*=clamp(vec3(.42)+rock*2.28,vec3(.35),vec3(1.47))*bands;
    bark*=.31+.55*joint+.42*grain.r+.38*weathering;
    float damp=smoothstep(.48,.76,joint*.5+fleck*.5)*smoothstep(.24,.71,stains);
    bark=mix(bark,vec3(.043,.073,.033)*(.47+grain.r),damp*.77);
    vec3 moss=soil*mix(vec3(.34,.69,.52),vec3(1.31,1.43,.84),smoothstep(.2,.72,grit.r));
    col=mix(bark,moss*vec3(.76,1.04,.73),ledge);
    col*=vec3(.33,.485,.584)*(.57+.45*norm.y)+vec3(2.87,2.28,1.45)*sunlit*(.15+.85*vis);
    col*=.76+.33*grain.r+.19*joint;
  }else if(biome==CANYON){
    // Bedding planes follow the same regional dip across adjacent cliffs.
    float level=v.y+9.*a.r+3.*b.r+.015*v.x+.008*v.z;
    float band=.82+.13*sin(level*.124)+.07*sin(level*.54)+.36*(strata-.48);
    float grooves=texture2D(noiseTex,vec2(.005*v.x+.006*v.z+.013*grain.r,v.y*.00081)).r;
    float edge=smoothstep(.49,.89,norm.y+.32*(b.r-.5));
    vec3 clay=mix(vec3(.79,.54,.49),vec3(1.67,1.10,.76),smoothstep(.18,.72,grooves));
    col=mix(rock*clay*band,soil*vec3(1.19,.92,.75),edge);
    col*=vec3(.36,.35,.44)*(.70+.30*norm.y)+vec3(1.93,1.53,1.13)*sunlit*(.10+.90*vis);
    col*=.77+.40*smoothstep(.24,.70,fleck)+.12*(chips.g-.5);
  }else if(biome==FJORD){
    ${fjordRock}
  }else if(biome==CITY){
    ${cityFoothills}
  }else if(biome==CALDERA){
    float ash=(.42+.51*strata+.36*grain.r+.22*c.g)*(.65+.41*smoothstep(.002,.074,crack)+.97*(grit.g-.46));
    col=mix(vec3(.013,.01,.016),vec3(.136,.087,.084),r);
    col*=clamp(.57+rock*2.97,vec3(.48),vec3(1.64));
    col*=ash*(vec3(.21,.22,.31)+vec3(2.38,1.02,.49)*sunlit*(.29+.71*vis));
    vec2 delta=(v.xz-vec2(1710.,-1060.))/vec2(2040.,2310.);
    vec2 second=(v.xz-vec2(-2270.,1640.))/vec2(1890.,1820.);
    vec2 third=(v.xz-vec2(3100.,3710.))/vec2(2020.,1500.);
    vec2 fourth=(v.xz-vec2(-2730.,-3600.))/vec2(1490.,1820.);
    if(length(second)<length(delta))delta=second;
    if(length(third)<length(delta))delta=third;
    if(length(fourth)<length(delta))delta=fourth;
    float radial=length(delta);
    float vent=1.-smoothstep(.128,.224,radial+(r-.5)*.059);
    float channel=abs(sin(atan(delta.y,delta.x)*6.+.81*sin(radial*10.)+2.67*a.r+.52*b.r));
    float rivers=(1.-smoothstep(.055,.177,channel))*(1.-smoothstep(.23,.82,radial));
    float lava=clamp(vent+rivers+.28*(1.-smoothstep(.15,.4,channel))*(1.-smoothstep(.22,.79,radial)),0.,1.);
    float magma=.81+.16*sin(tm*1.32+v.y*.091+5.7*c.r)+.26*r;
    col+=vec3(1.72,.194,.009)*lava*magma*(.5+b.r);
    col+=vec3(1.,.59,.098)*vent*smoothstep(.34,.82,grain.r)*magma;
    col+=vec3(.36,.038,.008)*(1.-smoothstep(.12,.46,radial));
  }
`
export const waterPaint=`
 if(biome==FJORD){
   ${fjordWater}
 }else if(biome==CITY){
   ${cityWater}
 }else if(biome==CALDERA){
   color*=vec3(.43,.208,.225);
   color+=vec3(.112,.02,.007)*fres+vec3(.115,.026,.005)*shade*glare;
 }
`
