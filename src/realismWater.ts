import * as T from 'three'
import {beacon,landscapes} from './terrain.ts'
import {arenaIds} from './catalog.ts'

// Three CC0 scan signals packed as data, not sRGB colour. R: broken slabs,
// G: exposed limestone, B: gravel and grass. See the water texture credits.
declare const REALISM_MAP_TILES:Record<string,string>
export function waterUniforms(renderer:T.WebGLRenderer,ready?:()=>void){
  const url=typeof REALISM_MAP_TILES==='undefined'?undefined:REALISM_MAP_TILES['water/island-facies']
  const tile=url?new T.TextureLoader().load(url,ready):
    new T.DataTexture(new Uint8Array([117,118,93,255]),1,1,T.RGBAFormat)
  if(!url)tile.needsUpdate=true
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  tile.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
  return {swFacies:{value:tile}}
}

// The height bake clips at -90m, so depth alone creates a razor-thin white
// border at every cliff. Reuse its free alpha channel for signed distance
// from the *actual* waterline. Sub-cell zero crossings preserve narrow coves.
// Seed and sweep once per map load, never in the frame loop or simulation.
const offshore=320,span=384
export function waterline(depth:Uint8Array,relief:Float32Array,n:number){
  const pitch=24000/n,far=offshore/pitch+1,d=new Float32Array(n*n)
  d.fill(far)
  const edge=(a:number,b:number)=>{
    const h=relief[a],k=relief[b]
    if((h>=0)===(k>=0))return
    const t=h/(h-k)
    d[a]=Math.min(d[a],t)
    d[b]=Math.min(d[b],1-t)
  }
  for(let j=0,i=0;j<n;j++)for(let x=0;x<n;x++,i++){
    if(x)edge(i-1,i)
    if(j)edge(i-n,i)
  }
  // Mirrored eight-neighbour chamfer, distances in grid cells.
  for(const step of [1,-1]){
    for(let y=0,i=step===1?0:n*n-1;y<n;y++)for(let x=0;x<n;x++,i+=step){
      let s=d[i]
      if(x)s=Math.min(s,d[i-step]+1)
      if(y){
        const prev=i-step*n
        s=Math.min(s,d[prev]+1)
        if(x)s=Math.min(s,d[prev-step]+Math.SQRT2)
        if(x+1<n)s=Math.min(s,d[prev+step]+Math.SQRT2)
      }
      d[i]=s
    }
  }
  for(let i=0;i<d.length;i++){
    const metres=d[i]*pitch*(relief[i]<0?1:-1)
    depth[4*i+3]=Math.round(255*Math.max(0,Math.min(1,(offshore-metres)/span)))
  }
}

// Share vent footprints with the existing caldera mesh and smoke. Different
// principal spills face into different sectors, with a shorter reverse lobe.
const vents=landscapes.caldera.filter(i=>i[6]===3)
// Direction, side branch offset, fork position, reach and activity.
const spills=[
  [2.46,.171,.21,.91,.97], [.26,-.099,.43,.82,.80],
  [-2.57,-.195,.19,.72,.68], [1.09,.038,.36,.92,1.02]
]
const waterCones=vents.map(([x,z,rx,rz],i)=>{
  const [turn,...flow]=spills[i%spills.length]
  return `{
    vec2 swQ=(v.xz-vec2(${x.toFixed(1)},${z.toFixed(1)}))/vec2(${rx.toFixed(1)},${rz.toFixed(1)});
    if(dot(swQ,swQ)<dot(swCone,swCone)){
      swCone=swQ; swAxis=vec2(${Math.cos(turn).toFixed(5)},${Math.sin(turn).toFixed(5)});
      swPhase=${(i*2.33).toFixed(2)}; swFlow=vec4(${flow.map(n=>n.toFixed(3)).join(',')});
    }
  }`
}).join('\n')

