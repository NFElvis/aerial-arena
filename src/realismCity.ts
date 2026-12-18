import * as T from 'three'
import {harbour} from './victoria/blocks.ts'
import {scatter} from './scatter.ts'
import {atlasSpan,frontage,harbourAtlas,makeLandmarks,placeBuilding} from './harbourCrown.ts'
import {installFront} from './harbourFront.ts'
import {promenade} from './victoria/streetLife.ts'
import type {SurfaceUniforms,Select} from './realismSettlement.ts'

// Bay lighting is tied to neighbourhoods and the choice of curtain wall.
// Each pass uses the same family, hue and crown threshold.
export const districtLighting=`
vec3 districtLight(float x,float family,float height){
  vec3 light=x<0.?vec3(1.48,.55,.134):vec3(.141,.891,1.52);
  if(family==3.)light=vec3(1.18,.31,.179);
  if(family==6.)light=vec3(.46,.344,1.09);
  if(family>=7.)light=family==8.?vec3(.54,.873,1.66):vec3(1.14,1.18,1.68);
  return light*smoothstep(64.,156.,height);
}
`

export const cityFoothills=`
    // Preserve rough ridge shadows even at sunset. Forest receives
    // separate warm and cool light on opposing slopes. Broad ravines,
    // individual stands and the crown scale have independent variation.
    vec2 valley=v.xz*.000217+vec2(v.y*.00037,v.y*.00019);
    vec3 groveSeed=texture2D(noiseTex,valley).rgb;
    float thicket=texture2D(noiseTex,valley*5.7+grain.rr*.073).r;
    float understory=texture2D(noiseTex,v.xz*.00263+.034*vec2(strata,canopy)).r;
    float crag=smoothstep(.16,.47,1.-norm.y+.39*(thicket-.49));
    float canopyMask=smoothstep(.17,.86,groveSeed.r*.48+understory*.68+.36*(b.g-.47));
    vec3 forest=mix(vec3(.009,.019,.042),vec3(.047,.086,.086),canopyMask);
    vec3 ridge=mix(vec3(.036,.044,.062),vec3(.227,.186,.147),smoothstep(.25,.78,strata));
    col=mix(forest,ridge,crag);
    col*=.61+.79*thicket+1.01*(grain.g-.48)+.42*(grit.b-.46);
    float skyward=smoothstep(.52,.96,norm.y)*(.53+.47*vis);
    col*=vec3(.16,.256,.43)+vec3(.21,.326,.51)*skyward+vec3(2.31,1.08,.612)*sunlit*(.08+.92*vis);
    vec2 districtUV=v.xz/${atlasSpan.toFixed(1)}+.5;
    vec4 urban=texture2D(grove,districtUV);
    vec3 suburb=textureLod(grove,districtUV,3.57).rgb;
    float lowland=1.-smoothstep(35.,191.,v.y);
    float plaza=smoothstep(.13,.87,urban.r+.44*(grain.r-.5)+.31*(grit.g-.5)+.34*suburb.r)*(.54+.46*lowland);
    vec3 paving=mix(vec3(.014,.025,.042),vec3(.103,.089,.079),a.r);
    paving*=.26+.72*chips.r+.46*b.r+.38*c.g;
    vec3 lane=vec3(.009,.015,.023)*(.63+.69*c.r);
    vec3 town=mix(paving,lane,smoothstep(.31,.76,urban.g));
    town*=(.66+.55*vis*sunlit)*(1.-.67*smoothstep(.0,.16,urban.a));
    vec3 estateLight=mix(vec3(.34,.29,.24),vec3(1.16,.386,.052),smoothstep(.18,.76,b.r));
    town+=estateLight*urban.b*(.16+.72*fleck)*(.26+.74*vis)*(.84-.49*urban.g);
    col=mix(col,town,max(plaza,urban.g));
    // Let the light spill into adjacent wooded slopes and small parks.
    col+=vec3(.164,.047,.009)*(suburb.b+suburb.g*.18)*(.25+.75*lowland);
    float residential=smoothstep(.018,.215,suburb.r)*(1.-smoothstep(133.,258.,v.y));
    float ascending=v.y-93.-31.*sin(.0029*v.z+.0015*v.x)-16.*sin(.0047*v.x-.0067*v.z);
    float lamps=(1.-smoothstep(.38,1.35+fwidth(ascending),abs(ascending)))*smoothstep(.34,.73,grain.r);
    col+=vec3(.91,.317,.059)*lamps*(1.-urban.r)*residential;
    // Seawalls follow the submerged half of the actual slope. Include
    // the narrow reclaimed breakwaters beyond the landmark district.
    if(v.x> -312.&&v.x< -201.&&abs(v.z)<185.){
      vec2 p=v.xz+vec2(261.,0.);
      float pathDist=min(abs(p.x+12.),min(abs(p.x-16.),abs(p.x-36.)));
      float beam=abs(mod(p.y+7.,16.)-8.);
      float halo=exp(-.038*(beam*beam+pathDist*pathDist));
      float plazaTile=step(.083,fract(p.x/4.3))*step(.092,fract(p.y/4.5));
      col*=.76+.285*plazaTile;
      col+=vec3(.44,.187,.049)*halo*(1.-smoothstep(151.,180.,abs(p.y)));
    }
    float seawall=1.-smoothstep(3.27,4.18,v.y);
    float port=1.-smoothstep(2200.,3810.,length(v.xz*vec2(1.35,.88)));
    float wall=seawall*max(port,.71*residential);
    float waterLine=smoothstep(.35,1.9,v.y);
    float course=step(.06,fract(.367*v.y))*(.51+.45*chips.g);
    col=mix(col,vec3(.053,.071,.104)*course*(.42+.7*waterLine),wall);
    float wallFootprint=max(.14,fwidth(v.y));
    float lightLine=1.-smoothstep(.06,.38+wallFootprint,abs(v.y-2.92));
    float bead=.35+.65*smoothstep(.24,.79,grit.r);
    col+=vec3(.94,.371,.071)*lightLine*wall*bead*min(1.,.99/wallFootprint);
`

