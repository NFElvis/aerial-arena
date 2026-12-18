import type {Radiance} from './radiance.ts'
import {creekPaint} from './river.ts'
import {forestPaint,forestVertex} from './groves.ts'
import {peakSteps} from './pillars.ts'
import * as T from 'three'
import {seaVertex,seaGrid,chopField,CoastReflection,channel} from './littoral.ts'
import {scenery} from './scenery.ts'
import {realismRock,rockFloor} from './realismRock.ts'
import {settlement} from './realismSettlement.ts'

import {arenaIds,type Arena} from './catalog.ts'
import {climate,atmosphere,polarLights,waterPaint,landscapePaint} from './palettes.ts'
import {landscapes,hill,noise,crossing} from './terrain.ts'
import {landmarks} from './landmarks.ts'
import {shoreline} from './coast.ts'
import {waterUniforms,waterline,waterShadows,waterLand,waterStoneNormal,waterStone,waterBed,waterSurf} from './realismWater.ts'
import type {Match} from './core.ts'
import {skyTexture} from './sky.ts'
import {jetIds} from './fleet.ts'
import {iconPaths} from './planform.ts'
import {Weather,cloudField,sun as SUN} from './weather.ts'
function random(seed:number){return ()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296}
function detail() {
  const n=512,data=new Uint8Array(n*n*4),rng=random(71)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    let f=0, w=.49
    for(let size=8;size<=256;size*=2){
      const x=i/n*size, y=j/n*size
      const tx=i/n,ty=j/n
      f+=w*((noise(x,y)*(1-tx)+noise(x-size,y)*tx)*(1-ty)+(noise(x,y-size)*(1-tx)+noise(x-size,y-size)*tx)*ty);w*=.55
    }
    const p=(j*n+i)*4
    data[p]=Math.min(255,f*239);data[p+1]=rng()*255;data[p+2]=rng()*255;data[p+3]=255
  }
  const tex=new T.DataTexture(data,n,n,T.RGBAFormat)
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
}
function shadowAtlas(){
  const c=document.createElement('canvas')
  c.width=256*jetIds.length;c.height=256
  const ctx=c.getContext('2d')!
  ctx.fillStyle='#fff'
  for(const [i,id] of jetIds.entries()){
    ctx.setTransform(8,0,0,8,128+256*i,128)
    for(const part of Object.values(iconPaths(id)))ctx.fill(new Path2D(part))
  }
  const tex=new T.CanvasTexture(c)
  tex.flipY=false
  return tex
}
const common=climate+cloudField+`
uniform sampler2D noiseTex;
uniform float overhead;
uniform sampler2D shelf;
uniform sampler2D swFacies;
uniform vec3 sun;
varying vec3 v;
uniform vec4 fly0,fly1;
uniform vec4 bridge;
uniform sampler2D profiles;
uniform vec4 axis0,axis1;
uniform float modelCount;
// Project local wing axes onto the ground using the sun direction.
float footprint(vec4 jet,vec4 basis){
 float dh=jet.y-v.y;
 if(dh<0.||dh>210.)return 0.;
 vec2 delta=v.xz-jet.xz+sun.xz*dh/sun.y;
 if(dot(delta,delta)>2600.)return 0.;
 vec2 p=vec2(dot(basis.xy,delta),dot(basis.zw,delta));
 if(max(abs(p.x),abs(p.y))>15.8)return 0.;
 vec2 uv=p/32.+.5;
 uv.x=(uv.x+jet.w)/modelCount;
 float alpha=textureLod(profiles,uv,min(5.,log2(2.+.16*dh))).a;
 return alpha*(1.-smoothstep(70.,210.,dh));
}
vec3 shadows(){
 float f=max(footprint(fly0,axis0),footprint(fly1,axis1));
 float dh=bridge.y-v.y;
 ${waterShadows}
 return mix(vec3(1.),vec3(.31,.46,.60),f);
}
vec3 haze(vec3 color,vec3 d){
 float l=overhead>.5 ? 1750.+length(d.xz)*.105 : length(d);
 float a=overhead>.5 ? 0. : max(dot(d/l,sun),0.);
 vec3 fog=mix(vec3(.29,.53,.81),vec3(1.,.74,.52),pow(a,7.));
 if(biome!=COAST)fog=horizonColor(normalize(d));
 float density=biome==CANYON?.000115:biome==CITY?.000103:biome==CALDERA?.000092:.000087;
 // Approximate integrated optical depth through lower and upper air.
 float height=max(0.,(cameraPosition.y+v.y)*.5);
 float lower=exp(-height*.00084);
 float path=l*density*mix(.51+.53*lower,1.,overhead);
 float glare=pow(a,32.)*smoothstep(320.,5400.,l);
 float shade=overhead>.5?0.:sunMask(v,sun);
 color*=mix(vec3(1.),vec3(.46,.56,.70),shade*.88);
 fog=mix(horizonColor(normalize(d)),fog,.55)+cloudTop*(.13*glare);
 float veil=(1.-overhead)*lower*smoothstep(320.,4200.,l)*(.094+.097*a);
 if(biome==CITY){
   // Retain the evening backlight on the horizon but give the near
   // city's dark roofs and hillside lanterns room to separate.
   float nearBay=1.-smoothstep(2500.,7600.,l);
   veil*=1.-.79*nearBay;
   path*=1.-.26*nearBay;
 }
 if(biome==CANYON&&overhead<.5){
   // Fine airborne sand collects above the wash and drifts across the
   // foot of the mesas. Thin, fast veils leave the near field clear.
   vec2 dustUV=(v.xz-drift)*vec2(.000185,.00064);
   float wind=texture2D(noiseTex,dustUV).r;
   float billow=texture2D(noiseTex,dustUV*2.44+wind*.073).r;
   float ridge=54.+145.*(wind-.42)+53.*(billow-.5);
   float suspended=exp(-abs(v.y-ridge)*.011)*(1.-smoothstep(380.,1510.,height));
   float dust=smoothstep(126.,1340.,l)*suspended*smoothstep(.28,.72,wind+.17*(billow-.48));
   vec3 sand=mix(vec3(.537,.23,.1),vec3(1.21,.712,.283),.21+.66*pow(a,3.));
   color=mix(color,sand,dust*(.17+.11*a));
   path*=.91;
 }
 if(biome==PILLARS&&overhead<.5){
   // Project points along the visible ray back to the same shadow field
   // that lights the river. The shafts turn with the valley, not the HUD.
   vec3 p=cameraPosition+.22*d,q=cameraPosition+.50*d,r=cameraPosition+.78*d;
   vec2 plane=sun.xz/sun.y;
   float shafts=.29*textureLod(shelf,(p.xz-plane*p.y)/24000.+.5,1.55).g+
                .42*textureLod(shelf,(q.xz-plane*q.y)/24000.+.5,1.82).g+
                .29*textureLod(shelf,(r.xz-plane*r.y)/24000.+.5,2.07).g;
   vec2 bankUV=(v.xz-drift)*vec2(.00019,.00036);
   float fogBank=texture2D(noiseTex,bankUV).r;
   float folds=texture2D(noiseTex,bankUV*3.17+fogBank*.083).r;
   float heightBand=247.+317.*(fogBank-.48)+115.*(folds-.5);
   float layerFog=exp(-abs(v.y-heightBand)*.0061);
   float scatter=smoothstep(130.,760.,l)*(.42+.27*lower+layerFog*(.65+1.7*fogBank));
   float milk=1.-exp(-l*.000151*scatter);
   fog=mix(vec3(.225,.481,.485),vec3(.98,.796,.436),pow(a,4.));
   fog*=.83+.33*shafts;
   color=mix(color,fog,milk);
   color+=vec3(.13,.099,.046)*shafts*min(1.,milk*1.85)*(.1+.9*a*a);
   path*=.494;
   veil*=.54;
 }
 return mix(color,fog,1.-(1.-veil)*exp(-pow(path,1.38)));
}
`
const terrainVS=`
varying vec3 v,n;
void main(){
 v=position;
 n=normal;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const landVS=`