// Filter the narrow bridge shadow by projected pixel footprint. A single
// point sample broke into a dashed line when viewed from just over sea level.
export const waterShadows=`
 if(biome==COAST){
   vec2 swPixel=max(vec2(4.),.56*fwidth(v.xz));
   if(dh>0.&&abs(v.z-bridge.x)<400.){
     vec2 swQ=v.xz+sun.xz*dh/sun.y;
     float swEdge=max(bridge.z-swQ.x,swQ.x-bridge.w);
     float swDeck=swQ.y-bridge.x;
     float swCovered=max(0.,min(swDeck+swPixel.y,24.)-max(swDeck-swPixel.y,-24.));
     f=max(f,swCovered/(2.*swPixel.y)*(1.-smoothstep(-swPixel.x,swPixel.x,swEdge)));
   }
   vec2 swFoot=v.xz-vec2(${beacon.x.toFixed(1)},${beacon.z.toFixed(1)});
   if(dot(swFoot,swFoot)<78000.){
     float swLen=max(0.,-dot(swFoot,sun.xz)/dot(sun.xz,sun.xz));
     float swY=v.y+swLen*sun.y-${beacon.y.toFixed(3)};
     float swRad=length(swFoot+sun.xz*swLen);
     float swShadow=(1.-smoothstep(5.,9.,swRad))*smoothstep(-12.,.2,swY)*(1.-smoothstep(45.,54.,swY));
     float swContact=1.-smoothstep(10.8,17.8,length(swFoot));
     f=max(f,.7*max(swShadow,swContact));
   }
 }
`

