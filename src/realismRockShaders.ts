// Valley materials. Positions, normals and lighting inputs come from the actual
// terrain draw. No displacement, secondary collision surface or view-space UVs.
const geology = `
uniform sampler2D slabTex,slabN,screeTex,screeN,valleyField;
uniform float valleyDetail;
float reliefNoise(vec2 uv){return texture2D(noiseTex,uv).r;}
float grey(vec3 rgb){return dot(rgb,vec3(.28,.59,.13));}
vec2 valleyUV(vec2 p){return p/vec2(4096.,9216.)+.5;}
float valleyEdge(vec2 uv){
  vec2 inside=min(uv,1.-uv);
  return smoothstep(0.,.055,min(inside.x,inside.y));
}
float contactShadow(vec2 p){
  vec2 uv=valleyUV(p);
  return texture2D(valleyField,uv).r*valleyEdge(uv);
}
vec3 detailNormal(vec3 N,vec3 tilt){
  return normalize(N + tilt - N*dot(N,tilt));
}
// Project rock independently onto both vertical faces. The horizontal lobe
// uses scree. Keep OpenGL normal-map axes consistent with the three UV bases.
void stratum(vec3 point,vec3 N,vec3 scale,float blend,
             out vec3 slab,out vec3 grit,out vec3 tilt){
  vec3 w=abs(N);
  w*=w;w*=w;
  w/=max(.01,w.x+w.y+w.z);
  vec2 u=point.zy/scale.zy;
  vec2 v2=point.xy/scale.xy+vec2(.537,.187);
  vec2 plain=vec2(point.x,-point.z)/scale.xz;
  vec3 a=texture2D(slabTex,u).rgb;
  vec3 b=texture2D(slabTex,v2).rgb;
  // Cliffs with a light film of gravel keep vertical detail. This avoids
  // projecting flat, top-down moss onto the side of a kilometer-high tower.
  vec2 wall=w.xz/max(.0001,w.x+w.z);
  slab=a*wall.x+b*wall.y;
  vec2 ux=u*2.71+vec2(.31,.57),uz=v2*2.71;
  vec3 g=texture2D(screeTex,plain*1.92).rgb;
  vec3 c=texture2D(screeTex,ux).rgb;
  vec3 d=texture2D(screeTex,uz).rgb;
  grit=c*w.x+d*w.z+g*w.y;
  vec2 xN=texture2D(slabN,u).rg*2.-1.;
  vec2 zN=texture2D(slabN,v2).rg*2.-1.;
  vec2 yN=texture2D(screeN,plain*1.92).rg*2.-1.;
  if(valleyDetail>.5){
    xN=mix(xN,texture2D(screeN,ux).rg*2.-1.,blend);
    zN=mix(zN,texture2D(screeN,uz).rg*2.-1.,blend);
  }
  tilt=vec3(0.,xN.yx)*w.x+vec3(zN,0.)*w.z+vec3(yN.x,0.,-yN.y)*w.y;
}
vec3 valleyLight(vec3 base,vec3 N,vec3 shaped,vec3 field,float sky,float occlusion){
  float vis=field.g;
  float exposure=clamp(.32+.64*sky+.12*N.y,.22,1.);
  float indirect=mix(.74,1.,vis)*exposure;
  float lambert=max(0.,dot(shaped,sun));
  float sunlight=lambert*(.055+.945*vis);
  float shaded=occlusion*(1.-.54*field.b);
  vec3 ambient=biome==CANYON?vec3(.448,.451,.598):vec3(.293,.479,.581);
  vec3 direct=biome==CANYON?vec3(2.24,1.63,1.08):vec3(2.59,2.28,1.49);
  vec3 bounce=biome==CANYON?vec3(.12,.053,.026):vec3(.029,.044,.03);
  vec3 illumination=ambient*indirect+direct*sunlight+bounce*(1.-max(0.,N.y));
  return base*illumination*shaded;
}
`