varying vec3 v,n;
attribute vec2 levels;
uniform vec2 transition;
void main(){
 v=position;
 v.y=mix(mix(position.y,levels.x,transition.x),levels.y,transition.y);
 n=normal;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
}`
const terrainFS=common+`
varying vec3 n;
uniform sampler2D grove,cliffTex,groundTex;
void main(){
 vec3 norm=normalize(n);
 vec2 uv=v.xz+v.y*vec2(.44,.31);
 vec3 a=texture2D(noiseTex,uv*.00068).rgb;
 vec3 b=texture2D(noiseTex,uv*.0023).rgb;
 vec3 c=texture2D(noiseTex,uv*.013).rgb;
 float r=a.r*.55+b.r*.3+c.r*.15;
 vec3 grit=texture2D(noiseTex,uv*.00074+v.y*.00033).rgb;
 float canopy=texture2D(noiseTex,v.xz*.00034).g;
 float incline=norm.y+(r-.5)*.66+.14*(canopy-.5);
 float strata=texture2D(noiseTex,vec2(dot(v.xz,vec2(.0006,.0007)),v.y*.004+.19*b.r)).r;
 float fleck=texture2D(noiseTex,uv*.00347+vec2(.12,-.34)).r;
 vec3 grain=texture2D(noiseTex,vec2(.84*v.x+.53*v.z,v.y+.21*v.z)*.0049).rgb;
 vec3 chips=texture2D(noiseTex,uv*.026).rgb;
 float crack=abs(grain.r-.43+.14*(chips.r-.5));
 // Project the cliff along two vertical planes. Warp only at long
 // wavelengths, keeping the fine sedimentary seams intact.
 vec2 bend=vec2(24.*(a.r-.5)+6.*b.r,8.*(grit.r-.44)+2.*b.r);
 vec2 rockUV=vec2(v.z,v.y)+bend;
 vec2 sideUV=vec2(v.x,v.y)+bend*vec2(-1.,1.);
 vec2 weight=norm.xz*norm.xz;
 weight*=weight;
 float axis=(weight.y+.002)/(weight.x+weight.y+.004);
 vec3 rock=mix(texture2D(cliffTex,rockUV/128.).rgb,texture2D(cliffTex,sideUV/128.+.37).rgb,axis);
 vec3 farRock=texture2D(cliffTex,vec2(v.x*.73+v.z*.61,v.y)/352.+bend*.003).rgb;
 rock=mix(rock,farRock,.13+.56*smoothstep(145.,1750.,distance(v,cameraPosition)));
 rock*=clamp(.46+.58*strata+.52*b.r+.34*(chips.g-.5)+.3*(grain.r-.48),.34,1.60);
 vec2 soilUV=v.xz+vec2(a.r,b.r)*27.+vec2(2.,-4.)*grain.r;
 vec3 soil=texture2D(groundTex,soilUV/(biome==CANYON?104.:238.)).rgb;
 vec3 green=soil*mix(vec3(.62,.97,.75),vec3(1.75,1.86,.90),smoothstep(.21,.78,r));
 float trees=smoothstep(.42,.76,incline+.44*(grain.r-.5))*smoothstep(6.,24.,v.y);
 vec3 col=mix(rock,green,trees);
 float beach=(1.-smoothstep(2.,8.+r*10.,v.y))*smoothstep(.43,.91,incline);
 vec3 sand=vec3(.48,.36,.23)*(.50+b.r*.6+.36*grain.r+.29*chips.g);
 col=mix(col,sand,beach);
 // Recover a stable world-space slope from the sampled rock and soil.
 // The change in projected pixel footprint attenuates tiny details at range.
 float fine=dot(mix(rock,soil,trees),vec3(.25,.61,.14))+.13*grain.r;
 vec3 vx=dFdx(v),vy=dFdy(v),tx=cross(vy,norm),ty=cross(norm,vx);
 float det=dot(vx,tx);
 float reach=1.-smoothstep(290.,1650.,distance(v,cameraPosition));
 vec3 gradient=(tx*dFdx(fine)+ty*dFdy(fine))*sign(det)/max(.0001,abs(det));
 vec3 shaped=normalize(norm-clamp(gradient,vec3(-.23),vec3(.23))*(.78-.26*trees)*reach);
 float sunlit=max(0.,dot(normalize(shaped+.093*(c-vec3(.5))+.07*(grain.gbr-.5)),sun));
 vec3 relief=texture2D(shelf,v.xz/24000.+.5).rgb;
 float vis=relief.g;
 col*=vec3(.24,.37,.53)*(.67+.46*norm.y)+vec3(2.55,2.05,1.39)*sunlit*(.09+.91*vis);
 ${waterLand}
 else {
   ${landscapePaint}
 }
 float recess=1.-smoothstep(.07,.34,fine);
 col*=(1.-relief.b*.51)*(1.-recess*.17*reach);
 col+=vec3(.024,.042,.054)*(1.-vis)*(.29+.71*norm.y);
 float contact=biome==COAST?texture2D(grove,v.xz/vec2(4096.,6144.)+.5).r:0.;
 gl_FragColor=vec4(haze(col*shadows()*(1.-.65*contact),v-cameraPosition),1.);
 #include <colorspace_fragment>
}`
const stoneVS=`
uniform int biome;
varying vec3 v,n,tint;
void main(){
 v=(instanceMatrix*vec4(position,1.)).xyz;
 n=normalize(mat3(instanceMatrix)*normal);
 ${waterStoneNormal}
 tint=instanceColor*(.58+.55*smoothstep(-.4,.7,position.y));
 gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
}`
const stoneFS=common+`
varying vec3 n,tint;
void main(){
 vec2 uv=vec2(v.x+.43*v.z,v.y+.71*v.z);
 vec3 grains=texture2D(noiseTex,uv*.025).rgb;
 float veins=texture2D(noiseTex,uv*.008+grains.r*.018).r;
 float rough=texture2D(noiseTex,v.xz*.121).g;
 vec3 normalRock=normalize(n+grains.brg*.54-.27);
 float sunlit=max(dot(normalRock,sun),0.);
 float vis=texture2D(shelf,v.xz/24000.+.5).g;
 float light=(.2+1.43*veins+.53*(grains.g-.5)+.53*(rough-.5))*smoothstep(.04,.32,veins);
 vec3 col=tint*(vec3(.18,.3,.38)+vec3(1.85,1.55,1.15)*sunlit*(vis*.86+.14))*light;
 if(biome==CANYON){
   col=tint*(vec3(.32,.33,.37)+vec3(1.65,1.34,1.)*sunlit*(.12+.88*vis))*(.44+.58*light);
   col=mix(col,vec3(.39,.19,.09)*(.38+.49*vis),.28*(1.-smoothstep(.06,.84,v.y)));
 }else{
   col*=.59+.41*smoothstep(.45,3.,v.y);
   col=mix(col,vec3(.43,.64,.66),.54*(1.-smoothstep(.06,.98,v.y))*grains.r);
 }
 ${waterStone}
 gl_FragColor=vec4(haze(col,v-cameraPosition),1.);
 #include <colorspace_fragment>
}`

// Dry wash: a broad meander, narrow interlacing gravel bars and sediment
// fans entering from the bases of the slopes. This pass runs only on sand.
const washFS=common+`
uniform sampler2D groundTex;
void main(){
 vec3 d=v-cameraPosition;
 vec3 field=texture2D(shelf,v.xz/24000.+.5).rgb;
 vec3 broad=texture2D(noiseTex,v.xz*vec2(.00062,.00034)).rgb;
 float bed=340.*sin(.00082*v.z+.30)+68.*sin(.0027*v.z+1.5);
 vec2 bank=vec2(v.x-bed,v.z);
 float fold=texture2D(noiseTex,bank*vec2(.00101,.00092)).r;
 float silt=texture2D(noiseTex,v.xz*.0033).r;
 float bend=bank.x+390.*(broad.r-.5)+69.*(fold-.5);
 float stream=abs(bend);
 float bars=texture2D(noiseTex,vec2(bend*.0034,v.z*.00059)+fold*.068).r;
 float gravel=1.-smoothstep(41.,194.,stream+84.*(silt-.5));
 float runnel=abs(bend+71.*sin(v.z*.005+fold*3.)+22.*silt);
 float braid=abs(bend-66.*sin(v.z*.007+fold*2.)+15.*bars);
 float watercourse=min(runnel,braid*1.36);
 float bankLine=1.-smoothstep(2.,11.,abs(watercourse-23.)+6.*(silt-.49));
 float split=1.-smoothstep(.04,.13,abs(bars-.50));
 vec2 q=v.xz+vec2(broad.r,fold)*22.+vec2(-2.,1.7)*silt;
 vec3 bedrock=texture2D(groundTex,q/139.).rgb;
 vec3 pebbles=texture2D(groundTex,mat2(.67,-.74,.74,.67)*q/41.).rgb;
 vec3 fine=texture2D(noiseTex,v.xz*.023).rgb;
 float fan=smoothstep(.69,1.,field.r+.18*(bars-.5));
 vec3 stones=mix(bedrock,pebbles,.27+.32*gravel+.2*fan);
 vec3 sand=mix(vec3(.40,.188,.080),vec3(.73,.46,.26),smoothstep(.20,.74,broad.r));
 float edge=smoothstep(.17,.65,bars+.38*(fine.r-.52));
 vec3 grit=texture2D(groundTex,(v.xz+vec2(fold,silt)*2.2)/15.).rgb;
 stones*=mix(vec3(1.),vec3(.42)+1.85*grit,.51*(1.-smoothstep(60.,430.,length(d))));
 vec3 col=mix(sand,stones*vec3(1.35,1.08,.90),.29+.35*edge+.19*gravel+.16*fan);
 col*=1.-gravel*(.155+.19*split)-.14*fan;
 col*=1.-.33*(1.-smoothstep(4.,32.,watercourse))+.18*bankLine;
 col*=.89+.24*smoothstep(.19,.65,fine.r)+.18*(pebbles.r-.35);
 col*=clamp(.38+.54*silt+.51*fold+.24*fine.r+.22*(fine.g-.4),.42,1.31);
 col*=mix(vec3(.39,.36,.45),vec3(1.06,.86,.73),field.g)*(1.-field.b*.67);
 gl_FragColor=vec4(haze(col*shadows(),d),1.);
 #include <colorspace_fragment>
}`
const waterFS=common+`
varying vec2 slope;
uniform sampler2D sky,mirror,chop;
uniform float mirrorWeight;
uniform vec2 viewSize;
${polarLights}
void main(){

 vec3 d=v-cameraPosition;
 vec3 look=overhead>.5 ? vec3(0.,-1.,0.) : normalize(d);
 vec2 uv=v.xz*vec2(.002,.0045);
 float f=texture2D(noiseTex,uv*.09).r;
 vec4 shelfInfo=texture2D(shelf,v.xz/24000.+.5);
 float depth=shelfInfo.r;
 float shoal=smoothstep(.025,.91,depth+f*.16-.07);
 float shade=shelfInfo.g;
 float dist=length(d);
 float pattern=texture2D(noiseTex,v.xz*.00143).r;
 vec2 br=texture2D(noiseTex,uv*.09+vec2(.003,-.001)*tm).gb-.5;
 // Two different wavelengths travel at different speeds. World anchoring
 // and filtered slope maps keep the highlights stable while banking.
 // Warp the short ripples in the long wind field. Cross-swell only
 // contributes when resolved, so bright crests stay stable at range.
 vec2 squall=texture2D(noiseTex,v.xz*.00031-tm*vec2(.0014,.00061)).rg;
 float wind=smoothstep(.16,.76,.6*squall.x+.4*pattern);
 vec2 current=v.xz+vec2(12.*f-7.*pattern,-9.*pattern+13.*squall.x);
 vec3 swell=texture2D(chop,(current-tm*vec2(3.31,1.81))/95.).rgb-.5;
 vec3 cap=texture2D(chop,mat2(.81,.59,-.59,.81)*(v.xz-tm*vec2(1.76,.48))/26.1).rgb-.5;
 vec3 crossSea=texture2D(chop,mat2(.932,-.362,.362,.932)*(current-tm*vec2(4.6,2.55))/179.3).rgb-.5;
 vec2 ripple=swell.xy*.68+mat2(.81,-.59,.59,.81)*cap.xy*.57+crossSea.xy*.47;
 ripple*=.60+.61*wind;
 float calm=biome==CITY?.53:biome==FJORD?.69:1.;
 vec3 farWind=texture2D(chop,(current-tm*vec2(6.5,4.1))/475.).rgb-.5;
 float remote=smoothstep(85.,480.,dist)*(1.-overhead);
 vec2 tilt=-slope-calm*(ripple*.385+br*.038+farWind.xy*(.124+.165*remote));
 vec3 N=normalize(vec3(tilt.x,1.,tilt.y));
 vec3 h=normalize(sun-look);
 float shine=max(dot(N,h),0.);
 float fres=.021+.979*pow(1.-clamp(dot(-look,N),0.,1.),5.);
 vec3 color=mix(vec3(.002,.023,.052),vec3(.006,.097,.143),f*f);
 vec3 shallows=mix(vec3(.006,.165,.185),vec3(.088,.362,.293),shoal);
 color=mix(color,shallows*(.61+.6*f)*(.63+.74*pattern),shoal);
 if(shoal>.025){
   float bed=texture2D(noiseTex,v.xz*.0043+.025*tilt).r;
   float caustic=1.-smoothstep(.018,.13,abs(swell.z+cap.z*.54-crossSea.z));
   color*=1.+shoal*(.56*(bed-.48)+.18*caustic*shade);
 }
 ${waterBed}
 vec3 refl=reflect(look,N);
 float x=atan(refl.x,-refl.z)*.15915494+.542;
 float y=.454+asin(clamp(refl.y,0.,1.))*.346;
 vec3 cloud=textureLod(sky,vec2(x,y),4.15).rgb;
 if(overhead<.5&&refl.y>.065){
   float height=layer.x+.31*layer.y;
   float reflected=coverAt(v.xz+refl.xz*(height/refl.y));
   cloud=mix(cloud,mix(cloudShade,cloudTop,.36+.24*shine),reflected*.63);
 }
 float blocked=0.;
 if(mirrorWeight>0.){
   vec2 shift=(mat3(viewMatrix)*vec3(tilt.x,-dot(look.xz,tilt)*2.,tilt.y)).xy;
   vec2 coord=gl_FragCoord.xy/viewSize+shift*vec2(viewSize.y/viewSize.x,1.)*(biome==CITY?.219:.31);
   vec4 shore=texture2D(mirror,coord);
   if(biome==CITY){
     // Wind shears taller reflections into short, uneven fragments.
     // Filter in screen space so a narrow tower cannot span solid columns.
     vec2 smear=vec2(.0046+.012*abs(br.y),.0068+.019*abs(ripple.x));
     shore=.43*shore+.31*texture2D(mirror,coord+smear)+.26*texture2D(mirror,coord-smear);
   }
   vec2 border=min(coord,1.-coord);
   float weight=mirrorWeight*smoothstep(.0,.018,min(border.x,border.y));
   if(biome==CITY)weight*=.895-.427*smoothstep(660.,2080.,dist);
   blocked=shore.a*weight;
   cloud=cloud*(1.-blocked)+shore.rgb*weight;
 }
 color=mix(color,cloud,.039+.76*fres);
 // Evaluate the reflected ray against a simplified bridge silhouette.
 if(biome==COAST&&abs(v.z-bridge.x)<3400.&&abs(look.z)>.03){
  float dist=(bridge.x-v.z)/look.z;
  if(dist>0.){
   vec2 p=vec2(v.x+look.x*dist,-look.y*dist);
   p+=(br.xy+ripple.xy*.6)*(.024*dist+3.);
   float tower=abs(abs(p.x)-${crossing.towers[1]}.);
   float cable=bridge.y+27.+.000665*p.x*p.x;
   float silhouette=min(max(tower-12.,p.y-${crossing.top}.),abs(p.y-bridge.y)-7.);
   if(abs(p.x)<470.)silhouette=min(silhouette,abs(p.y-cable)-2.);
   float k=3.+dist*.009;
   float reflAmt=(1.-smoothstep(-k,k,silhouette))*(1.-smoothstep(2200.,3400.,dist));
   if(p.x>bridge.z&&p.x<bridge.w)color=mix(color,vec3(.086,.043,.035),reflAmt*(.36+.5*fres));
  }
 }
 color+=vec3(.065,.14,.25)*(.15*ripple.y+.057*br.y);
 float gloss=mix(1130.,226.,clamp(.68*remote+.42*wind,.0,1.));
 float glare=pow(shine,gloss)*(.0028*gloss)+pow(shine,74.)*.164+pow(shine,13.)*.022;
 color+=vec3(1.,.81,.56)*(1.56*glare/(.99+glare))*(1.-blocked*.94);
 float wave=sin(38.*depth+pattern*8.2-tm*1.8+br.x*1.41+crossSea.z*4.);
 float surf=smoothstep(.63,1.,depth)*smoothstep(.36,1.,wave)*(.55+.94*ripple.x);
 float streak=texture2D(noiseTex,v.xz*vec2(.014,.032)-vec2(.028,.032)*tm).r;
 float ridge=swell.z+.58*cap.z+.11*v.y+.32*crossSea.z+.34*(wind-.52);
 float breaking=smoothstep(.29,.51,ridge)*smoothstep(.19,.61,streak);
 float white=breaking*calm*(.15+.58*streak)*(1.-smoothstep(460.,2300.,dist));
 white+=remote*smoothstep(.225,.42,farWind.z+.22*(pattern-.5))*(1.-smoothstep(890.,2450.,dist))*.23*calm;
 float plume=smoothstep(.85,1.,depth)*smoothstep(.28,.63,streak)*(.58+.27*wave);
 float lace=smoothstep(.23,.66,streak+.43*br.y+.21*cap.z);
 float ribbons=smoothstep(.78,1.,depth)*smoothstep(.31,.76,wave*.45+lace)*lace;
 float swSpray=(biome==COAST||biome==CALDERA)? .34*white : surf*.42+.41*plume+.69*white+.39*ribbons;
 color=mix(color,vec3(.72,.87,.92),min(.85,swSpray));
 color+=vec3(.009,.032,.042)*(swell.z+.42*cap.z)*(1.-fres);
 color*=mix(vec3(.34,.55,.74),vec3(1.),shade)*(.79+.28*smoothstep(.19,.72,f));
 ${waterPaint}
 ${waterSurf}
 vec3 distant=haze(color*shadows(),d);
 if(overhead<.5) distant=mix(distant,horizonColor(look),smoothstep(9200.,23500.,length(d)));
 gl_FragColor=vec4(distant,1.);
 #include <colorspace_fragment>
}`
const skyFS=climate+`
uniform sampler2D sky,noiseTex;
${polarLights}
uniform vec3 sun;
varying vec3 v;
void main(){
 vec3 d=normalize(v);
 float u=atan(d.x,-d.z)*.15915494+.542;
 float h=asin(clamp(d.y,-1.,1.))*.31830989;
 float y=clamp(.454+h*(h>0.?1.09:.18),.44,1.);
 vec3 col=textureLod(sky,vec2(u,y),.2).rgb;
 float seam=smoothstep(.44,.5,abs(fract(u)-.5));
 col=mix(col,textureLod(sky,vec2(1.-u,y),.2).rgb,.5*seam);
 ${atmosphere}
 // High cloud sheets drift independently. Projection keeps them in the
 // world when the chase camera rotates through an inverted climb.
 if(d.y>.055){
   vec2 hi=(cameraPosition.xz+d.xz*((7400.-cameraPosition.y)/d.y)-tm*vec2(9.,3.))*.000042;
   vec2 lo=(cameraPosition.xz+d.xz*((4860.-cameraPosition.y)/d.y)-tm*vec2(6.,-4.))*.000062;
   float cirrus=texture2D(noiseTex,hi*vec2(.46,1.9)).r;
   float bank=texture2D(noiseTex,lo).r;
   float detail=texture2D(noiseTex,lo*3.8+cirrus*.052).r;
   float clouds=smoothstep(.53,.738,bank*.75+detail*.25);
   float edge=clouds*(1.-smoothstep(.48,.68,texture2D(noiseTex,lo+sun.xz*.014).r));
   float halo=pow(max(0.,dot(d,sun)),9.);
   float fade=smoothstep(.055,.36,d.y);
   vec3 tint=biome==COAST?vec3(.81,.88,.97):horizonColor(d);
   float strength=biome==COAST?.25:biome==FJORD?.12:.18;
   vec3 cloudLight=tint*(.75+.28*detail+halo*.48)+vec3(.61,.44,.24)*edge*(.21+halo);
   col=mix(col,cloudLight,fade*strength*(.33*smoothstep(.49,.75,cirrus)+.83*clouds));
   col+=tint*fade*halo*strength*.115;
 }
 float altitude=smoothstep(350.,3600.,cameraPosition.y);
 float beam=clamp(dot(d,sun),0.,1.);
 float air=exp(-abs(d.y+.03)*6.)*(1.-altitude*.52);
 col*=mix(vec3(1.),vec3(.56,.71,.88),altitude*smoothstep(.02,.84,d.y));
 col=mix(col,horizonColor(d),air*.26);
 float sat=dot(col,vec3(.2126,.7152,.0722));
 col=mix(col,vec3(sat),.095+.065*altitude);
 vec3 radiance=biome==COAST?vec3(1.,.81,.54):horizonColor(sun);
 // A defined solar limb inside a soft scattering lobe. The volume pass
 // still occludes it: there is no screen-space sprite on top of clouds.
 float disc=1.-smoothstep(.0058,.0081,length(d-sun));
 float sunlight=biome==FJORD?.35:biome==CITY?.74:1.;
 col+=sunlight*(radiance*(.057*pow(beam,18.)+.14*pow(beam,208.)+.36*pow(beam,3700.))
     +vec3(1.32,1.07,.763)*disc);
 float hazeBand=1.-smoothstep(-.014,.117+altitude*.019,d.y);
 col=mix(col,horizonColor(d),hazeBand);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
}`
// Heights on the same diagonal used by surfaceGrid. At the transition
// boundary a fine triangle lies on the next coarser surface, even on a
// shortened last row/column. Only the elevation has to change.
export function levelHeights(base:T.PlaneGeometry){
  const pos=base.attributes.position,n=base.parameters.widthSegments
  const data=new Float32Array(pos.count*2)
  for(let k=0;k<2;k++){
    const stride=k?4:2
    for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
      const x0=Math.min(x,n-1)-Math.min(x,n-1)%stride
      const z0=Math.min(z,n-1)-Math.min(z,n-1)%stride
      const dx=Math.min(stride,n-x0),dz=Math.min(stride,n-z0)
      const u=(x-x0)/dx,v=(z-z0)/dz
      const a=z0*(n+1)+x0,b=a+dz*(n+1)
      data[(z*(n+1)+x)*2+k]=u+v<=1?
        pos.getY(a)*(1-u-v)+pos.getY(a+dx)*u+pos.getY(b)*v:
        pos.getY(b+dx)*(u+v-1)+pos.getY(a+dx)*(1-v)+pos.getY(b)*(1-u)
    }
  }
  return new T.BufferAttribute(data,2)
}

// Keep the full height grid and its normals at the coastline. Skip submerged
// triangles. Distant views reuse the same vertices at a coarser spacing.
export function surfaceGrid(base:T.PlaneGeometry,step:1|2|4,levels?:T.BufferAttribute,stitch=false){
  const g=new T.BufferGeometry(),pos=base.getAttribute('position')
  const n=base.parameters.widthSegments,indices:number[]=[]
  if(levels)g.setAttribute('levels',levels)
  // Include edges that will rise above the water during the blend.
  function exposed(i:number){
    if(pos.getY(i)>=0)return true
    if(!levels||step===4)return false
    return (step===1?levels.getX(i):levels.getY(i))>=0
  }
  function face(a:number,b:number,c:number){
    if(exposed(a)||exposed(b)||exposed(c))indices.push(a,b,c)
  }
  for(let y=0;y<n;y+=step)for(let x=0;x<n;x+=step){
    const a=(n+1)*y+x,b=(n+1)*Math.min(n,y+step)+x,dx=Math.min(step,n-x)
    if(stitch&&step>1&&(x===0||y===0||x+step===n||y+step===n)){
      // Harbour tiles share edges. Pin every edge vertex and stitch it
      // to the centre of the coarse cell to avoid cracks between levels.
      const m=a+(step>>1)*(n+2)
      const strip=(start:number,stride:number,edge:boolean)=>{
        const d=edge?1:step
        for(let j=0;j<step;j+=d)face(m,start+j*stride,start+(j+d)*stride)
      }
      strip(a,n+1,x===0);strip(b,1,y+step===n)
      strip(b+dx,-n-1,x+step===n);strip(a+dx,-1,y===0)
    }else{
      face(a,b,a+dx);face(b,b+dx,a+dx)
    }
  }
  g.setAttribute('position',pos);g.setAttribute('normal',base.getAttribute('normal'));g.setIndex(indices)
  return g
}
declare const TERRAIN_SOURCE:string[]
export function createWorld(scene:T.Scene,weather:Weather,renderer:T.WebGLRenderer,radiance:Radiance,onEnvironmentReady?:()=>void,skySettled?:()=>void) {
  const texture=detail(),clock={value:0},biome={value:0}
  const env=skyTexture(onEnvironmentReady,skySettled)
  scene.environment=env;scene.environmentIntensity=1.05
  scene.environmentRotation.y=Math.PI*.12
  const sky=new T.Mesh(new T.SphereGeometry(32000,64,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,vertexShader:terrainVS,fragmentShader:skyFS,uniforms:{sky:{value:env},biome,tm:clock,noiseTex:{value:texture},sun:{value:SUN}}
  }))
  sky.renderOrder=10;scene.add(sky)
  // Bake a terrain occlusion field once. The same map darkens the water
  // and both sides of a valley without running a full shadow pass each frame.
  const size=704,depth=new Uint8Array(size*size*4),relief=new Float32Array(size*size)
  const bake=(islands:number[][])=>{
    relief.fill(-90)
    for(const i of islands){
      const x0=(i[0]/24000+.5)*size,z0=(i[1]/24000+.5)*size
      const rx=(i[2]+200)/24000*size,rz=(i[3]+200)/24000*size
      for(let y=Math.max(0,Math.floor(z0-rz));y<=Math.min(size-1,z0+rz);y++)
        for(let x=Math.max(0,Math.floor(x0-rx));x<=Math.min(size-1,x0+rx);x++){
          const h=hill(i,((x+.5)/size-.5)*24000,((y+.5)/size-.5)*24000)
          relief[y*size+x]=Math.max(relief[y*size+x],h)
        }
    }
    const radii=[2,7,19]
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const idx=y*size+x,h=Math.max(0,relief[idx])
      let visible=1
      for(let k=1;k<90;k+=1+(k>>3)){
        const ix=x+Math.round(k*SUN.x),iz=y+Math.round(k*SUN.z)
        if(ix>=size||iz<0)break
        const delta=relief[iz*size+ix]-h-k*(24000/size)*SUN.y
        visible=Math.min(visible,Math.max(0,1-delta/(26+k*2.1)))
        if(!visible)break
      }
      depth[idx*4]=Math.max(0,Math.min(255,255+relief[idx]*2.84))
      depth[idx*4+1]=visible*255
      // Occluded sky around cliff bases and in recessed channels.
      let enclosed=0
      for(const r of radii){
        if(x<r||y<r||x+r>=size||y+r>=size)continue
        const inv=1/(r*24000/size)
        enclosed+=Math.max(0,Math.min(1,(relief[idx-r]-h)*inv))+Math.max(0,Math.min(1,(relief[idx+r]-h)*inv))+
          Math.max(0,Math.min(1,(relief[idx-size*r]-h)*inv))+Math.max(0,Math.min(1,(relief[idx+size*r]-h)*inv))
      }
      depth[idx*4+2]=Math.min(255,enclosed*34)
      depth[idx*4+3]=255
    }
    shelf.needsUpdate=true
  }
  const shelf=new T.DataTexture(depth,size,size,T.RGBAFormat)
  shelf.minFilter=shelf.magFilter=T.LinearFilter;shelf.needsUpdate=true
  const planes=[new T.Vector4(),new T.Vector4()],axes=[new T.Vector4(),new T.Vector4()]
  const along=new T.Vector3(),across=new T.Vector3(),pose=new T.Euler()
  const coast=new T.Group();scene.add(coast)
  const mirror=new CoastReflection(),grids=[0,1,2].map(seaGrid)
  const tiles=TERRAIN_SOURCE.map(url=>{
    const tex=new T.TextureLoader().load(url,onEnvironmentReady)
    tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping
    tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
    tex.colorSpace=T.SRGBColorSpace
    return tex
  })
  const uniforms={...waterUniforms(renderer,onEnvironmentReady),...mirror.uniforms,seaScale:{value:0},chop:{value:chopField()},
    cliffTex:{value:tiles[2]},groundTex:{value:tiles[3]},...weather.uniforms,biome,sun:{value:SUN},sky:{value:env},tm:clock,overhead:{value:0},noiseTex:{value:texture},shelf:{value:shelf},
    profiles:{value:shadowAtlas()},modelCount:{value:jetIds.length},axis0:{value:axes[0]},axis1:{value:axes[1]},
    fly0:{value:planes[0]},fly1:{value:planes[1]},bridge:{value:new T.Vector4(crossing.z,crossing.deck,crossing.left,crossing.right)}}
  const stones=()=>new T.ShaderMaterial({uniforms,vertexShader:stoneVS,fragmentShader:stoneFS})
  const forest=()=>new T.ShaderMaterial({uniforms:{...uniforms},vertexShader:forestVertex,fragmentShader:common+forestPaint,side:T.DoubleSide})
  const shore=shoreline(coast,stones())
  const transition=new T.Vector2()
  const land=new T.ShaderMaterial({uniforms:{...uniforms,transition:{value:transition},grove:{value:shore.map}},vertexShader:landVS,fragmentShader:terrainFS})
  // At 430 m and above the waves fade out, but the depth buffer still
  // has to separate thin ice, quays and shores from the water. Reuse the
  // valley grid here: a single 84 km quad can occlude whole rafts per frame.
  const flat=rockFloor()
  const sea=new T.ShaderMaterial({uniforms,vertexShader:seaVertex,fragmentShader:waterFS,side:T.DoubleSide})

  const wash=new T.ShaderMaterial({uniforms,vertexShader:seaVertex,fragmentShader:washFS,side:T.DoubleSide})
  const river=new T.ShaderMaterial({uniforms,vertexShader:seaVertex,fragmentShader:common+creekPaint,side:T.DoubleSide})
  const water=new T.Mesh(flat,sea)
  water.frustumCulled=false;water.renderOrder=4
  scene.add(water)
  const hills=new T.Group()
  const frustum=new T.Frustum(),projection=new T.Matrix4()
  const terrain:{mesh:T.Mesh,full:T.BufferGeometry,mid:T.BufferGeometry,distant:T.BufferGeometry,zone:T.Box3,blend:T.Vector2}[]=[]
  scene.add(hills)
  const light=new T.DirectionalLight(0xffe5cc,3.3)
  // Only the small region around the focus aircraft uses a shadow map.
  // Land and sea have their own long-range, procedural lighting.
  Object.assign(light.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:.5,far:90})
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.mapSize.set(1024,1024)
  light.shadow.bias=-.00034;light.shadow.normalBias=.037
  const fill=new T.HemisphereLight(0xe6f3ff,0x7a827d,.81)
  scene.add(light,light.target,fill)
  const updateCoast=landmarks(coast,weather),buoys=channel(coast)
  let current:Arena|undefined,features:ReturnType<typeof scenery>
  function change(map:Arena){
    const islands=landscapes[map]
    features?.dispose()
    for(const tile of terrain){tile.full.dispose();tile.mid.dispose();tile.distant.dispose()}
    terrain.length=0
    hills.clear()
    const bases:T.PlaneGeometry[]=[]
    // The pillar mist samples broad shadow lobes. Other maps keep the
    // original single-level data map, notably the coastal waterline.
    shelf.generateMipmaps=map==='pillars'
    shelf.minFilter=shelf.generateMipmaps?T.LinearMipmapLinearFilter:T.LinearFilter
    bake(islands)
    if(map==='coast'||map==='caldera')waterline(depth,relief,size)
    uniforms.cliffTex.value=tiles[map==='canyon'?0:2]
    uniforms.groundTex.value=tiles[map==='canyon'?1:3]
    water.material=map==='pillars'?river:map==='canyon'?wash:sea
    for(const [idx,i] of islands.entries()){
      const near=Math.abs(i[0])<4050&&Math.abs(i[1])<4700
      const size=i[6]===5?i[7]:i[6]===4?peakSteps(i):map==='coast'?(idx<8?184:idx<12?104:70):
        i[2]<330?75:i[6]===3?167:near?136:Math.abs(i[0])>7400?53:83
      const g=new T.PlaneGeometry(i[2]*2,i[3]*2,size,size).rotateX(-Math.PI/2).translate(i[0],0,i[1])
      const pos=g.attributes.position
      for(let k=0;k<pos.count;k++)pos.setY(k,hill(i,pos.getX(k),pos.getZ(k)))
      g.computeVertexNormals()
      bases.push(g)
      const levels=levelHeights(g),blend=new T.Vector2()
      const stitch=map==='city'
      if(stitch)for(let k=0;k<=size;k++){
        const b=k*(size+1),e=size*(size+1)
        for(const j of [k,e+k,b,b+size])levels.setXY(j,pos.getY(j),pos.getY(j))
      }
      const full=surfaceGrid(g,1,levels),mid=surfaceGrid(g,2,levels,stitch),distant=surfaceGrid(g,4,levels,stitch)
      const mesh=new T.Mesh(full,land)
      mesh.onBeforeRender=()=>{
        if(!transition.equals(blend)){
          transition.copy(blend)
          land.uniformsNeedUpdate=true
        }
      }
      full.computeBoundingBox()
      // All levels use identical vertex buffers and the same world bound.
      full.computeBoundingSphere()
      mid.boundingSphere=distant.boundingSphere=full.boundingSphere
      terrain.push({mesh,full,mid,distant,blend,zone:full.boundingBox!})
      hills.add(mesh)
    }
    mirror.change(map,bases)
    const id=biome.value=arenaIds.indexOf(map)
    features=realismRock(map,scene,common,land,water.material,onEnvironmentReady)??(
      map==='city'||map==='fjord'
        ?settlement(map,scene,uniforms,renderer.capabilities.getMaxAnisotropy(),onEnvironmentReady,land.uniforms.grove)
        :scenery(map,scene,clock,uniforms.overhead,texture,weather,stones,forest))
    coast.visible=map==='coast'
    light.color.setHex([0xffe5cc,0xffc48c,0xffdeda,0xffaa81,0xffa06b,0xffe3b4][id])
    fill.color.setHex([0xe6f3ff,0xffddc7,0x98d8ff,0x7f9eff,0xffb5aa,0xcce4ed][id])
    aerialFog.color.setHex([0xbcd6ea,0xe3ab80,0x84b5d9,0x686691,0xb47d6d,0xa0bbc3][id])
    current=map
  }
  const aerialFog=new T.FogExp2(0xbcd6ea,.000133)
  scene.fog=aerialFog
  return (t:number,cam:T.Camera,quality:number,s:Match,top:boolean,focus:0|1,local:ReturnType<Weather['sample']>)=>{
    if(current!==s.p[0].map)change(s.p[0].map)
    const subject=s.p[focus]
    const {inside,shade}=local,idx=biome.value
    const occlusion=top?0:shade
    radiance.update(subject,weather,relief,size,occlusion)
    const daylight=top?1:radiance.direct,skyAccess=top?1:radiance.openSky
    light.intensity=[3.78,3.62,2.24,1.39,2.79,4.03][idx]*(.055+.945*daylight)
    fill.intensity=(.86+.31*(1-daylight)+occlusion*.10+(top?0:.24*inside))*(.8+.2*skyAccess)
    scene.environmentIntensity=[.93,.88,.63,.44,.69,.94][idx]*(1-.32*occlusion)*(.72+.28*skyAccess)
    renderer.toneMappingExposure=top?.96:1.01+.12*(1-daylight)+.14*(1-skyAccess)
    light.castShadow=!top&&quality>0&&daylight>.05
    light.target.position.set(subject.x,subject.y,subject.z)
    light.position.copy(light.target.position).addScaledVector(SUN,45)
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    for(const tile of terrain){
      tile.mesh.visible=frustum.intersectsBox(tile.zone)
      if(!tile.mesh.visible)continue
      const distance=tile.zone.distanceToPoint(cam.position)
      const close=quality===2?2450:quality?1050:670
      const far=quality===2?7250:quality?3900:2780
      if(top)tile.blend.set(0,0)
      else tile.blend.set(T.MathUtils.smoothstep(distance,.78*close,close),T.MathUtils.smoothstep(distance,.81*far,far))
      tile.mesh.geometry=top?(current==='pillars'?tile.mid:tile.full):
        distance<close?tile.full:distance<far?tile.mid:tile.distant
    }
    features.update(t,top,cam,quality,frustum)
    aerialFog.density=top?.000048:.000118+.000035*Math.max(0,1-cam.position.y/980)
    uniforms.overhead.value=top?1:0
    // Wide aspect ratios can see beyond the chase view's ocean mesh.
    sky.visible=!top
    const swell=top||current==='canyon'||current==='pillars'?0:1-T.MathUtils.smoothstep(cam.position.y,130,430)
    uniforms.seaScale.value=swell*(current==='city'?.5:current==='fjord'?.65:1)
    water.geometry=swell?grids[quality]:flat
    water.position.set(cam.position.x,0,cam.position.z)
    water.scale.setScalar(cam instanceof T.OrthographicCamera?Math.max(1,Math.max(cam.right,cam.top)/39000):1)
    scene.userData.scenicOverlay=!top&&current==='caldera'
    if(coast.visible){
      scene.userData.scenicOverlay=updateCoast(t,cam)
      buoys(t,cam,swell)
      shore.update(cam,quality,frustum)
    }
    for(const j of [0,1]){
      const a=s.p[j]
      planes[j].set(a.x,!a.life||s.free&&j===1?-100:a.y,a.z,jetIds.indexOf(a.jet))
      pose.set(a.pitch,a.yaw,a.bank+a.spin,'YXZ')
      across.set(1,0,0).applyEuler(pose)
      along.set(0,0,1).applyEuler(pose)
      across.addScaledVector(SUN,-across.y/SUN.y)
      along.addScaledVector(SUN,-along.y/SUN.y)
      const determinant=across.x*along.z-across.z*along.x
      axes[j].set(along.z,-along.x,-across.z,across.x).divideScalar(Math.max(.105,Math.abs(determinant))*(determinant<0?-1:1))
    }
    clock.value=t;sky.position.copy(cam.position)
    mirror.draw(renderer,cam,subject.map,quality,top)
    return relief
  }
}
