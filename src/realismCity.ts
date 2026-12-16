import * as T from 'three'
import {buildings,districts,roof} from './regions.ts'
import {scatter} from './scatter.ts'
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
    col=mix(vec3(.035,.044,.061),vec3(.049,.086,.082),cover);
    col*=.52+.4*grain.r+.49*r+.31*strata;
    col*=vec3(.36,.408,.574)+vec3(1.72,.812,.517)*sunlit*(.13+.87*vis);
`
// Reuse the authored collision rectangles as coordinates only. Returned
// measurements describe their nearest visual frontage; they do not move it.
export const cityHarbourLines=`
vec4 nearestQuay(vec2 world){
 float best=1000.;
 vec4 line=vec4(best,0.,0.,0.);
 if(abs(world.x)<4200.&&abs(world.y)<7350.){
  ${districts.map((b,i)=>`{
    vec2 local=world-vec2(${b.x.toFixed(1)},${b.z.toFixed(1)});
    vec2 edge=abs(local)-vec2(${(b.w/2).toFixed(1)},${(b.d/2).toFixed(1)});
    float bound=max(edge.x,edge.y);
    if(bound<best){
      float range=length(max(edge,vec2(0.)));
      if(range<best){
        float along=edge.x>edge.y?world.y:world.x;
        float face=edge.x>edge.y?sign(local.x):2.*sign(local.y);
        best=range;
        line=vec4(range,along,${i.toFixed(1)},face);
      }
    }
  }`).join('')}
 }
 return line;
}
float wharfOccupation(float along,float district){
 float chain=sin(along*.0041+district*2.31)+.49*sin(along*.0113+district*4.18);
 return smoothstep(-.57,.26,chain);
}
`

export const cityWater=`
   color=color*vec3(.175,.214,.276)+vec3(.0027,.0085,.0175);
   float sunward=pow(max(dot(refl,normalize(vec3(.55,.1,-.79))),0.),7.);
   color+=vec3(.194,.071,.026)*fres*sunward*(1.-blocked)*(.54+.46*wind);
   // Each deck retains its straight working edge. Submerged stones and
   // moorings diffuse it in water; this isn't a new landform or collider.
   if(overhead<.5){
    vec4 line=nearestQuay(v.xz);
    float bank=line.x;
    if(bank<128.){
     float along=line.y;
     float occupation=wharfOccupation(along,line.z);
     // Sample the actual animated surface, not the lamp layout. There is
     // no lamp pitch, repeated phase along the wall, or forward light ray.
     float rippleNoise=texture2D(noiseTex,v.xz*vec2(.027,.023)+
                                .19*tilt+vec2(.006,-.009)*tm).r;
     float broken=smoothstep(.48,.83,.47*rippleNoise+.48+.36*cap.z+.24*crossSea.z);
     float aprons=1.-smoothstep(4.,18.+28.*occupation+10.*rippleNoise,bank);
     vec3 toe=mix(vec3(.020,.034,.041),vec3(.046,.047,.050),occupation);
     color=mix(color,toe,aprons*(.14+.11*rippleNoise)*(1.-fres*.79));
     // A reflected ray may catch a pool of dock light only when it points
     // toward the nearest wall and reaches the deck-height range. The
     // coarse lighting term is then broken apart by the moving ripples.
     vec2 outward=abs(line.w)<1.5?vec2(line.w,0.):vec2(0.,line.w*.5);
     float toward=dot(refl.xz,-outward);
     float height=bank*max(.035,refl.y)/max(.09,toward);
     float rayHit=smoothstep(.12,.67,toward)*smoothstep(3.,8.,height)*
                  (1.-smoothstep(15.,31.,height));
     float shortReach=1.-smoothstep(18.,103.,bank);
     bool west=line.z==0.||line.z==3.||line.z==4.;
     vec3 lampTone=west?vec3(.31,.145,.067):vec3(.064,.166,.228);
     color+=lampTone*rayHit*shortReach*occupation*broken*(.014+.123*fres);
    }
   }
   color+=vec3(.122,.061,.027)*glare;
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
  vec3 haze=mix(vec3(.086,.117,.213),vec3(.608,.205,.113),beam);
  float fog=1.-exp(-pow(path*.000111,1.24));
  return mix(rgb,haze,fog);
}
float stripe(float pos,float radius,float blur){
  return 1.-smoothstep(radius-blur,radius+blur,abs(pos));
}
`

const towerFS=commonFS+districtLighting+`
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
    vec3 steel=vec3(.040,.061,.077),aggregate=vec3(.091,.093,.084),ceramic=vec3(.084,.056,.046);
    vec3 roof=family==0.||family==4.?steel:family==3.||family==5.?ceramic:aggregate;
    float roofRun=smoothstep(.24,.8,.39+.33*seed+.24*q.z/max(8.,span.z*.5)+.19*tile);
    roof*=mix(vec3(.69,.76,.81),vec3(1.15,1.11,1.02),roofRun);
    col=roof*(.43+tile*12.)*(.83+.17*joints);
    float hatches=stripe(q.x+span.x*.23,span.x*.13,.42)*stripe(q.z,span.z*.335,.42);
    float strips=step(.11,fract(q.z*.29))*step(.064,fract(q.x*.35));
    col=mix(col,vec3(.008,.021,.041)+.019*strips,hatches*.83);
    float edge=1.-smoothstep(.2,1.87,min(curb.x,curb.y));
    col*=.57+.70*sunset+.56*edge;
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
    float lit=smoothstep(.69,.788,.383*row+.558*room+.136*blind);
    vec3 glow=mix(vec3(.31,.578,.853),vec3(1.31,.582,.171),smoothstep(.26,.694,seed*.58+.48*row));
    float shade=1.-smoothstep(.54+.31*blind,.73+.24*blind,fract(grid.y));
    float coverage=mix(window.x*window.y*4.,opening,fade);
    // Subpixel windows converge to occupied suites, then to a floor
    // average, rather than vanishing into blank walls or sparkling dots.
    vec2 suite=grid/vec2(5.,2.);
    float suiteCover=1.-smoothstep(.45,1.32,max(fwidth(suite.x),fwidth(suite.y)));
    float suiteSeed=hash(floor(suite)+vec2(42.8,23.1)*seed);
    float suiteBand=stripe(fract(suite.y)-.5,.314,.081+.4*fwidth(suite.y));
    float office=.007+.182*smoothstep(.49,.85,suiteSeed)*(.39+.61*suiteBand);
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
    if(height>73.&&family!=2.&&seed>.18){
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
      col+=circuit*profile*(.53+.47*seed);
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
    float quarter=sin(p.z*.0049+p.x*.0031+code.x*1.87)+.53*sin(p.x*.0083-p.z*.0061);
    float depot=smoothstep(-.35,.45,quarter+.33*step(1.5,code.x));
    float residential=smoothstep(-.04,-.04+.72,-quarter)*(1.-step(3.5,code.x)*.56);
    vec3 asphalt=vec3(.020,.030,.041),granite=vec3(.083,.078,.070);
    vec3 plaza=mix(asphalt,granite,(.28+.47*seed)*(.64+.36*depot));
    plaza*=.56+concreteTile*8.9+.37*mottling;
    if(rect.z<1.){
      // One planted precinct rather than a green square for every vacancy.
      float park=smoothstep(15.,26.,crossStreet)*smoothstep(.34,.86,residential)*
                 (1.-stripe(local.x-local.y,3.1,.38));
      float canopy=smoothstep(.19,.83,mottling);
      vec3 earth=mix(vec3(.035,.043,.041),vec3(.030,.052,.046),canopy);
      plaza=mix(plaza,earth*(.77+.39*mottling),park*.81);
      float storage=depot*smoothstep(15.,24.,crossStreet)*(.51+.49*seed);
      float loadRows=stripe(mod(local.x+7.,14.)-7.,.25,max(.35,pixel*.51));
      plaza=mix(plaza,vec3(.039,.048,.056)*(.84+.48*mottling)+vec3(.11,.096,.058)*loadRows*close,storage);
    }
    // Keep the geometry and streets fixed; calm narrow lanes at altitude
    // while the occasional distributor remains visible across several blocks.
    vec2 streetId=floor(p.xz/148.)+vec2(1.,2.);
    float nx=1.-step(.5,mod(streetId.x,5.));
    float nz=1.-step(.5,mod(streetId.y,3.));
    float arterials=road.x<road.y?nx:nz;
    float nightPatch=.25+.75*smoothstep(-.67,.33,quarter);
    vec3 street=mix(vec3(.025,.034,.041),vec3(.011,.015,.022),arterials)*(.78+.47*mottling);
    float dashed=step(.5,fract(along*.103))*stripe(crossStreet-3.9,.12,.19);
    float markings=stripe(crossStreet-6.99,.18,.17)+stripe(crossStreet,.28,.18)+dashed;
    float walk=stripe(max(road.x,road.y)-11.,1.75,.36)*step(.46,fract(crossStreet*.74));
    street+=vec3(.122,.113,.089)*min(1.,markings+walk)*close*(.39+.61*arterials);
    float edgeLight=stripe(crossStreet-8.2,.39,max(.45,streetBlur))*min(1.,.86/streetBlur);
    float sunPath=sunlightAtStreet();
    vec3 streetLight=mix(vec3(.51,.612,.779),vec3(1.127,1.006,.922),sunPath);
    float halfLane=mix(6.75,8.9,arterials);
    col=mix(street,plaza,smoothstep(halfLane-streetBlur,halfLane+streetBlur,crossStreet));
    col*=streetLight*(1.-.48*contact-.16*shadow);
    col+=vec3(.022,.016,.011)*edgeLight*(.29+.71*arterials)*nightPatch;
    float bulb=length(vec2(crossStreet-9.,mod(along+18.5,37.)-18.5));
    float lampCore=mix(exp(-.36*bulb),lamp(bulb*bulb,.09,pixel),smoothstep(.5,3.,pixel));
    vec3 streetBulbs=code.x==0.||code.x==3.?vec3(.207,.094,.033):vec3(.105,.143,.169);
    col+=streetBulbs*(.67*lamp(bulb*bulb,.018,pixel)+.37*lampCore)*nightPatch*(.38+.62*arterials);
    // Waterfront districts have a service road, loading yards on the
    // western side and a wider planted promenade on the eastern side.
    float frontage=span.x*.5-(code.x<.5?q.x:-q.x);
    if(code.x<1.5&&frontage<104.){
      float lane=frontage-36.;
      float boulevard=abs(lane);
      float median=stripe(abs(lane)-9.27,.54,.37);
      float zone=smoothstep(-.64,.59,quarter+.38*sin(p.z*.0104+5.1*code.x));
      float crosswalk=1.-smoothstep(7.74,8.33,road.y);
      float seam=step(.947,fract(p.z*.169))*close;
      vec3 stone=vec3(.087,.095,.102)*(.53+.4*mottling+.27*zone-.24*seam);
      float park=smoothstep(.57-.135*code.x,.78-.11*code.x,zone);
      vec3 garden=vec3(.028,.045,.038)*(.51+.71*mottling+.21*concreteTile*19.);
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
      paving+=vec3(.298,.123,.043)*lamp(light*light,.032,pixel);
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
    // Retaining structure reads at flight height before markings or cars.
    // Break the edge into yards, dock aprons and planted headlands.
    float cargo=smoothstep(-.55,.47,quarter+.44*sin(longSide*.0087+code.x*1.97));
    float rim=(1.-smoothstep(2.,39.+17.*cargo,wharf));
    float runoff=smoothstep(1.8,8.9,wharf)*(1.-smoothstep(16.,28.,wharf));
    vec3 deck=mix(vec3(.024,.041,.051),vec3(.067,.064,.055),cargo);
    deck*=.74+.45*mottling+concreteTile*4.;
    float grout=abs(mod(longSide+11.,22.)-11.);
    float piling=(1.-smoothstep(.65,1.25+streetBlur*.18,grout))*(1.-smoothstep(280.,2400.,dist));
    deck*=1.-.19*runoff-.14*piling;
    col=mix(col,deck*streetLight,rim*(.71+.25*cargo));
    vec3 toe=mix(vec3(.056,.069,.076),vec3(.092,.082,.065),cargo);
    col=mix(col,toe*(.64+.39*mottling),1.-smoothstep(.76,2.17,wharf));
    float mooring=length(vec2(wharf-2.6,mod(longSide+22.,44.)-22.));
    vec3 dockLamps=code.x==0.||code.x==3.||code.x==4.?vec3(.42,.21,.085):vec3(.095,.212,.263);
    float lights=wharf<64.?.31+.69*cargo:0.;
    col+=dockLamps*lamp(mooring*mooring,.032,pixel)*lights;

  }else{
    float tide=smoothstep(1.,4.+3.*(mottling-.48),p.y);
    float block=texture2D(concrete,vec2(longSide,p.y)/17.).r;
    float ribs=stripe(mod(longSide,11.)-5.5,.81,.3);
    col=mix(vec3(.014,.026,.024),vec3(.072,.069,.06),tide)*(.41+.46*mottling+11.*block);
    float fenders=.27+.73*smoothstep(.16,.84,.5+.5*sin(longSide*.0063+code.x*2.1));
    col*=1.-.57*ribs*fenders;
    col*=mix(vec3(.69,.81,.90),vec3(1.04,1.0,.91),tide);
    col+=vec3(.074,.063,.046)*smoothstep(7.23,7.68,p.y)*fenders;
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
    const a=point(i,-.5),b=point(i,.5),c=point(i+1,-.5),d=point(i+1,.5)
    indices.push(a,b,c,c,b,d)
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
    }
  }
  return props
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
  return trees
}

export function createQuays(group:T.Group,u:SurfaceUniforms,masonry:{value:T.Texture},owned:T.Texture[]):Select{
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
    towers.setColorAt(i,color.setRGB(b.kind,((i+1)*.6180339887)%1,solarHeights[i]))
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