export const waterLand=`
 if(biome==COAST||biome==CALDERA){
   // World projections keep mineral fractures attached to vertical faces.
   // A second rotated octave of the mapped terrain breaks tile repetition.
   vec2 swShift=vec2(11.*(a.r-.48),9.*(b.r-.48));
   vec3 swWall=mix(texture2D(swFacies,(rockUV+swShift)/175.).rgb,
                   texture2D(swFacies,(sideUV-swShift)/175.+.39).rgb,axis);
   vec3 swFloor=texture2D(swFacies,(v.xz+swShift)/201.).rgb;
   vec3 swBed=mix(swWall,swFloor,smoothstep(.41,.88,norm.y));
   vec2 swLedge=vec2(.88*v.x+.48*v.z,.78*v.y+.32*v.z-.16*v.x);
   vec3 swMacro=texture2D(swFacies,swLedge/519.+.015*vec2(b.r,a.r)).rgb;
   vec3 swSmall=texture2D(swFacies,(v.xz+v.y*vec2(.41,-.64))/53.).rgb;
   float swGravel=swSmall.b-.365;
   float swScarp=(swBed.g-.465)+.49*(swMacro.g-.465);
   float swBlock=swBed.r-.46+.46*(swMacro.r-.46);
   float swHeight=.29*swScarp+.18*swBlock+.14*swGravel;
   vec3 swGradient=(tx*dFdx(swHeight)+ty*dFdy(swHeight))*sign(det)/max(.0001,abs(det));
   float swGrainScale=.65+.35*smoothstep(5.,26.,v.y);
   vec3 swNormal=normalize(mix(norm,shaped,swGrainScale)-clamp(swGradient,vec3(-.30),vec3(.30))*reach*swGrainScale);
   float swLit=max(0.,dot(sun,swNormal))*(.12+.88*vis);
   float swWet=1.-smoothstep(.15,2.1+1.9*b.r,v.y+swGravel*.95);
   float swWash=1.-smoothstep(.04,.72,v.y-.19*sin(1.4*tm+5.2*b.r)+.73*swGravel);
   float swShards=clamp(.91+.73*swScarp+.40*swBlock+.52*swGravel,.27,1.64);
   if(biome==COAST){
     // A gentle bedding plane intersects the actual hill. Its dip and
     // wavelength bend across kilometres; the layers are not equal bands
     // painted in screen space or noise sampled along the triangle edge.
     float along=.87*v.x+.493*v.z;
     float across=-.493*v.x+.87*v.z;
     float folded=v.y+.121*across-.057*along
                  +59.*sin(along*.00089+across*.00041)
                  +21.*sin(along*.00321-across*.00113);
     float strataPhase=folded*(.0075+.00105*sin(along*.00058))+.20*(swMacro.g-.465);
     float phasePx=max(.016,fwidth(strataPhase));
     float hardBand=1.-smoothstep(.091,.228+1.07*phasePx,abs(fract(strataPhase+.13)-.5));
     float lagBand=1.-smoothstep(.063,.189+.86*phasePx,abs(fract(strataPhase*.571-.48)-.5));
     float outcrop=(.71*hardBand+.29*lagBand)*(1.-smoothstep(.20,.68,phasePx));
     float cliffFace=1.-smoothstep(.45,.81,norm.y);
     float aboveSpray=smoothstep(24.,72.,v.y);
     // Soil gathers in the existing recessed channels, ledges and softer
     // beds. Keep fine dark leaves and mineral grain as the near detail,
     // then let the slope and sediment tell the story at aircraft distance.
     float runoff=smoothstep(.045,.35,relief.b);
     float rootHold=smoothstep(.32,.88,.81*norm.y+.34*runoff-.22*outcrop+.07*swScarp);
     float originalMoss=smoothstep(.31,.84,incline+.36*(fleck-.48)+.29*(grain.r-.44)
                   -.40*swBlock-.33*swScarp);
     float slopePatch=.83*rootHold+.17*runoff;
     float swMoss=mix(originalMoss,slopePatch,.58*aboveSpray)*smoothstep(5.,23.,v.y+6.*swGravel);
     float heathBase=.53*r+.33*grit.r+.14*fleck+.32*(swFloor.b-.36);
     float swHeath=smoothstep(.27,.76,heathBase+.105*aboveSpray*(runoff-.35));
     vec3 swGreen=mix(vec3(.020,.054,.033),vec3(.174,.224,.077),swHeath);
     swGreen*=clamp(vec3(.46)+soil*vec3(2.44,2.36,2.05),vec3(.42),vec3(1.51));
     swGreen*=clamp(.98+.53*swBlock+.75*swGravel+.69*(canopy-.49),.34,1.55);
     vec3 swStone=mix(vec3(.073,.082,.084),vec3(.37,.327,.248),
                       smoothstep(.23,.82,r+.51*swScarp+.34*(strata-.43)));
     swStone*=clamp(.55+.76*rock+.24*grain.r+.3*strata,vec3(.46),vec3(1.46))*swShards;
     float bedsVisible=aboveSpray*(.32+.68*cliffFace)*(1.-smoothstep(.23,.79,phasePx));
     swStone*=mix(vec3(1.),mix(vec3(.91,.94,.97),vec3(1.27,1.20,1.09),outcrop),bedsVisible);
     float bench=smoothstep(.31,.75,slopePatch)*(.43+.57*runoff);
     swGreen*=mix(vec3(1.),mix(vec3(.90,.925,.92),vec3(1.028,1.105,.955),bench),aboveSpray*.56);
     // Retain every mountain material input and only change the last
     // few metres: sand accumulates on low, sheltered shelves, not rock
     // faces. The wetter tidal portion reads as slate rather than chalk.
     float swBeach=(1.-smoothstep(2.2,8.+11.*b.r,v.y+swBlock*5.+swGravel*4.))
                    *smoothstep(.36,.92,norm.y+.25*swGravel+.09*(a.r-.51));
     float swPocket=smoothstep(.40,.72,.46*a.r+.32*b.r+.22*norm.y-.17*swScarp);
     swBeach*=.19+.81*swPocket;
     vec3 swStrand=mix(vec3(.25,.185,.129),vec3(.76,.616,.411),
                      smoothstep(.17,.69,.32*r+.43*b.r+.25*grain.r+.46*swBlock));
     swStrand*=.95+.59*swGravel+.32*(chips.g-.5);
     col=mix(mix(swStone,swGreen,swMoss),swStrand,swBeach);
     col*=mix(vec3(1.),vec3(.38,.49,.51),swWet);
     col*=vec3(.28,.407,.53)*(.72+.37*norm.y)+vec3(2.56,2.11,1.49)*swLit;
     float swTide=(1.-smoothstep(2.1,12.3,v.y+swBlock*2.8))*(1.-swPocket*.85);
     col*=mix(vec3(1.),vec3(.67,.77,.79),swTide);
     col=mix(col,vec3(.49,.60,.61)*(.43+.57*vis),swWash*swPocket*.13);
   }else{
     // Charcoal, iron-stained scree and cooled rafts float over hotter seams.
     // A non-periodic river pair follows the cone, then branches on its apron.
     float swOxide=smoothstep(.26,.76,r+.36*swBlock+.39*(strata-.5));
     float swAsh=smoothstep(.18,.88,norm.y+.29*(a.r-.48)-.52*swScarp);
     vec3 swBasalt=mix(vec3(.018,.022,.034),vec3(.113,.065,.047),swOxide);
     swBasalt=mix(swBasalt,vec3(.112,.097,.096)*(.56+.94*grit.r),swAsh*swAsh*.63);
     swBasalt*=swShards*clamp(1.03+.83*swBlock+.48*(strata-.47),.28,1.7);
     float swBlackSand=(1.-smoothstep(3.,17.,v.y+9.*swGravel))*smoothstep(.27,.82,norm.y);
     swBasalt=mix(swBasalt,vec3(.044,.041,.05)*(.79+.38*grain.r+.71*swGravel),swBlackSand);
     col=swBasalt*(1.-.58*swWet)*(vec3(.33,.364,.52)+vec3(2.65,1.32,.76)*swLit);
     col=mix(col,vec3(.35,.31,.29)*(.58+.42*vis),swWash*(.34+.45*grain.r));
     vec2 swCone=vec2(10.),swAxis=vec2(1.,0.);
     float swPhase=0.; vec4 swFlow=vec4(0.);
     ${waterCones}
     float swRadius=length(swCone);
     if(swRadius<.97){
       vec2 swDown=swCone/max(.11,swRadius);
       vec2 swDrainUV=swDown*.39+swCone*.15+.028*vec2(b.r,r);
       vec3 swCut=texture2D(swFacies,swDrainUV).rgb;
       float swGully=smoothstep(.15,.73,swCut.g+.43*(swCut.r-.46)+.22*swScarp);
       float swCinder=smoothstep(.16,.37,swRadius)*(1.-smoothstep(.74,.965,swRadius));
       col*=1.+swCinder*(.87*(swGully-.49)+.27*swBlock);
       col+=swCinder*vec3(.046,.034,.027)*swGully*swGully*(.47+.43*swOxide+.18*vis);
       float swU=dot(swAxis,swCone),swV=dot(vec2(-swAxis.y,swAxis.x),swCone);
       float swBend=.065*sin(swU*9.6+swPhase)+.023*sin(29.*swU+1.7*swPhase);
       float swWarp=.081*(a.r-.49)+.029*(b.r-.48)+.013*(grain.r-.5)+.009*swBlock;
       float swRun=swV+swBend+swWarp;
       float swSplit=smoothstep(swFlow.y,swFlow.y+.35,swU)
                    *(swFlow.x+.043*sin(9.*swU+swPhase)+.019*(swGully-.55));
       float swOcclusion=smoothstep(.51,.71,swU+.054*swScarp+.23*sin(swPhase));
       float swFork=1.72*abs(swRun-swSplit+.038*(fleck-.48)+.012*swScarp)+.035*swOcclusion;
       float swFingers=min(abs(swRun),swFork);
       float swRear=abs(swV+.46*swU-.034*sin(swU*15.+swPhase)+swWarp)*1.56;
       float swMain=mix(swRear,swFingers,smoothstep(-.08,.08,swU));
       float swLimit=mix(.59,swFlow.z,smoothstep(-.1,.23,swU));
       float swToe=1.-smoothstep(swLimit-.17,swLimit,swRadius+.064*swBlock+.11*(a.r-.45));
       float swWidth=swFlow.w*(.009+.021*(1.-smoothstep(.19,.66,swRadius))+.013*swOxide+.006*swGully);
       float swRim=swRadius+.035*(b.r-.46)+.018*swBlock;
       float swPool=1.-smoothstep(.139,.198,swRim);
       float swFire=max(swPool,swToe*(1.-smoothstep(swWidth*.39,swWidth*1.33,swMain)));
       float swHalo=max(1.-smoothstep(.16,.33,swRim),swToe*(1.-smoothstep(swWidth,swWidth+.068,swMain)));
       float swVeins=1.-smoothstep(.19,.72,swBed.r+.27*swGravel+.31*(swMacro.r-.46));
       float swCrust=smoothstep(.41,.77,swBed.r+.24*swBlock+.18*(b.r-.5));
       float swPulse=.91+.09*sin(1.17*tm-48.*swRadius+7.*b.r+swPhase);
       // Segments of cooler crust break apart as they reach a bend.
       // Use downhill distance and the real local channel for advection.
       float swTears=sin(86.*swRadius-1.94*tm+5.4*swGully+8.6*swRun+1.73*b.r);
       float swSplitGlow=smoothstep(.37,.95,swTears)*smoothstep(.26,.57,swVeins);
       float swHeat=swFire*(1.-.77*swCrust)*swPulse*swFlow.w;
       swHeat+=swFire*swSplitGlow*(.16+.28*swCrust);
       col*=1.-.39*swHalo;
       col+=vec3(.20,.023,.004)*swHalo*(.28+1.08*swVeins)*swFlow.w;
       col+=vec3(1.69,.172,.008)*swHeat+vec3(.87,.46,.078)*swHeat*swHeat*swVeins;
     }
   }
 }
`

