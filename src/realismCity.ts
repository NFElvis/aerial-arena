import * as T from 'three'
import {buildings,districts,roof} from './regions.ts'
import {scatter} from './scatter.ts'
import {crownLights,frontage,sculptTop} from './harbourCrown.ts'
import {inBerth,installFront} from './harbourFront.ts'
import type {SurfaceUniforms,Select} from './realismSettlement.ts'

// Keep the harbour open, but never paint sea underneath an opaque block.
// Use the collision parcels verbatim, including the small detached quays.
export const quayMask=districts.map(b=>
  `all(lessThan(abs(v.xz-vec2(${b.x.toFixed(1)},${b.z.toFixed(1)})),vec2(${(b.w/2).toFixed(1)},${(b.d/2).toFixed(1)})))`
).join('||\n')

// An amber waterfront to the west, a colder downtown to the east. The
// reduced mirror pass uses the same circuit colours and height cut-offs.
export const districtLighting=`
vec3 districtLight(float x,float family,float height){
  vec3 light=x<0.?vec3(1.57,.456,.063):vec3(.052,.966,1.64);
  if(family==3.)light=vec3(.994,.134,.264);
  if(family==6.)light=vec3(.485,.41,1.09);
  return light*smoothstep(73.,184.,height);
}
`

export const cityFoothills=`
    float cover=smoothstep(.32,.76,incline+.23*(grain.r-.48));
    col=mix(vec3(.054,.061,.109),vec3(.02,.082,.079),cover);
    col*=.37+.57*grain.r+.51*r+.3*strata;
    col*=vec3(.32,.395,.66)+vec3(1.54,.704,.397)*sunlit*(.13+.87*vis);
    // Pools of amber light along a winding hillside road. Contour spacing
    // lives in the actual terrain, so no additional skyline or collision.
    float roadY=v.y-158.-64.*sin(.0028*v.z+.0022*v.x)-19.*sin(.009*v.x-.004*v.z);
    float blur=clamp(fwidth(roadY),2.,26.);
    float road=(1.-smoothstep(1.,3.+blur,abs(roadY)))*min(1.,5./blur);
    float lamps=texture2D(noiseTex,vec2(.00079*(v.x+.83*v.z),.5+roadY*.00002)).r;
    float area=smoothstep(.26,.66,a.r+.18*grain.r)*(1.-smoothstep(0.,470.,v.y));
    col+=vec3(.65,.216,.041)*road*mix(.045,1.,smoothstep(.38,.64,lamps))*area;
    // Hillside habitation thins above the valley mouths.
    vec2 home=vec2((v.x+.57*v.z)/26.,v.y/18.);
    vec2 apt=abs(fract(home)-.5);
    float remote=1.-smoothstep(.26,.88,max(fwidth(home.x),fwidth(home.y)));
    float house=textureLod(noiseTex,(floor(home)+.5)/512.,0.).b;
    col+=vec3(.41,.196,.059)*smoothstep(.83,.98,house)*area*remote*
      (1.-smoothstep(.04,.25,apt.x))*(1.-smoothstep(.02,.12,apt.y));
`
export const cityWater=`
   // Reflected sky and towers come from the game's actual mirror pass.
   // A darker channel and narrow broken aprons of reflected quay lighting
   // replace the old pseudo-random neon streaks across the whole bay.
   color=color*vec3(.126,.208,.276)+vec3(.001,.008,.022);
   // Light reflected by the actual streets in the mirror pass. Stronger
   // glints against shadowed water; fade out naturally in the overhead view.
   color+=cloud*blocked*(.043+.36*fres)*(.48+.66*pattern);
   float sunward=pow(max(dot(refl,normalize(vec3(.55,.1,-.79))),0.),7.);
   color+=vec3(.258,.084,.024)*fres*sunward*(1.-blocked)*(.58+.44*wind);
   float westBank=abs(v.x+570.)+max(abs(v.z-220.)-2635.,0.);
   float eastBank=abs(v.x-430.)+max(abs(v.z+85.)-2205.,0.);
   float edgeDist=min(westBank,eastBank);
   float band=exp(-edgeDist*.0102);
   // Quay lamps run towards the camera. A world-z periodic stripe
   // aliases across the entire fairway from the low approach.
   float eyeDist=max(29.,abs(cameraPosition.x-v.x));
   float pierZ=v.z+(v.z-cameraPosition.z)*min(edgeDist/eyeDist,1.6);
   float reach=abs(v.z-cameraPosition.z)/eyeDist;
   float speck=texture2D(noiseTex,v.xz*.003+tm*.001).r;
   float lamps=abs(mod(pierZ+22.+(8.+.12*edgeDist)*ripple.x+3.*br.y,44.)-22.);
   float reflectedLight=(1.-smoothstep(1.,5.+.032*edgeDist,lamps))*band*(1.-smoothstep(1.65,4.1,reach));
   float rip=texture2D(noiseTex,vec2(v.z*.0035+.12*ripple.x+.03*br.x,v.x*.00074+.057*br.y)).r;
   vec3 promenade=mix(vec3(1.25,.461,.079),vec3(.223,.611,.872),step(eastBank,westBank));
   float spray=smoothstep(.35,.79,rip+.35*ripple.y+.49*(speck-.35));
   color+=promenade*reflectedLight*spray*(.086+.71*fres);
   color+=vec3(1.23,.563,.174)*band*spray*.059*exp(-edgeDist*.025);
   color*=.71+.29*smoothstep(0.,57.,edgeDist);
   color+=vec3(.146,.067,.023)*glare;
`