export const valleyLand=geology+`
varying vec3 n;
void main(){
  vec3 N=normalize(n), ray=v-cameraPosition;
  float dist=length(ray);
  vec3 relief=texture2D(shelf,v.xz/24000.+.5).rgb;
  vec2 uv=v.xz+v.y*vec2(.42,-.35);
  float broad=reliefNoise(uv/2360.);
  float fleck=reliefNoise(uv/312.+.24);
  float spice=reliefNoise(uv/51.);
  float trace=dot(v.xz,vec2(.689,.742));
  float joint=reliefNoise(vec2(trace/335.,v.y/2060.)+.041*broad);
  float crack=reliefNoise(vec2((v.x-.718*v.z)/107.,v.y/1150.)+.014*fleck);
  float stain=joint+.41*(crack-.46)+.26*(spice-.47);
  float dip=v.y+.019*v.x+.013*v.z+13.*(broad-.47)+1.75*(fleck-.45);
  float layer=reliefNoise(vec2(trace/2820.,dip/303.));
  float seams=reliefNoise(vec2(trace/1210.,dip/62.));
  vec3 W=v+vec3((joint-.48)*7.+(fleck-.46)*3.,dip-v.y,(broad-.49)*18.+(spice-.45)*.56);
  float ledge=N.y+.42*(fleck-.46)+.21*(spice-.46);
  float low=1.-smoothstep(1.,18.,v.y);
  float reach=1.-smoothstep(155.,1720.,dist);
  vec3 tone,grain,bump,albedo;
  float ao;
  if(biome==CANYON){
    // Regional bedding, darker desert varnish in the hanging joints, and
    // resistant pale seams that are exposed only on part of a given bed.
    float shelfRock=smoothstep(.53,.91,ledge+.15*(layer-.48));
    float fan=low*smoothstep(.17,.65,ledge);
    float soil=max(shelfRock,fan);
    stratum(W,N,vec3(128.,95.,151.),.32+.26*soil,tone,grain,bump);
    float sand=smoothstep(.24,.75,.67*layer+.33*broad+.19*(seams-.48));
    vec3 clay=mix(vec3(.278,.075,.038),vec3(.522,.207,.091),sand);
    // De-correlate the conspicuous cliff blocks at a second, non-integer
    // wavelength. This also carries the large asymmetrical escarpment faces.
    vec2 deepUV=vec2(W.x*.67-W.z*.83+18.*joint,dip+7.*layer)/vec2(371.,263.);
    vec3 deep=texture2D(slabTex,deepUV+.27).rgb;
    float breccia=smoothstep(.24,.64,joint+.19*(seams-.47));
    vec3 fracture=clamp(mix(tone,deep,.24+.43*breccia)*vec3(4.57,10.51,26.8),.19,2.4);
    vec3 scree=clamp(grain*vec3(4.28,6.8,11.25),.23,2.35);
    float dark=smoothstep(.51,.79,stain+.34*(.47-layer));
    float pale=smoothstep(.585,.704,seams+.26*(broad-.5)+.11*(crack-.5));
    float oxide=1.-smoothstep(.239,.43,joint+.28*(fleck-.45));
    clay=mix(clay,vec3(.164,.061,.046),dark*.67);
    float vertical=reliefNoise(vec2((v.x+.54*v.z+8.*crack)/103.,v.y/1830.));
    float jointEdge=1.-smoothstep(.19,.33,vertical+.08*(.49-fleck));
    clay*=1.-.27*jointEdge;
    clay=mix(clay,vec3(.61,.344,.179),pale*.53);
    // Ironstone and pale calcite lie in the same dipping beds as the
    // outcrop. Break the deposit across gullies rather than drawing stripes.
    float rust=smoothstep(.36,.71,layer+.22*(joint-.5));
    float ridge=1.-smoothstep(.018,.069,abs(fract(dip/93.+.21*layer)-.42));
    clay*=mix(vec3(.92,.92,1.),vec3(1.24,.884,.712),rust);
    clay=mix(clay,vec3(.61,.354,.202),ridge*breccia*(1.-soil)*.57);
    clay*=1.-.33*oxide;
    clay*=fracture*(.79+.29*fleck+.18*seams);
    clay*=mix(vec3(1.),scree,.28+.24*reach);
    vec3 talus=mix(vec3(.301,.127,.059),vec3(.515,.279,.129),smoothstep(.3,.68,broad));
    albedo=mix(clay,talus*scree*(.64+.69*fleck),soil);
    ao=(.81+.19*smoothstep(.08,.37,grey(albedo)))*(.89+.22*spice);
    bump*=.69+.35*reach;
  }else{
    // Damp quartz sandstone: a dark joint network, broken sun-bleached ribs
    // and vegetation rooted on shoulders, not uniform green stripes.
    float ribs=smoothstep(.23,.70,stain+.37*(fleck-.47));
    float flute=reliefNoise(vec2((v.x-.71*v.z+3.*fleck)/91.,dip/2890.));
    float recess=1.-smoothstep(.225,.37,flute+.23*(seams-.46));
    float flow=reliefNoise(vec2(trace/145.,dip/1760.)+.025*joint);
    float wet=smoothstep(.42,.69,flow+.22*(broad-.44)+.21*(seams-.47));
    float lichen=smoothstep(.34,.71,ledge+.48*(joint-.47)+.28*(seams-.47)+.22*wet);
    stratum(W,N,vec3(148.,240.,137.),.43+.48*lichen,tone,grain,bump);
    float mineral=clamp(grey(tone)*13.45,.29,1.95);
    float fracture=clamp(grey(grain)*10.45,.23,2.44);
    float pockets=clamp((grain.g-grain.b)*8.4,.0,1.);
    float moss=max(lichen,smoothstep(.46,.74,stain+.28*wet+.54*(fleck-.46))*
                   smoothstep(.03,.33,pockets+.64*(N.y-.32))*.81);
    vec3 rock=mix(vec3(.079,.092,.098),vec3(.412,.364,.281),ribs);
    rock*=min(1.84,mineral*(.77+.50*seams));
    rock*=.58+.42*fracture;
    rock*=1.-.46*recess;
    rock=mix(rock,rock*vec3(.42,.566,.67),wet);
    vec3 fern=mix(vec3(.017,.076,.049),vec3(.188,.267,.071),
                  smoothstep(.24,.76,broad+.47*(fleck-.48)));
    fern*=clamp(.32+.66*fracture,.31,1.82)*(.75+.55*spice);
    fern*=mix(vec3(1.),vec3(.65,.86,.58),pockets);
    float gardens=smoothstep(.16,.61,ledge+.39*(seams-.47)+.52*(pockets-.3));
    albedo=mix(rock,fern,max(moss,gardens*.92));
    ao=.72+.25*smoothstep(.14,.59,flow)+.1*spice;
    bump*=.66+.19*reach;
  }
  // Attenuate sub-pixel normal detail gradually. Keep broad strata at range.
  vec3 shaped=detailNormal(N,bump*mix(.30,1.,reach));
  float clear=.59+.41*max(0.,N.y);
  float footprint=contactShadow(v.xz)*smoothstep(.12,.64,N.y);
  vec3 col=valleyLight(albedo,N,shaped,relief,clear,ao*(1.-.54*footprint));
  gl_FragColor=vec4(haze(col*shadows(),ray),1.);
  #include <colorspace_fragment>
}`