// The original beach rocks share a stone draw with the canyon. Only grade
// the island instances; give their wet faces the same mineral scale as land.
export const waterStoneNormal=`
 if(biome==${arenaIds.indexOf("coast")}){
   // Retain the original facets but soften weathered edges, accounting for
   // non-uniform instance scales. Geometry and collision shape are untouched.
   mat3 swBasis=mat3(instanceMatrix);
   vec3 swScale2=vec3(dot(swBasis[0],swBasis[0]),dot(swBasis[1],swBasis[1]),dot(swBasis[2],swBasis[2]));
   vec3 swRound=normalize(vec3(position.x-.27*position.y,position.y,position.z));
   n=normalize(swBasis*(mix(normal,swRound,.68)/max(swScale2,vec3(.0001))));
 }
`
export const waterStone=`
 if(biome==COAST){
   vec3 swWeights=n*n;
   swWeights*=swWeights;
   swWeights/=max(.001,dot(swWeights,vec3(1.)));
   vec3 swRock=texture2D(swFacies,v.zy/17.2).rgb*swWeights.x+
               texture2D(swFacies,v.xz/17.2+.39).rgb*swWeights.y+
               texture2D(swFacies,v.xy/17.2+.63).rgb*swWeights.z;
   float swWet=1.-smoothstep(.21,3.6,v.y+.98*(swRock.g-.48));
   float swRidge=clamp(.13+1.21*swRock.g+.52*swRock.r+.34*(veins-.45)+.32*(swRock.b-.37),.28,1.55);
   vec3 swTint=mix(vec3(.084,.089,.096),vec3(.264,.231,.18),swRock.g)*swRidge;
   swTint*=vec3(.36,.48,.62)+vec3(2.41,1.99,1.49)*sunlit*(.14+.86*vis);
   swTint*=.64+.36*smoothstep(.04,.13,tint.g);
   col=mix(col,swTint*(1.-.57*swWet),.78);
   col=mix(col,vec3(.41,.58,.64)*(.58+.42*vis),.46*(1.-smoothstep(.1,.78,v.y)));
 }
`