export const cityWater=`
   // Low-angle reflection of the actual skyline, the quiet inner fairway
   // and a short, broken apron of light restricted to the new coastline.
   color=color*vec3(.178,.168,.265)+vec3(.003,.007,.018);
   vec3 cityLight=mix(cloud,cloud.bgr,.091);
   color+=cityLight*blocked*(.097+.51*fres)*(.39+.91*pattern+.29*br.x);
   float sunward=pow(max(dot(refl,normalize(vec3(.55,.1,-.79))),0.),7.);
   vec3 evening=mix(vec3(.028,.014,.071),vec3(.408,.099,.056),sunward);
   color+=evening*(.089+.92*fres)*(1.-blocked)*(.54+.55*wind);
   float shoalEdge=smoothstep(.765,1.,depth);
   float flecks=texture2D(noiseTex,v.xz*.003+tm*.001).r;
   float rip=texture2D(noiseTex,vec2(v.z*.0035+.12*ripple.x+.03*br.x,v.x*.00074+.057*br.y)).r;
   float spray=smoothstep(.35,.79,rip+.35*ripple.y+.49*(flecks-.35));
   vec3 promenade=mix(vec3(1.25,.461,.079),vec3(.223,.611,.872),step(.0,v.x));
   float port=1.-smoothstep(1700.,3900.,length(v.xz*vec2(1.26,.82)));
   color+=promenade*shoalEdge*spray*port*(.053+.47*fres);
   // Ripples shed along the Kowloon and Central ferry slips. Only two
   // bounded neighbourhoods affect the water, never the open channel.
   vec2 dock=v.x<0.?v.xz-vec2(-752.,469.):v.xz-vec2(399.,1139.);
   float quay=length(dock*vec2(.84,.7));
   if(quay<196.){
     vec2 slip=v.x<0.?dock.yx:dock.xy*vec2(-1.,1.);
     float ray=length(slip*vec2(.87,.41))+5.2*br.x+14.*rip+2.9*ripple.x;
     float arc=sin(ray*.56-tm*1.88);
     float wake=smoothstep(.32,.91,arc)*(1.-smoothstep(0.,189.,quay));
     color+=vec3(.113,.149,.179)*wake*spray*smoothstep(.37,.84,flecks+.25*ripple.y);
   }
   color+=vec3(.146,.067,.023)*glare;
`