export const dryWash=geology+`
uniform sampler2D gritTex,gritN;
void main(){
  vec2 p=v.xz;
  vec3 d=v-cameraPosition;
  float l=length(d);
  vec3 field=texture2D(shelf,p/24000.+.5).rgb;
  float grade=reliefNoise(p*vec2(.00049,.00034));
  float meander=340.*sin(.00082*p.y+.30)+68.*sin(.0027*p.y+1.5);
  float u=p.x-meander;
  float fill=reliefNoise(vec2(u/730.,p.y/1330.));
  float fine=reliefNoise(p/172.);
  float dust=reliefNoise(p/32.);
  float line=u+207.*(grade-.46)+56.*(fill-.47)+13.*(fine-.48);
  float gravel=reliefNoise(vec2(line/121.,p.y/730.)+fill*.035);
  float offshoot=line+69.*sin(.006*p.y+1.6*fill)+84.*(gravel-.48);
  float braid=line-79.*sin(.0043*p.y+1.4*grade)+32.*(fill-.46);
  float swale=min(abs(offshoot),abs(braid)*1.53)+2.*(dust-.45);
  float trail=1.-smoothstep(1.,12.,abs(swale-21.)+7.*(fine-.47));
  float pale=1.-smoothstep(5.,29.,swale+19.*(gravel-.46));
  float bed=1.-smoothstep(32.,168.,abs(line)+103.*(fine-.47));
  float fan=smoothstep(.41,1.,field.r+.29*(fill-.47));
  float stones=smoothstep(.28,.73,.56*fine+.27*fill+.17*dust+.24*fan);
  vec2 q=p+vec2(fill,grade)*7.+vec2(.94,-1.4)*fine;
  vec3 chips=texture2D(gritTex,q/43.).rgb;
  vec2 rotated=mat2(.8,-.6,.6,.8)*q;
  vec3 fines=texture2D(gritTex,rotated/8.21).rgb;
  vec3 rudite=texture2D(slabTex,q/210.+.19).rgb;
  float nearGrit=1.-smoothstep(54.,460.,l);
  float rock=clamp(grey(chips)*4.88,.31,2.07);
  float pebbles=clamp(grey(fines)*4.74,.31,1.97);
  vec3 sand=mix(vec3(.347,.154,.061),vec3(.661,.422,.214),smoothstep(.18,.72,grade));
  vec3 bar=mix(vec3(.355,.165,.071),vec3(.656,.442,.264),pale);
  vec3 base=mix(sand,bar,bed);
  base=mix(base,vec3(.271,.128,.073)+rudite*.47,stones*(.71+.18*fan));
  base=mix(base,vec3(.271,.123,.062),trail*(.54+.28*gravel));
  float broken=grey(texture2D(screeTex,q/139.).rgb);
  base*=mix(1.,rock,.32+.47*stones)*mix(1.,pebbles,.79*nearGrit);
  base*=.74+1.64*broken;
  base*=clamp(.43+.42*fill+.38*fine+.31*dust+.12*gravel,.58,1.31);
  vec2 normal=texture2D(gritN,q/43.).rg*2.-1.;
  if(valleyDetail>.5)normal+=.34*(texture2D(gritN,rotated/8.21).rg*2.-1.)*nearGrit;
  // Raked sand on exposed terraces. Fade unresolved ripples smoothly;
  // leave the stony wash, runoff braids and baked shadows intact.
  float rake=18.*fill+17.*fine+6.*gravel+1.92*dust;
  float phase=dot(p,vec2(1.19,-.38))+rake;
  float resolving=1.-smoothstep(.55,3.03,fwidth(phase));
  float patches=smoothstep(.32,.66,.51*fill+.49*gravel+.32*(fine-.48));
  float dunes=(1.-.92*bed)*(1.-.71*stones)*(1.-.61*fan)*patches;
  float ripples=sin(phase)+.49*sin(phase*2.+.71);
  normal+=vec2(.209,-.073)*ripples*dunes*resolving;
  float duneFace=sin(.052*phase+8.62*grade+7.9*gravel);
  base*=1.+.104*dunes*duneFace+.028*ripples*dunes*resolving;
  vec3 shaped=normalize(vec3(normal.x*.245,1.,normal.y*.245));
  float ao=(1.-.61*contactShadow(p))*(1.-.15*fan);
  vec3 col=valleyLight(base,vec3(0.,1.,0.),shaped,field,1.,ao);
  gl_FragColor=vec4(haze(col*shadows(),d),1.);
  #include <colorspace_fragment>
}`