// Colour transmitted through the water is computed before the sky, terrain
// and bridge reflections. The bottom is refracted, not dragged by the wind.
export const waterBed=`
 float swRange=${offshore}.-${span}.*shelfInfo.a;
 float swFringe=1.-smoothstep(11300.,11990.,max(abs(v.x),abs(v.z)));
 float swCove=0.;
 vec3 swBedSample=vec3(.46,.465,.365);
 if(biome==COAST||biome==CALDERA){
   // Shelf width varies with bottom gradient and cove exposure. A broken
   // submerged bar sits behind the surf, not across the whole flight lane.
   float swExposure=smoothstep(.25,.75,.43*f+.22*squall.x+.35*pattern);
   float swApron=max(0.,swRange+(pattern-.47)*34.+(crossSea.z+cap.z*.56)*4.);
   float swFan=biome==COAST?108.+132.*swExposure:98.;
   float swCutoff=1.-smoothstep(6.,swFan,swApron);
   float swBar=(1.-smoothstep(7.,31.,abs(swApron-43.-41.*f)))*smoothstep(.39,.73,pattern+.35*(f-.46));
   swCove=swFringe*clamp(swCutoff*(.28+.46*shoal+.25*swExposure)+.29*swBar+.18*shoal,0.,1.);
   if(swRange<320.){
     vec2 swRefraction=clamp(swRange*.09,.12,14.)*tilt;
     vec2 swUV=(v.xz+swRefraction+vec2(11.*f,14.*pattern))/106.;
     swBedSample=mix(texture2D(swFacies,swUV).rgb,swBedSample,smoothstep(34.,145.,swApron)*.92);
   }
   float swReef=smoothstep(.24,.72,.52*swBedSample.r+.48*swBedSample.b+.55*(pattern-.47));
   float swClear=smoothstep(.0,.98,max(.89*swCove,.82*shoal*swFringe));
   float swBeam=1.-smoothstep(.02,.21,abs(.9*swell.z-.54*cap.z+.73*crossSea.z));
   if(biome==COAST){
     vec3 swDeep=mix(vec3(.004,.034,.076),vec3(.009,.096,.147),smoothstep(.16,.82,f));
     // Discontinuous shelf colour. Where there is no broad, protected
     // beach, cliffs darken the shallows and broken stone absorbs light.
     float swPool=smoothstep(.37,.67,.44*f+.37*pattern+.19*squall.x);
     float swSubstrate=mix(.33,1.,swPool);
     vec3 swSea=mix(vec3(.004,.098,.145),vec3(.025,.284,.288),swCove*swSubstrate);
     vec3 swShoals=mix(vec3(.009,.130,.153),vec3(.212,.423,.342),swReef*swSubstrate);
     swShoals*=.77+.29*swBedSample.g+.21*swBeam*shade+.25*(pattern-.47);
     swSea=mix(swSea,swShoals,swClear*(.49+.51*swPool));
     color=mix(swDeep,swSea,swCove);
     color*=.88+.23*pattern+.13*swCove*(f-.45);
   }else{
     vec3 swBasaltSea=mix(vec3(.006,.028,.061),vec3(.018,.067,.084),pattern);
     vec3 swGravel=mix(vec3(.022,.069,.084),vec3(.113,.172,.157),swReef);
     color=mix(swBasaltSea,swGravel,swClear*(.68+.26*swBeam));
   }
   // Broad gusts roughen the mirror. Avoid an abrupt black reflection edge
   // at grazing angles and keep a readable blue-green subsurface layer.
   fres*=.93-.19*wind-.13*swCove;
 }
`