const blockVS=`
varying vec3 p,n,q;
flat varying vec3 span,code;
flat varying float sideX;
void main(){
 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 code=instanceColor;
 sideX=abs(normal.x);
 q=position*span;
 p=(instanceMatrix*vec4(position,1.)).xyz;
 n=normalize(mat3(instanceMatrix)*normal);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const towerFS=districtLighting+`
varying vec3 p,n,q;
flat varying vec3 span,code;
flat varying float sideX;
uniform sampler2D parcels,concrete,sky;
uniform float tm,overhead;
uniform vec3 sun;
float hash(vec2 u){
  vec3 seed=fract(u.xyx*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  return fract((seed.x+seed.y)*seed.z);
}
float skyline(vec3 ray,float stepSize){
  vec3 test=p+ray*stepSize;
  float h=textureLod(parcels,test.xz/${atlasSpan.toFixed(1)}+.5,.58).a*510.;
  return 1.-smoothstep(h-11.,h+5.,test.y);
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
void main(){
  float family=code.x;
  float seed=code.y;
  float shadow=1.-skyline(sun,53.);
  float facing=max(dot(sun,n),0.);
  float sunset=facing*(.1+.9*shadow);
  float groundMask=smoothstep(0.,48.,p.y-code.z);
  float height=span.y-code.z;
  float top=span.y-p.y;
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
    float side=sideX>.5?q.z:q.x;
    float width=sideX>.5?span.z:span.x;
    float horizontal=side+width*.5;
    float brick=float(family==2.||family==5.);
    float balcony=float(family==3.||family==6.);
    float glass=1.-max(brick,balcony);
    float floors=max(4.,floor(height/(3.43+.73*seed+.36*glass)));
    float bays=max(5.,floor(width/(2.24+seed+.91*brick+.49*balcony)));
    vec2 grid=vec2(horizontal*bays/width,(p.y-code.z)*floors/height);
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
    float lit=smoothstep(.61,.73,.383*row+.558*room+.136*blind);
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
    float resolved=mix(.041+.046*seed,office,suiteCover);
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
    if(p.y<code.z+5.){
      float plinth=1.-smoothstep(.3,1.,p.y-code.z);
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
    if(height>73.&&family!=2.&&seed>.48){
      vec3 circuit=districtLight(p.x,family,height);
      float rim=stripe(top-3.62,1.13,.45+.54*footprint.y)*min(1.,2.4/footprint.y);
      float pool=exp(-.118*abs(top-3.62));
      float profile=rim+.17*pool;
      if(family==4.||family==0.){
        float distanceToEdge=width*.5-abs(side);
        float blade=stripe(distanceToEdge-3.,.67,.35+.55*footprint.x)*min(1.,1.63/footprint.x);
        profile+=smoothstep(height*.34,height*.91,p.y-code.z)*(.58*blade+.073*exp(-.13*distanceToEdge));
      }else if(family==3.||family==6.){
        profile+=.61*stripe(top-12.6,.67,.3+.54*footprint.y)*min(1.,1.4/footprint.y);
      }
      col+=circuit*profile*(.42+.38*seed);
    }
  }
  gl_FragColor=vec4(air(col),1.);
  #include <colorspace_fragment>
}`

export function createQuays(group:T.Group,u:SurfaceUniforms,masonry:{value:T.Texture}){
  const {houses}=harbour()
  installFront(group,u)
  group.add(makeLandmarks())
  const map=harbourAtlas()
  const {sun,sky,overhead,tm}=u
  const uniforms={sun,sky,overhead,tm,parcels:{value:map},concrete:masonry}
  const material=new T.ShaderMaterial({uniforms,vertexShader:blockVS,fragmentShader:towerFS})
  const towers=new T.InstancedMesh(new T.BoxGeometry(),material,houses.length)
  towers.name='维港街区'
  group.add(towers)
  const matrix=new T.Matrix4(),color=new T.Color()
  houses.forEach((b,i)=>{
    towers.setMatrixAt(i,placeBuilding(b,matrix))
    towers.setColorAt(i,color.setRGB(frontage(b),((i+1)*.6180339887)%1,b.base))
  })
  const visible=scatter(towers,344,145)
  const street=promenade(group,u)
  const select:Select=(eye,frustum,top,quality)=>{
    visible(eye,frustum,Infinity)
    street(eye,frustum,top,quality)
  }
  return {map,select}
}