export const stoneCreek=geology+`
// Trace the creek reflection against the same sampled tower heights used for
// the surrounding scenery. This only runs inside the narrow river ribbon.
vec3 rockReflection(vec3 ray,float wet){
  vec3 color=mix(vec3(.41,.60,.655),vec3(.945,.766,.514),pow(max(dot(ray,sun),0.),7.));
  if(valleyDetail<.5||overhead>.5)return color*.72;
  float meters=18.,enclosed=.0;
  for(int i=0;i<13;++i){
    vec2 p=v.xz+ray.xz*meters;
    vec2 uv=valleyUV(p);
    float footprint=clamp(log2(meters*.038),1.,6.);
    float h=textureLod(valleyField,uv,footprint).g*2200.*valleyEdge(uv);
    float silhouette=smoothstep(-.205,.35,h/meters-max(.04,ray.y));
    enclosed=max(enclosed,silhouette/(1.+.00058*meters));
    meters=meters*1.41+8.;
  }
  float glare=max(0.,dot(-ray.xz,sun.xz));
  vec3 shade=mix(vec3(.019,.057,.057),vec3(.249,.257,.168),glare*wet);
  return mix(color,shade,enclosed);
}
void main(){
  vec2 p=v.xz;
  vec3 d=v-cameraPosition;
  float l=length(d);
  vec3 field=texture2D(shelf,p/24000.+.5).rgb;
  float wet=reliefNoise(p*.0014);
  float hills=reliefNoise(p*.00039);
  float grain=reliefNoise(p*.022);
  float bed=-101.-245.*cos(p.y*.00183)+62.*sin(p.y*.00383);
  float off=p.x-bed+41.*(wet-.48)+13.*(grain-.5);
  float reach=28.+36.*hills+12.*sin(p.y*.01);
  float shore=abs(off)-reach;
  float coarse=reliefNoise(vec2(off/109.,p.y/454.));
  float flow=reliefNoise(p/224.);
  float openGround=smoothstep(.25,.76,hills+.42*(flow-.47)+.24*(grain-.48));
  vec2 uv=p+vec2(hills,wet)*19.+flow*1.84;
  vec3 cover=texture2D(screeTex,uv/122.).rgb;
  vec3 earth=texture2D(slabTex,uv/37.).rgb;
  float detail=clamp(grey(cover)*10.85,.25,2.25);
  float pebbles=clamp(grey(earth)*13.6,.56,1.75);
  float gravel=smoothstep(.26,.68,coarse+.26*(wet-.48)+.24*(pebbles-1.));
  vec3 woodland=mix(vec3(.025,.087,.051),vec3(.18,.274,.066),openGround);
  woodland*=mix(.31+detail*.74,.18+.89*pebbles,.28)*(.53+.51*wet+.48*grain);
  vec3 gravelColor=mix(vec3(.149,.13,.086),vec3(.452,.402,.266),gravel)*pebbles;
  float bank=shore+24.*(coarse-.48)+7.*(grain-.48)+19.*(hills-.46);
  vec3 base=mix(gravelColor,woodland,smoothstep(3.,27.,bank));
  float contact=contactShadow(p);
  vec2 tilt=texture2D(screeN,uv/122.).rg*2.-1.;
  vec3 norm=normalize(vec3(tilt.x*.49,1.,tilt.y*.49));
  vec3 col=valleyLight(base,vec3(0.,1.,0.),norm,field,1.,1.-.65*contact);
  if(shore<3.){
    vec2 wind=vec2(.038,.094)*tm;
    float run=reliefNoise(p*vec2(.026,.009)+wind*.58);
    float curl=reliefNoise(p*vec2(.019,.046)+wind);
    float ripples=reliefNoise(p*vec2(.061,.138)+wind*1.52);
    vec2 wave=vec2(run-.47,curl-.47)+.39*(ripples-.46);
    float fresnelDepth=smoothstep(0.,23.,-shore+6.*(flow-.46));
    vec3 N=normalize(vec3(.25*wave.x,1.,.14*wave.y));
    vec3 viewRay=normalize(d);
    vec3 ray=reflect(viewRay,N);
    float fres=pow(1.-clamp(dot(-viewRay,N),0.,1.),3.);
    vec3 bedTone=mix(gravelColor*vec3(.55,.85,.71),vec3(.005,.197,.148),fresnelDepth);
    vec3 water=bedTone*mix(vec3(.45,.75,.77),vec3(.98,1.05,.86),field.g)*(.77+.55*flow);
    vec3 reflection=rockReflection(ray,wet);
    water=mix(water,reflection,.087+.45*fres);
    water*=.894+.224*ripples;
    water+=vec3(.83,.74,.57)*pow(max(dot(ray,sun),0.),190.)*field.g;
    float foam=(1.-smoothstep(.45,3.,abs(shore+2.4)))*smoothstep(.465,.76,run+.72*wave.y);
    // The riffles curl around submerged shoals on the outside of bends.
    float eddy=sin(.44*off+.25*p.y+12.*flow+3.3*curl+1.52*tm);
    float shoal=smoothstep(.46,.73,coarse+.31*(flow-.45))*(1.-smoothstep(12.,32.,-shore));
    float riffle=shoal*smoothstep(.28,.93,eddy)*smoothstep(.47,.76,run+.29*wave.y);
    water+=vec3(.019,.104,.063)*shoal;
    water=mix(water,vec3(.61,.83,.74),min(.84,foam*.61+riffle*.49));
    water*=(1.-.26*contact)*(1.-.37*field.b);
    col=mix(col,water,1.-smoothstep(-.76,1.2,shore));
  }
  gl_FragColor=vec4(haze(col*shadows(),d),1.);
  #include <colorspace_fragment>
}`