// Broad, rough reflected glow from the matching vent area, not an authored
// screen-space light. Sky, waves and the camera all shift its footprint.
const waterGlint=vents.map(([x,z,,,height])=>`{
  vec3 swVent=vec3(${x.toFixed(1)},${(height*.76).toFixed(1)},${z.toFixed(1)})-v;
  float swDist=length(swVent);
  vec3 swDir=swVent/swDist;
  float swRay=max(0.,dot(swDir,refl));
  swGlow=max(swGlow,pow(swRay,128.)*(1.-smoothstep(1150.,5600.,swDist)));
 }`).join('\n')

// At the toes of the longest flows, suspended minerals and disturbed water
// catch reflected fire. The same bend formula as the painted main spill is
// evaluated once, around the mean cone shoreline; no new geometry or sprites.
const waterContacts=vents.map(([x,z,rx,rz],i)=>{
  const [turn,,,reach]=spills[i%spills.length]
  if(reach<.87)return ''
  const u=.80,phase=i*2.33
  const bend=-.065*Math.sin(u*9.6+phase)-.023*Math.sin(29*u+1.7*phase)
  const px=x+rx*(Math.cos(turn)*u-Math.sin(turn)*bend)
  const pz=z+rz*(Math.sin(turn)*u+Math.cos(turn)*bend)
  return `swMouth=min(swMouth,length(v.xz-vec2(${px.toFixed(2)},${pz.toFixed(2)})));`
}).join('\n')