// Roof deck, glazed wall and quay coordinates are all in metres. Keep the
// subdivision tied to each bay in world space so a moving camera cannot make
// blinds, lights or concrete joints scroll along a building.
const blockVS=`
varying vec3 p,n,q;
flat varying vec3 span,code;
#ifdef TOWER
attribute float depression;
#endif
void main(){
 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 code=instanceColor;
 vec3 local=position;
 #ifdef TOWER
   ${sculptTop}
   local.y-=depression/span.y;
 #endif
 #ifdef PROP
   if(code.x==4.)local.x*=position.z>.0?.29+.32*(position.y+.5):1.;
 #endif
 #ifdef PLANT
   float gust=dot(position,vec3(13.7,8.1,4.57))+code.y*55.;
   local*=.927+.073*sin(gust);
   if(position.y<-.99)local.y=-1.23;
 #endif
 q=local*span;
 p=(instanceMatrix*vec4(local,1.)).xyz;
 n=normalize(mat3(instanceMatrix)*(normal/(span*span)));
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const commonFS=`
varying vec3 p,n,q;
flat varying vec3 span,code;
uniform sampler2D parcels,concrete,noiseTex,sky,castShade;
uniform float tm,overhead;
uniform vec3 sun;
float hash(vec2 u){
  vec3 seed=fract(u.xyx*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  return fract((seed.x+seed.y)*seed.z);
}
vec3 parcel(vec2 cell){
  return texture2D(parcels,(cell+vec2(32.5,64.5))/vec2(64.,128.)).rgb*vec3(127.5,127.5,765.);
}
float sunlightAtStreet(){
  return texture2D(castShade,p.xz/vec2(8192.,14336.)+.5).r;
}
float distanceToEye(){return overhead>.5?2150.:length(cameraPosition-p);}
vec3 air(vec3 rgb){
  float path=distanceToEye();
  vec3 look=normalize(p-cameraPosition);
  float beam=pow(max(0.,dot(look,normalize(vec3(.55,.08,-.79)))),6.);
  vec3 haze=mix(vec3(.058,.096,.173),vec3(.482,.173,.115),beam);
  float fog=1.-exp(-pow(path*.000103,1.34));
  return mix(rgb,haze,fog);
}
float stripe(float pos,float radius,float blur){
  return 1.-smoothstep(radius-blur,radius+blur,abs(pos));
}
`

const towerFS=commonFS+districtLighting+crownLights+`
// A coarse, world-anchored reflection proxy. Sampling two neighbouring
// parcels gives the windows a skyline and a distinct open-water reflection
// without rendering an additional scene per facade.
float skyline(vec3 ray,float stepSize){
  vec3 test=p+ray*stepSize;
  vec2 cell=floor(test.xz/148.+.5);
  vec3 dims=parcel(cell);
  vec2 separation=abs(test.xz-cell*148.)-.5*dims.xy;
  return (1.-smoothstep(-14.,24.,max(separation.x,separation.y)))*
    (1.-smoothstep(dims.z-10.,dims.z+8.,test.y))*step(1.,dims.z);
}
void main(){
  float family=code.x;
  float seed=code.y;
  float shadow=smoothstep(code.z-18.,code.z+18.,p.y);
  float facing=max(dot(sun,n),0.);
  float sunset=facing*(.1+.9*shadow);
  float groundMask=smoothstep(6.,68.,p.y);
  float height=span.y;
  float top=height-p.y;
  vec3 col;
  if(n.y>.06){
    float tile=texture2D(concrete,q.xz/21.).r;
    vec2 curb=span.xz*.5-abs(q.xz);
    vec2 uv=fract((q.xz+vec2(seed*26.,8.))/6.);
    float joints=smoothstep(.008,.06,min(uv.x,uv.y));
    col=vec3(.051,.058,.07)*(.4+tile*13.)*(.75+.25*joints);
    float hatches=stripe(q.x+span.x*.23,span.x*.13,.42)*stripe(q.z,span.z*.335,.42);
    float strips=step(.11,fract(q.z*.29))*step(.064,fract(q.x*.35));
    col=mix(col,vec3(.008,.021,.041)+.019*strips,hatches*.83);
    float edge=1.-smoothstep(.2,1.87,min(curb.x,curb.y));
    col*=.53+.74*sunset+.87*edge;
    col+=vec3(1.38,.033,.011)*step(210.,height)*stripe(length(curb-vec2(1.52)),1.,.64)
      *(.32+.68*smoothstep(.48,.84,sin(3.2*tm+52.*seed)));
  }else{
    float side=abs(n.x)>.5?q.z:q.x;
    float width=abs(n.x)>.5?span.z:span.x;
    float horizontal=side+width*.5;
    float brick=float(family==2.||family==5.);
    float balcony=float(family==3.||family==6.);
    float glass=1.-max(brick,balcony);
    float floors=max(4.,floor((height-14.)/(3.43+.73*seed+.36*glass)));
    float bays=max(5.,floor(width/(2.24+seed+.91*brick+.49*balcony)));
    vec2 grid=vec2(horizontal*bays/width,(p.y-14.)*floors/(height-14.));
    vec2 pane=abs(fract(grid)-.5);
    vec2 filterWidth=clamp(fwidth(grid),vec2(.006),vec2(2.));
    float fade=1.-smoothstep(.33,1.31,max(filterWidth.x,filterWidth.y));
    vec2 cell=floor(grid);
    float row=hash(vec2(cell.y+seed,seed*24.3));
    float room=hash(vec2(floor(cell.x*.37),cell.y)+vec2(21.,3.67)*seed);
    float blind=hash(cell+seed*117.);
    float tint=texture2D(concrete,vec2(side,p.y)/22.).r;
    float grain=clamp(.45+tint*15.,.61,1.46);
    vec3 ray=reflect(normalize(p-cameraPosition),n);
    float fres=pow(1.-clamp(dot(ray,n),0.,1.),3.);
    float skylineMask=max(skyline(ray,126.),skyline(ray,276.)*.84);
    float glassSky=smoothstep(-.37,.32,ray.y+.036*(blind-.51)*fade);
    float raySun=pow(max(0.,dot(ray,normalize(vec3(.55,.23,-.79)))),5.);
    vec3 cool=mix(vec3(.009,.016,.028),vec3(.118,.193,.269),glassSky);
    vec3 mirror=cool+vec3(.383,.128,.036)*raySun*(.45+.59*glassSky);
    // Match the sky dome's equirectangular orientation and evening grade.
    // A fixed roughness mip avoids shimmer on distant rows of glass.
    vec2 query=vec2(atan(ray.x,-ray.z)*.15915494+.542,.454+.346*asin(clamp(ray.y,0.,1.)));
    vec3 panorama=textureLod(sky,query,3.18).rgb;
    float cloud=dot(panorama,vec3(.28,.61,.11));
    float zenith=smoothstep(.01,.61,ray.y);
    vec3 reflection=mix(vec3(.103,.138,.24),vec3(.006,.023,.075),zenith)
      +panorama*vec3(.132,.132,.167)+vec3(.63,.219,.08)*pow(cloud,2.6)*(1.-zenith);
    reflection+=vec3(.465,.159,.057)*raySun*(.26+.55*glassSky);
    mirror=mix(mirror,reflection,(.22+.35*glass)*smoothstep(-.074,.207,ray.y));
    mirror*=1.-.7*skylineMask;
    mirror*=mix(vec3(.58,.74,.87),vec3(.81,.93,.94),seed)*(.53+.33*fres+.23*groundMask);
    mirror*=.88+.12*row*fade+.124*(blind-.47)*fade;
    // Concrete cores, bronze mullions and silver curtain wall systems.
    vec3 base=mix(vec3(.052,.066,.083),vec3(.25,.219,.179),seed*.82+.11*brick);
    if(family==0.||family==4.)base=vec3(.068,.083,.115);
    if(family==1.)base=vec3(.197,.114,.084);
    if(family==3.)base=vec3(.329,.308,.276);
    vec3 solid=base*(vec3(.228,.277,.356)+sunset*vec3(1.32,.664,.315))*grain;
    float material=smoothstep(.0,.11,abs(fract(grid.x*.2)-.5));
    solid*=.87+.13*material;
    vec2 window=vec2(.453-.153*brick-.049*balcony,.369-.091*brick-.047*balcony);
    float opening=stripe(pane.x,window.x,filterWidth.x*.43)*stripe(pane.y,window.y,filterWidth.y*.45);
    float transom=stripe(fract(grid.y)-.245,.021,.012+filterWidth.y*.39);
    float core=0.;
    if(family==2.||family==4.)core=stripe(abs(side)-width*.31,1.78,.31+.27*filterWidth.x);
    if(family==5.)core=stripe(side,.099*width,.17+.5*filterWidth.x);
    float mullion=1.-smoothstep(.17,1.24,width*.5-abs(side));
    float belt=stripe(mod(grid.y+2.,15.)-1.5,.655,.13+.44*filterWidth.y)*step(19.,floors);
    float lit=smoothstep(.649,.762,.383*row+.558*room+.136*blind);
    vec3 glow=mix(vec3(.4,.716,.986),vec3(1.54,.721,.236),smoothstep(.26,.694,seed*.58+.48*row));
    float shade=1.-smoothstep(.54+.31*blind,.73+.24*blind,fract(grid.y));
    float coverage=mix(window.x*window.y*4.,opening,fade);
    // Subpixel windows converge to occupied suites, then to a floor
    // average, rather than vanishing into blank walls or sparkling dots.
    vec2 suite=grid/vec2(5.,2.);
    float suiteCover=1.-smoothstep(.45,1.32,max(fwidth(suite.x),fwidth(suite.y)));
    float suiteSeed=hash(floor(suite)+vec2(42.8,23.1)*seed);
    float suiteBand=stripe(fract(suite.y)-.5,.314,.081+.4*fwidth(suite.y));
    float office=.007+.234*smoothstep(.43,.88,suiteSeed)*(.39+.61*suiteBand);
    float resolved=mix(.034+.033*seed,office,suiteCover);
    float lights=mix(resolved,lit*(.254+.696*blind)*(.67+.33*shade),fade);
    vec3 glazing=mirror*(.68+.31*glass)+glow*lights;
    glazing*=1.-.25*transom*fade;
    col=mix(solid,glazing,coverage);
    float balconySlab=stripe(fract(grid.y)-.149,.06,.016+.4*filterWidth.y);
    col=mix(col,solid*1.5,balconySlab*balcony*fade);
    float frame=max(core,max(mullion,belt*(.47+.47*glass)));
    float slab=stripe(fract(suite.x)-.5,.039,.032+.42*fwidth(suite.x));
    col*=1.-.235*(1.-fade)*slab*suiteCover;
    col=mix(col,solid*1.19,frame);
    col*=.55+.45*groundMask;
    if(p.y<14.){
      float plinth=1.-smoothstep(8.3,9.,p.y);
      float pillar=1.-smoothstep(.29,.58,abs(mod(side,6.)-3.));
      float occupation=hash(vec2(floor(side*.085),seed));
      vec3 lobby=mirror*.64+vec3(.52,.254,.089)*(.03+.61*pow(occupation,3.));
      col=mix(lobby,solid*.71,max(plinth,pillar));
    }
    // Variable-height service bands and side piers provide a legible
    // silhouette of different facade systems even after individual panes
    // become too small. Narrow members filter out at long range.
    float jointBlur=.21+filterWidth.x*.74;
    if(family==6.||family==0.){
      float bayStripe=stripe(mod(horizontal+1.,width/5.)-1.,.392,jointBlur);
      col=mix(col,solid*1.49,.66*bayStripe*(.26+.74*fade));
    }
    if(family==3.||family==4.){
      float trim=stripe(abs(side)-width*.341,1.18,jointBlur);
      col=mix(col,solid*1.41,trim*.69);
    }
    float crown=1.-smoothstep(2.1,3.25,top);
    float louvre=step(.5,fract(p.y*2.))*fade;
    col=mix(col,solid*(.6+.29*louvre),crown);
    // Keep a few dark roofs between lit towers. Filter by metres covered
    // per pixel so distant cornices do not alternate on and off in a bank.
    vec2 footprint=max(vec2(.21),fwidth(vec2(side,p.y)));
    if(family>=7.){
      float u=horizontal/width;
      if(family==7.){
        float triangle=abs(fract((p.y-8.)/(height*.384))-.5)*2.;
        float facet=step(u,triangle)*.32+step(1.-u,triangle)*.37;
        vec3 cobalt=mix(vec3(.005,.031,.083),vec3(.031,.233,.319),facet);
        col=mix(col,cobalt,.55)+mirror*facet*.45;
      }else if(family==8.){
        float rib=1.-smoothstep(.08,.24,abs(fract(u*10.+.5)-.5));
        col=mix(col,mirror*vec3(.34,.67,1.14),.43)+.032*rib;
      }else if(family==9.){
        float stone=1.-smoothstep(.12,.17,abs(fract(u*6.)-.5));
        col=mix(col,solid*vec3(1.66,1.78,1.61),stone*.84);
      }else if(family==10.)col=col*vec3(.86,.58,.41)+mirror*vec3(.2,.105,.05);
      else col=mix(col,mirror*vec3(.84,.62,1.07),.3);
      col+=harbourTrim(family,height,p.y,side,width,footprint);
    }else if(height>73.&&family!=2.&&seed>.18){
      vec3 circuit=districtLight(p.x,family,height);
      float rim=stripe(top-3.62,1.13,.45+.54*footprint.y)*min(1.,2.4/footprint.y);
      float pool=exp(-.118*abs(top-3.62));
      float profile=rim+.17*pool;
      if(family==4.||family==0.){
        float distanceToEdge=width*.5-abs(side);
        float blade=stripe(distanceToEdge-3.,.67,.35+.55*footprint.x)*min(1.,1.63/footprint.x);
        profile+=smoothstep(height*.34,height*.91,p.y)*(.58*blade+.073*exp(-.13*distanceToEdge));
      }else if(family==3.||family==6.){
        profile+=.61*stripe(top-12.6,.67,.3+.54*footprint.y)*min(1.,1.4/footprint.y);
      }
      col+=circuit*profile*(.42+.38*seed);
    }
  }
  gl_FragColor=vec4(air(col),1.);
  #include <colorspace_fragment>
}`

const quayFS=commonFS+`
// Conserve the light within a pixel when its footprint covers a whole
// lamp. Sample along both axes before entering any divergent branches.
float lamp(float r2,float falloff,float footprint){
  float area=1.+falloff*footprint*footprint/6.;
  return exp(-falloff*r2/area)/area;
}
void main(){
  vec2 spanPx=fwidth(p.xz);
  float pixel=min(40.,max(spanPx.x,spanPx.y));
  float streetBlur=max(.21,.52*pixel);
  vec2 cell=floor(p.xz/148.+.5);
  vec2 local=p.xz-cell*148.;
  vec3 rect=parcel(cell);
  vec2 road=74.-abs(local);
  float crossStreet=min(road.x,road.y);
  float along=road.x<road.y?p.z:p.x;
  float dist=distanceToEye();
  float close=1.-smoothstep(355.,1650.,dist);
  float seed=hash(cell);
  float concreteTile=texture2D(concrete,p.xz/21.).r;
  float mottling=texture2D(noiseTex,p.xz*.008).r;
  vec2 curb=span.xz*.5-abs(q.xz);
  float wharf=min(curb.x,curb.y);
  float longSide=curb.x<curb.y?p.z:p.x;
  vec3 col;
  if(n.y>.5){
    vec2 edge=abs(local)-rect.xy*.5;
    float contact=1.-smoothstep(0.,14.,length(max(edge,vec2(0.))));
    vec2 projected=abs(local+sun.xz*22.)-rect.xy*.5;
    float shadow=(1.-smoothstep(-8.,7.,max(projected.x,projected.y)))*step(1.,rect.z);
    vec3 plaza=mix(vec3(.038,.054,.064),vec3(.088,.097,.095),seed);
    plaza*=.36+concreteTile*13.+.44*mottling;
    if(rect.z<1.&&seed>.35){
      float park=smoothstep(9.,14.,crossStreet)*(1.-stripe(local.x-local.y,2.,.28));
      plaza=mix(plaza,vec3(.026,.057,.038)*(.48+.83*mottling),park);
    }
    vec3 street=vec3(.013,.018,.025)*(.73+.6*mottling);
    float dashed=step(.5,fract(along*.103))*stripe(crossStreet-3.9,.12,.19);
    float markings=stripe(crossStreet-6.99,.18,.17)+stripe(crossStreet,.28,.18)+dashed;
    float walk=stripe(max(road.x,road.y)-11.,1.75,.36)*step(.46,fract(crossStreet*.74));
    street+=vec3(.146,.126,.101)*min(1.,markings+walk)*close;
    float edgeLight=stripe(crossStreet-8.2,.39,max(.45,streetBlur))*min(1.,.86/streetBlur);
    float sunPath=sunlightAtStreet();
    vec3 streetLight=mix(vec3(.51,.612,.779),vec3(1.127,1.006,.922),sunPath);
    col=mix(street,plaza,smoothstep(8.01-streetBlur,8.01+streetBlur,crossStreet));
    col*=streetLight*(1.-.53*contact-.17*shadow);
    col+=vec3(.032,.022,.011)*edgeLight;
    float bulb=length(vec2(crossStreet-9.,mod(along+18.5,37.)-18.5));
    float lampCore=mix(exp(-.36*bulb),lamp(bulb*bulb,.09,pixel),smoothstep(.5,3.,pixel));
    col+=vec3(.45,.18,.041)*(.77*lamp(bulb*bulb,.018,pixel)+.52*lampCore);
    // Waterfront districts have a service road, loading yards on the
    // western side and a wider planted promenade on the eastern side.
    float frontage=span.x*.5-(code.x<.5?q.x:-q.x);
    if(code.x<1.5&&frontage<104.){
      float lane=frontage-36.;
      float boulevard=abs(lane);
      float median=stripe(abs(lane)-9.27,.54,.37);
      float zone=hash(vec2(cell.y+2.3,code.x+4.));
      float crosswalk=1.-smoothstep(7.74,8.33,road.y);
      float seam=step(.947,fract(p.z*.169))*close;
      vec3 stone=vec3(.087,.095,.102)*(.53+.4*mottling+.27*zone-.24*seam);
      float park=step(.54-.35*code.x,zone);
      vec3 garden=vec3(.024,.049,.037)*(.4+.94*mottling+.28*concreteTile*22.);
      vec3 walkWay=mix(stone,garden,park*smoothstep(17.,21.,frontage));
      float footpath=max(stripe(frontage-69.,2.74,.39),stripe(local.y,2.37,.39));
      walkWay=mix(walkWay,stone,footpath*.64);
      float loading=smoothstep(48.,54.,frontage)*(1.-park);
      float stripes=stripe(abs(mod(p.z,4.8)-2.4),.09,.136)*stripe(frontage-86.,7.8,.29);
      walkWay=mix(walkWay,vec3(.031,.039,.05)+.081*stripes*close,loading);
      vec3 paving=mix(walkWay,vec3(.013,.018,.026),1.-smoothstep(8.63,8.84,boulevard));
      paving+=vec3(.087,.079,.055)*median;
      float dash=step(.52,fract(p.z*.092))*stripe(boulevard-4.33,.121,.185);
      paving+=vec3(.15,.12,.07)*close*(dash+stripe(boulevard,.22,.16));
      float alley=abs(frontage-56.);
      paving*=1.-.36*exp(-.043*alley*alley);
      paving*=streetLight;
      float light=length(vec2(boulevard-10.,mod(longSide+22.,44.)-22.));
      paving+=vec3(.612,.26,.08)*lamp(light*light,.032,pixel);
      // Paired lights and a low roof moving along each lane. Evaluating
      // from replay time guarantees the same street at the same frame.
      float dir=sign(lane);
      float carZ=mod(p.z-tm*dir*(11.8+code.x)+29.*dir,71.)-35.5;
      float carX=boulevard-3.2;
      float body=stripe(carX,.97,.228)*stripe(carZ,2.59,.33);
      paving=mix(paving,vec3(.104,.099,.097),body*close);
      float beamLength=carZ*dir-2.45;
      float heads=length(vec2(abs(carX)-.65,beamLength));
      float tails=length(vec2(abs(carX)-.65,beamLength+4.86));
      paving+=close*(vec3(.936,.674,.372)*exp(-1.35*heads)+vec3(.63,.033,.004)*exp(-1.8*tails));
      paving+=close*vec3(.063,.051,.031)*stripe(carX,1.19+max(0.,beamLength)*.184,.78)*
        smoothstep(.1,1.,beamLength)*(1.-smoothstep(1.,13.,beamLength));
      col=mix(col,paving,(1.-crosswalk)*(1.-smoothstep(92.,104.,frontage)));
    }
    float mooring=length(vec2(wharf-2.6,mod(longSide+22.,44.)-22.));
    col+=vec3(.37,.158,.051)*lamp(mooring*mooring,.039,pixel);
    col=mix(col,vec3(.088,.101,.11)*(.62+.46*mottling),1.-smoothstep(.79,1.21,wharf));
  }else{
    float tide=smoothstep(1.,4.+3.*(mottling-.48),p.y);
    float block=texture2D(concrete,vec2(longSide,p.y)/17.).r;
    float ribs=stripe(mod(longSide,11.)-5.5,.81,.3);
    col=mix(vec3(.014,.026,.024),vec3(.072,.069,.06),tide)*(.41+.46*mottling+11.*block);
    col*=1.-.67*ribs;
    col+=vec3(.093,.079,.052)*smoothstep(7.23,7.68,p.y);
  }
  gl_FragColor=vec4(air(col),1.);
  #include <colorspace_fragment>
}`

const plantingFS=commonFS+`
void main(){
  float leaves=texture2D(noiseTex,(p.xz+p.y*vec2(.7,.52))*.09).r;
  vec3 leaf=mix(vec3(.022,.043,.031),vec3(.111,.141,.072),code.y);
  float light=max(0.,dot(n,sun))*(.48+.56*leaves)*(.24+.76*sunlightAtStreet());
  leaf*=vec3(.3,.405,.495)*(.58+.45*n.y)+vec3(1.28,.628,.221)*light;
  leaf*=.37+.87*leaves+.18*code.y;
  leaf=mix(vec3(.018,.015,.014),leaf,smoothstep(8.61,9.6,p.y));
  gl_FragColor=vec4(air(leaf),1.);
  #include <colorspace_fragment>
}`

const propsFS=commonFS+`
void main(){
  float kind=code.x;
  float seed=code.y;
  float wet=texture2D(noiseTex,p.xz*.047).r;
  float sunward=max(dot(n,sun),0.)*(p.y<15.?.16+.84*sunlightAtStreet():1.);
  float side=abs(n.x)>.5?q.z:q.x;
  vec3 col=vec3(.015,.021,.027);
  vec3 lit=vec3(.24,.318,.459)+vec3(1.38,.714,.329)*sunward;
  if(kind==1.){
    float seams=step(.91,fract((p.x+p.z)*.48))*(1.-smoothstep(160.,535.,distanceToEye()));
    col=vec3(.113,.106,.093)*(.79+.38*wet-.42*seams);
    if(n.y<.5)col*=.58;
  }else if(kind==2.){
    col=seed<.24?vec3(.322,.089,.049):seed<.42?vec3(.068,.147,.202):
      seed<.67?vec3(.211,.256,.273):seed<.83?vec3(.039,.148,.135):vec3(.382,.205,.068);
    float flutes=.5+.5*sin((p.x+p.z)*20.)*(1.-smoothstep(55.,184.,distanceToEye()));
    col*=.76+.29*flutes;
    if(n.y<.5)col*=.58+.47*smoothstep(-1.3,1.25,q.y);
  }else if(kind==3.){
    col=vec3(.105,.128,.163)*(.84+.52*seed);
    if(n.y>.5){
      float duct=length(vec2(mod(q.x+2.,4.)-2.,q.z));
      col*=.31+.69*smoothstep(1.12,1.42,duct);
    }else col*=.49+.33*step(.5,fract(q.y*4.));
  }else if(kind==4.){
    col=seed<.31?vec3(.37,.109,.058):seed<.63?vec3(.048,.134,.202):vec3(.074,.123,.135);
    col=mix(col,vec3(.246,.243,.214),smoothstep(span.y*.5-.8,span.y*.5-.5,q.y));
    col*=.47+.53*smoothstep(.18,1.33,p.y);
  }else if(kind==5.){
    col=vec3(.516,.538,.545);
    if(n.y<.5)col*=.09+.91*smoothstep(.34,.47,abs(q.y))*step(.09,fract(side*.58));
  }else if(kind==6.){
    col=vec3(2.64,1.01,.277);
    lit=vec3(1.);
  }else if(kind==7.){
    col=vec3(.129,.103,.073)*(.65+.52*wet);
  }
  gl_FragColor=vec4(air(col*lit),1.);
  #include <colorspace_fragment>
}`

// Towers retain the authored width, depth and rooftop height. A shallow
// inset is cut into the top only: every service block sits below the actual
// parapet and no extra tower or invisible obstacle is created.
function towerShell(){
  const positions:number[]=[],depression:number[]=[],indices:number[]=[]
  const ring=[[-.481,-.5],[.481,-.5],[.5,-.481],[.5,.481],[.481,.5],[-.481,.5],[-.5,.481],[-.5,-.481]]
  function point(i:number,y:number,inset=false){
    const [x,z]=ring[i%ring.length]
    const multiplier=inset?.962:1
    positions.push(x*multiplier,y,z*multiplier);depression.push(inset?1.38:0)
    return depression.length-1
  }
  for(let i=0;i<8;i++){
    let a=point(i,-.5),c=point(i+1,-.5)
    // A single shoulder is enough here. The light bands and glass shader
    // handle the other storeys without subdividing every tower in the city.
    for(const h of [.37,.5]){
      const b=point(i,h),d=point(i+1,h)
      indices.push(a,b,c,c,b,d)
      a=b;c=d
    }
    const outer=point(i,.5),inner=point(i,.5,true)
    const next=point(i+1,.5),inNext=point(i+1,.5,true)
    indices.push(outer,inner,next,next,inner,inNext)
  }
  const first=depression.length
  for(let i=0;i<8;i++)point(i,.5,true)
  for(let i=1;i<7;i++)indices.push(first,first+i+1,first+i)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('depression',new T.Float32BufferAttribute(depression,1))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

// One texel per occupied lot, not a screen-sized shadow buffer. Reflection
// lookup and pavement contact use the SAME records as the collision grid.
export function cityParcels(){
  const w=64,h=128
  const rgba=new Uint8Array(w*h*4)
  const parcelIndex=(x:number,z:number)=>((z+64)*w+x+32)*4
  for(const b of buildings){
    const k=parcelIndex(b.x/148,b.z/148)
    rgba[k]=Math.round(b.w*2);rgba[k+1]=Math.round(b.d*2)
    rgba[k+2]=Math.round(b.h/3);rgba[k+3]=255
  }
  const solarHeights=buildings.map(b=>{
    let clip=0
    for(let j=1;j<=15;j++){
      const dx=Math.round(j*.55),dz=Math.round(j*-.79)
      const k=parcelIndex(b.x/148+dx,b.z/148+dz)
      if(!rgba[k+3])continue
      const lateral=148*Math.abs(.79*dx+.55*dz)
      const width=.25*(.79*rgba[k]+.55*rgba[k+1])
      const coverage=Math.min(1,Math.max(0,(width+44-lateral)/63))
      clip=Math.max(clip,(rgba[k+2]*3-148*.323*Math.hypot(dx,dz))*coverage)
    }
    return clip
  })
  const texture=new T.DataTexture(rgba,w,h,T.RGBAFormat)
  texture.magFilter=texture.minFilter=T.NearestFilter
  texture.needsUpdate=true
  return {texture,solarHeights}
}

// Orthographic projection of the actual building footprints along the
// common sunlight vector onto the eight-metre quay. One byte per 8 m cell,
// built once per visit. Unlike a world-space shadow pass this has no frame
// cost beyond one filtered lookup and no dependency on camera orientation.
export function streetShadow(sun:T.Vector3){
  const width=1024,height=1792,metres=8
  const pixels=new Uint8Array(width*height).fill(255)
  for(const b of buildings){
    const dx=-(b.h-8)*sun.x/sun.y,dz=-(b.h-8)*sun.z/sun.y
    const zLo=b.z-b.d*.5,zHi=b.z+b.d*.5
    const row0=Math.max(0,Math.floor(zLo/metres+height*.5))
    const row1=Math.min(height-1,Math.ceil((zHi+dz)/metres+height*.5))
    for(let row=row0;row<=row1;row++){
      const z=(row+.5-height*.5)*metres
      const far=Math.min(1,(z-zLo)/dz),near=Math.max(0,(z-zHi)/dz)
      if(far<near)continue
      const x0=Math.floor((b.x+far*dx-b.w*.5)/metres+width*.5)
      const x1=Math.ceil((b.x+near*dx+b.w*.5)/metres+width*.5)
      if(x1<=0||x0>=width)continue
      pixels.fill(0,row*width+Math.max(0,x0),row*width+Math.min(width,x1))
    }
  }
  const field=new T.DataTexture(pixels,width,height,T.RedFormat)
  field.minFilter=field.magFilter=T.LinearFilter
  field.needsUpdate=true
  return field
}

type Detail={x:number,y:number,z:number,w:number,h:number,d:number,kind:number,seed:number}
// The six quays already exist in the level. All promenades, recessed roofs,
// mooring pontoons and berthed launches are placed relative to those bounds.
export function waterfront(){
  let seed=1753
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const props:Detail[]=[]
  const add=(kind:number,x:number,y:number,z:number,w:number,h:number,d:number,tint=rnd())=>{
    props.push({x,y:y+h/2,z,w,h,d,kind,seed:tint})
  }
  for(const b of buildings){
    const z=b.z+(rnd()-.5)*b.d*.38
    const x=b.x+b.w*.14
    add(3,x,b.h-1.38,z,b.w*.267,1.25,b.d*.243)
    if(b.h>105||b.kind===2){
      for(let i=0;i<3;i++)add(3,x,b.h-1.38,b.z+b.d*(.22+.066*i),12,1.22,3.03)
    }
  }
  for(const [index,b] of districts.entries()){
    const side=b.x<0?1:-1,edge=b.x+side*b.w*.5
    const lo=b.z-b.d*.5,hi=b.z+b.d*.5
    // Promenade light pools correspond to these actual bollards. Keep the
    // low edge uncluttered in front of the two main parallel banks.
    for(let z=Math.ceil(lo/44)*44;z<hi;z+=44){
      add(0,edge-2.6*side,8,z,.25,3.78,.25)
      add(6,edge-2.6*side,11.78,z,1.1,.44,.91)
      for(let j=0;j<2;j++)if(z+j*22<hi)add(0,edge+.43*side,0,z+j*22,1.39,7.17,2.1)
    }
    if(index<2)for(let z=Math.ceil(lo/44)*44;z<hi;z+=44){
      for(const offset of [26,46]){
        add(0,edge-offset*side,8,z,.174,4.6,.174)
        add(6,edge-offset*side,12.6,z,.97,.35,.77)
      }
    }
    for(let z=lo+114;z<hi-100;z+=193+Math.floor(264*rnd())){
      const start=props.length
      const len=63+71*rnd(),pile=edge+side*6.5
      add(1,pile,-.83,z,13.1,3.21,len)
      // A short landing stair joins the promenade to the water.
      for(let step=0;step<6;step++)add(7,edge+side*(step*1.52+.79),2.36,z-len*.33,1.57,5.64-.93*step,5.73)
      for(let j=0;j<4;j++)add(0,pile+6.27*side,0,z+len*(j/3-.5),1.34,3.6,1.39)
      if(rnd()<.56){
        const x=edge+side*21,w=7.5+rnd()*6.8,length=len*(.35+.27*rnd())
        add(4,x,-1,z,w,3.85,length)
        add(5,x,2.84,z-length*.17,w*.76,2.13,length*.39)
        add(3,x,4.94,z-length*.22,w*.42,.57,length*.128)
      }else{
        for(let j=-1;j<=1;j++)add(1,edge+21.2*side,-.54,z+j*len*.36,16.5,2.1,2.7)
      }
      if(index>=2||Math.abs(z)>762){
        for(let row=0;row<3;row++)for(let j=0;j<7;j++){
          const x=edge-side*(8+row*3.16),zz=z+j*12.71-38
          if(rnd()<.23||zz>hi-8||roof(x,zz,7))continue
          add(2,x,8,zz,2.43,2.59,12.17)
          if(rnd()<.32)add(2,x,10.59,zz,2.43,2.59,12.17)
        }
      }
      // Omit a reserved dock as a unit after consuming its random draws.
      // This keeps every other berth stable and leaves no cut-off stairs.
      if(index<2&&inBerth(edge,z,len))props.length=start
    }
  }
  return props.filter(p=>p.kind===3||p.y>16||!inBerth(p.x,p.z,p.d))
}

// Small street trees stay below the clearance band. Their crowns are
// frustum-culled separately so that the city skyline remains inexpensive.
function streetTrees(){
  const trees:Detail[]=[]
  let seed=1864
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  for(const [i,b] of districts.slice(0,2).entries()){
    const side=b.x<0?1:-1,edge=b.x+side*b.w*.5
    for(let z=b.z-b.d*.5+11;z<b.z+b.d*.5-8;z+=9+4*rnd()){
      if(Math.abs(z/148-Math.round(z/148))>.415)continue
      for(const strip of [20,56,74]){
        if(strip!==56&&rnd()>(i===1?.67:.24))continue
        const x=edge-side*(strip+(rnd()-.5)*4.5),r=1.54+.66*rnd()
        trees.push({kind:0,seed:rnd(),x,y:8+r*1.23,z:z+3*rnd(),w:r*(1+.37*rnd()),h:r,d:r})
      }
    }
  }
  return trees.filter(p=>!inBerth(p.x,p.z,p.d))
}

export function createQuays(group:T.Group,u:SurfaceUniforms,masonry:{value:T.Texture},owned:T.Texture[]):Select{
  installFront(group,u)
  const {texture,solarHeights}=cityParcels()
  const {sun,sky,overhead,tm,noiseTex}=u
  const shadows=streetShadow(sun.value)
  owned.push(texture,shadows)
  const uniforms={sun,sky,overhead,tm,noiseTex,parcels:{value:texture},castShade:{value:shadows},concrete:masonry}
  const make=(geometry:T.BufferGeometry,count:number,shader:string,defines:Record<string,number>={})=>{
    const material=new T.ShaderMaterial({defines,uniforms,vertexShader:blockVS,fragmentShader:shader})
    const mesh=new T.InstancedMesh(geometry,material,count)
    group.add(mesh)
    return mesh
  }
  const towers=make(towerShell(),buildings.length,towerFS,{TOWER:1})
  // Small world-space triangles keep the top of the 5 km slabs stable
  // across the near plane, without adding an instance or a draw call.
  const quays=make(new T.BoxGeometry(1,1,1,8,1,12),districts.length,quayFS)
  const matrix=new T.Matrix4(),color=new T.Color()
  buildings.forEach((b,i)=>{
    towers.setMatrixAt(i,matrix.makeScale(b.w,b.h,b.d).setPosition(b.x,b.h/2,b.z))
    towers.setColorAt(i,color.setRGB(frontage(b),((i+1)*.6180339887)%1,solarHeights[i]))
  })
  districts.forEach((b,i)=>{
    quays.setMatrixAt(i,matrix.makeScale(b.w,8,b.d).setPosition(b.x,4,b.z))
    quays.setColorAt(i,color.setRGB(i,0,0))
  })
  const extras=waterfront()
  const details=make(new T.BoxGeometry(),extras.length,propsFS,{PROP:1})
  extras.forEach((b,i)=>{
    details.setMatrixAt(i,matrix.makeScale(b.w,b.h,b.d).setPosition(b.x,b.y,b.z))
    details.setColorAt(i,color.setRGB(b.kind,b.seed,0))
  })
  const trees=streetTrees()
  const planting=make(new T.SphereGeometry(1,6,4),trees.length,plantingFS,{PLANT:1})
  trees.forEach((b,i)=>{
    planting.setMatrixAt(i,matrix.makeScale(b.w,b.h,b.d).setPosition(b.x,b.y,b.z))
    planting.setColorAt(i,color.setRGB(b.kind,b.seed,0))
  })
  const promenade=scatter(planting,142,5)
  const skyline=scatter(towers,370,407),quayside=scatter(details,214,73)
  return (eye,frustum,top,quality)=>{
    skyline(eye,frustum,Infinity)
    quayside(eye,frustum,top?0:[720,1520,2290][quality])
    promenade(eye,frustum,top?0:[530,1020,1450][quality])
  }
}