export const waterSurf=`
 if(biome==COAST||biome==CALDERA){
   // The tide comes from offshore. Lace is broken into small wavelets in
   // local coordinates so it narrows in head-on views instead of flickering.
   float swDetail=1.-smoothstep(220.,1240.,dist);
   float swBroad=smoothstep(.055,.39,abs(crossSea.z+.49*swell.z+.31*farWind.z));
   float swSand=(pattern-.49)*11.+(swBedSample.b-.365)*6.5;
   float swFoot=max(0.,swRange+swSand+1.27*br.y);
   float swStage=.233*swFoot+1.31*tm+1.64*crossSea.z+.76*swBedSample.g;
   float swLace=smoothstep(.15,.81,streak+.46*cap.z+.33*swell.z+.35*(swBedSample.r-.46));
   float swCrest=smoothstep(.26,.94,sin(swStage))*(.28+.78*swLace);
   float swWave=(1.-smoothstep(2.,25.+27.*pattern,swFoot))*(.28+.66*swCrest);
   float swRough=smoothstep(.24,.79,.67*pattern+.33*f+.32*swBedSample.g-.16);
   float swWash=(1.-smoothstep(.6,10.+6.*swLace,swFoot))*(.37+.47*swLace);
   float swFoam=swFringe*(.60+.51*swRough)*(swWash+swWave*(.11+.66*swCrest+.20*swBroad));
   float swGale=smoothstep(.25,.54,ridge+.083*(pattern-.46))*swLace*(.12+.36*swDetail);
   float swFlash=pow(max(0.,dot(N,h)),380.)*(1.-blocked*.91)*swDetail;
   if(biome==COAST){
     vec3 swReflection=mix(vec3(.012,.108,.155),vec3(.053,.299,.286),swCove);
     color=mix(color,swReflection,clamp(.14*blocked+.054*swCove+.056*wind,0.,.26));
     // Sub-surface colour on broad windward faces. Let the precomputed
     // shelf, not camera height, define where the lagoon turns turquoise.
     float fetch=.56*swBroad+.44*wind;
     float blueWater=swCove*(.26+.54*shade)+.42*shoal*swFringe*(.06+.27*swCove);
     vec3 lagoon=vec3(.018,.144,.111)*blueWater+.061*vec3(.04,.47,.71)*fetch;
     color+=lagoon*(1.-.76*fres)*(.37+.63*pattern);
     color+=vec3(.86,.72,.47)*swFlash*.24;
     float gust=smoothstep(.54,.75,squall.x+.37*(pattern-.46));
     float glint=smoothstep(.36,.57,ridge+.09*streak);
     color+=vec3(.294,.423,.457)*gust*glint*(.42+.58*shade)*(1.-smoothstep(690.,2420.,dist));
     color+=vec3(.019,.035,.046)*(swell.z+.75*crossSea.z)*(.56+.44*swDetail);
     // Derivatives are evaluated before the divergent shore-only work.
     float coastDx=dFdx(swRange),coastDy=dFdy(swRange);
     float breakFace=0.;
     if(swRange<93.){
       // The signed shore-distance field supplies the outward direction.
       // Sheltered rock and bays leave real gaps between windward breakers.
       float determinant=surfaceDx.x*surfaceDy.y-surfaceDx.y*surfaceDy.x;
       vec2 outward=vec2(coastDx*surfaceDy.y-coastDy*surfaceDx.y,
                         surfaceDx.x*coastDy-surfaceDy.x*coastDx)*sign(determinant);
       float normalMass=dot(outward,outward);
       outward*=inversesqrt(max(normalMass,1.e-7));
       float windward=smoothstep(-.31,.70,dot(outward,vec2(.86,.51)))*
                       smoothstep(1.e-7,.007,normalMass);
       float runout=smoothstep(.24,.72,.68*depth+.24*f+.23*(swBedSample.b-.35));
       float gaps=smoothstep(.32,.71,.54*pattern+.26*squall.x+.16*crossSea.z+.20*swLace);
       breakFace=(.11+.89*windward)*(.29+.71*runout)*(.20+.80*gaps);
     }
     float foamRange=1.-smoothstep(450.,4160.,dist);
     vec3 swSpindrift=vec3(.62,.74,.771)*mix(vec3(.43,.61,.72),vec3(1.),shade);
     color=mix(color,swSpindrift,clamp(swFoam*breakFace*(.28+.59*foamRange)+swGale*.47,0.,.68));
   }else{
     color*=vec3(.92,1.62,2.03);
     color+=vec3(.007,.011,.022)*(.63+.57*pattern)+vec3(.16,.038,.008)*swFlash;
     vec3 swSteam=mix(vec3(.164,.151,.168),vec3(.56,.416,.324),shade);
     color=mix(color,swSteam,clamp(swFoam*.45+swGale*.63,0.,.67));
     if(swRange<220.){
       float swMouth=240.;
       ${waterContacts}
       float swHot=1.-smoothstep(9.,173.,swMouth+43.*(pattern-.43)+33.*(swBedSample.g-.47));
       float swPlume=smoothstep(.16,.79,.6*swBedSample.g+.4*swLace+.37*crossSea.z);
       color=mix(color,vec3(.247,.247,.235),swPlume*swHot*.57);
       color+=vec3(.56,.081,.013)*swHot*swHot*(.13+.81*swBroad+.33*swCrest);
     }
     float swGlow=0.;
     ${waterGlint}
     color+=vec3(.195,.035,.006)*swGlow*(.53+.79*swBroad+.58*wind);
   }
 }
`

// Only the existing rings of the coast beacon use this material. Keep the
// geometry, rotating light, collision volumes and one draw per ring intact.
export function waterBeacon(color:number,center:number){
  const paint=new T.MeshPhongMaterial({color,shininess:11,specular:0x1e2225})
  paint.customProgramCacheKey=()=> 'island-beacon:1'
  paint.onBeforeCompile=shader=>{
    shader.uniforms.swBand={value:center}
    shader.vertexShader='uniform float swBand; varying vec3 swTower;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        swTower=position+vec3(0.,swBand,0.);`)
    shader.fragmentShader='varying vec3 swTower;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
       float swY=swTower.y;
       float swA=atan(swTower.x,swTower.z)*.159154943+.5;
       float swRadius=length(swTower.xz);
       float swAA=clamp(.51*max(fwidth(swY),length(fwidth(swTower.xz))),.035,.85);
       float swSeam=1.-smoothstep(.011,.051+swAA,abs(fract(swY*.86)-.5)*1.16);
       float swRain=.49+.17*sin(6.283185*swA*7.+.29*swY)+.23*sin(6.283185*swA*19.+.13*swY)
                         +.12*sin(6.283185*swA*31.-.23*swY);
       float swDirt=smoothstep(.51,.86,swRain);
       float swEdge=smoothstep(.04,.58,swAA);
       if(swY<2.){
         // Salt-stained shuttered concrete at the foot of the tower.
         float swForm=1.-smoothstep(.01,.085+swAA,abs(fract(swA*16.)-.5)*4.);
         float swBase=smoothstep(-6.,1.,swY);
         diffuseColor.rgb=mix(vec3(.056,.057,.053),vec3(.27,.238,.202),swBase);
         diffuseColor.rgb*=(.91-.23*swDirt-.19*swSeam-.14*swForm);
       }else if(swY>=5.&&swY<40.){
         // Thin, staggered service windows with projecting sills, paint
         // fading on the sunward face and runoff below the gallery lip.
         float swCourse=floor((swY-5.)/7.);
         float swRow=mod(swY-5.,7.)-3.3;
         float swOffset=abs(fract(swA*3.+swCourse*.078+.63)-.5)*swRadius*2.0944;
         float swFrame=max(swOffset-1.02,abs(swRow)-1.62);
         float swOpening=max(swOffset-.60,abs(swRow)-1.18);
         float swRecess=1.-smoothstep(-swAA,swAA,swFrame);
         float swPane=1.-smoothstep(-swAA,swAA,swOpening);
         float swDrip=(1.-smoothstep(.38,1.3,swOffset))*smoothstep(-3.3,-1.2,swRow)*(1.-step(-1.1,swRow));
         float swPatina=1.-.21*swDirt-.22*swDrip-.094*swSeam*(1.-swEdge);
         float swShade=1.-.46*smoothstep(37.6,40.,swY);
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.45,.34,.27),.12+.13*swRain);
         diffuseColor.rgb*=swPatina*swShade;
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.249,.205),swRecess);
         float swMullion=1.-smoothstep(.012,.106+swAA,abs(swRow-.32));
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.029,.04)+.11*swMullion,swPane);
       }else if(swY>=43.&&swY<49.){
         float swFrame=1.-smoothstep(.014,.066+swAA,abs(fract(swA*12.)-.5)*2.57);
         float swSlat=1.-smoothstep(.016,.066+swAA,abs(swY-46.));
         diffuseColor.rgb=mix(vec3(.076,.142,.151),vec3(.018,.023,.027),max(swFrame,swSlat));
         totalEmissiveRadiance+=vec3(.48,.245,.074)*(1.-swFrame)*(1.-swSlat)
             *(1.-smoothstep(.22,2.38,abs(swY-46.)))*(.28+.55*swRain);
       }else{
         diffuseColor.rgb*=.78-.26*swDirt;
       }`)
  }
  return paint
}
