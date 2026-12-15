import * as T from 'three'
import {ground,noise} from './terrain.ts'
import {scatter} from './scatter.ts'
import type {SurfaceUniforms,Select} from './realismSettlement.ts'

// Includes for the existing world shaders. The height field, its normals,
// shelf, current and occlusion map are the same ones used by the other maps.
export const fjordRock=`
    float alpine=smoothstep(28.,1190.,v.y+350.*(a.r-.51));
    // The grain follows the projected cliff, not the old horizontal
    // sediment bands. Cross-cutting faults keep distant faces from striping.
    vec2 snag=vec2(.023*(b.r-.48),.018*(grain.r-.48));
    vec2 warping=vec2(.015*grain.r,.027*c.r);
    float runnel=mix(texture2D(noiseTex,rockUV*vec2(.00386,.00121)+snag).r,
      texture2D(noiseTex,sideUV*vec2(.00386,.00121)-snag).r,axis);
    float cleavage=mix(texture2D(noiseTex,rockUV*vec2(.0089,.0048)+warping).r,
      texture2D(noiseTex,sideUV*vec2(.0089,.0048)-warping).r,axis);
    // The long-range projection can be nearly parallel to some rock walls.
    // Cross-fade it with a more granular, axis-correct face at close range.
    vec3 chip=mix(texture2D(cliffTex,rockUV/78.+.31).rgb,
      texture2D(cliffTex,sideUV/78.-.27).rgb,axis);
    rock=mix(rock,chip,.33*reach);
    float facet=dot(rock,vec3(.28,.57,.15));
    float ridge=texture2D(noiseTex,vec2((v.z*.59+v.x*.81)*.003+grain.r*.016,
      (v.y+v.x*.21-v.z*.055+32.*a.r)*.001)).r;
    // Folded seams, wet gneiss at the tide mark and cold streaks down
    // sheltered gullies. Exposed cliff faces stay rocky above the snow line.
    float joint=smoothstep(.114,.46,facet+.21*(grain.r-.5)+.23*(runnel-.51));
    float streak=smoothstep(.474,.743,runnel+.23*(cleavage-.47));
    float vein=smoothstep(.47,.8,ridge+.4*(strata-.48)+.17*(b.r-.48));
    vec3 gneiss=mix(vec3(.017,.027,.036),vec3(.192,.226,.251),joint);
    gneiss*=clamp(rock*vec3(2.08,2.52,2.98),vec3(.29),vec3(1.46));
    gneiss*=.55+.33*ridge+.21*grain.r+.43*runnel+.1*cleavage;
    gneiss=mix(gneiss,gneiss*vec3(1.34,1.23,1.06),vein*.91);
    float sill=1.-smoothstep(2.,16.+12.*b.r,v.y);
    gneiss*=1.-.43*sill;
    gneiss*=1.-.17*streak;
    // A windward face scours down to the rock. Leeward benches, fissures
    // and moist cuts retain a broad grey mantle under the powder.
    float driftFace=dot(norm.xz,vec2(-.555,.832));
    float refuge=smoothstep(.11,.83,driftFace+.4*(ridge-.49));
    float gully=streak*smoothstep(.08,.57,norm.y+relief.b*.3);
    float melt=texture2D(noiseTex,vec2(v.x*.835+v.z*.551,v.y+v.z*.22)*.0171+.031*c.r).r;
    float fines=.21*(grain.r-.5)+.27*(b.r-.5)+.23*(ridge-.48)+.132*(runnel-.5)
      +.22*(cleavage-.48)+.23*(melt-.5)+.22*(facet-.41);
    float bed=.816*norm.y+fines+.07*(shaped.y-norm.y)+.066*relief.b+
      .158*refuge+.223*gully+.225*(a.r-.47);
    float line=mix(.844,.206,alpine);
    float mantle=smoothstep(line-.238,line+.041,bed)*smoothstep(1.6,35.,v.y);
    float snow=smoothstep(line-.081,line+.118,bed)*smoothstep(3.,32.,v.y);
    // Snow 02 is a subtle powder grain rather than a stamped high-contrast
    // plane. A second sampling direction avoids stretching on steep snow.
    vec3 powderSide=texture2D(groundTex,vec2(dot(v.xz,vec2(.84,-.54)),v.y)*.0108+.031*b.r).rgb;
    float powder=dot(mix(powderSide,soil,smoothstep(.36,.9,norm.y)),vec3(.25,.61,.14));
    vec3 crust=mix(vec3(.345,.544,.677),vec3(.837,.901,.946),
      smoothstep(.08,.73,.32*alpine+.28*powder+.44*grain.r+.16*joint));
    crust*=.65+.37*powder+.21*b.r+.1*grain.r;
    vec3 rime=mix(gneiss,vec3(.286,.36,.404),.52+.23*cleavage);
    col=mix(mix(gneiss,rime,mantle),crust,snow);
    float sideFacing=max(0.,dot(shaped,normalize(vec3(-.61,.39,.7))));
    vec3 ambient=vec3(.223,.308,.416)*(.70+.44*norm.y+.14*sideFacing+.16*runnel);
    vec3 evening=vec3(1.42,1.28,1.1)*sunlit*(.058+.94*vis);
    // Blue crevasses and a diffuse polar fill on exposed snow.
    ambient+=vec3(.006,.067,.071)*snow*max(0.,shaped.y);
    col*=ambient+evening;
    col*=mix(vec3(.74,.925,1.09),vec3(1.),min(1.,.32+snow+.38*vis));
    col+=vec3(.003,.033,.046)*mantle*(1.-snow)*gully;
    // The same water level as the sea grid: wet stone darkens below
    // the splash zone, with occasional narrow, broken deposits of frost.
    float tide=.84+.27*sin(1.01*tm+6.3*b.r)+.37*cleavage;
    float wet=1.-smoothstep(tide,tide+2.4+.84*grain.r,v.y);
    col*=1.-.31*wet;
    col+=vec3(.007,.036,.042)*sill*(.2+.8*vis);
    float salt=(1.-smoothstep(.18,1.84,abs(v.y-tide)))*smoothstep(.36,.75,melt+.16*(runnel-.5));
    col=mix(col,vec3(.22,.368,.411),salt*(.34+.47*vis));
    // Veils follow the folds of the valley and drift across the far bank.
    // A clear foreground at chase height keeps the next cut readable.
    float courseDist=distance(v,cameraPosition);
    float drift=texture2D(noiseTex,v.xz*.00037+vec2(.0015,-.0022)*tm).r;
    float valley=exp(-abs(v.y-185.-395.*(drift-.48))*.0042);
    float veil=valley*(.12+.24*drift)*smoothstep(490.,3200.,courseDist)*smoothstep(0.,98.,v.y);
    col=mix(col,vec3(.41,.55,.681),veil*(1.-overhead));
`
export const fjordWater=`
   // Retain the reflected ridges at grazing angles. Cold mineral runoff
   // lightens the shoals, not the entire centre of the channel.
   vec3 glacial=vec3(.006,.049,.064)*(.41+.88*pattern)*(.57+.49*shade);
   color=color*vec3(.296,.524,.557)+vec3(.003,.015,.023)+glacial*(1.-.77*fres);
   float sediment=texture2D(noiseTex,v.xz*.0026+br*.013).r;
   float silty=smoothstep(.06,.97,depth+.19*(sediment-.48));
   color+=vec3(.012,.082,.062)*silty*(.43+.57*shade);
   float iceFoot=smoothstep(.61,.85,depth)*smoothstep(.51,.66,sediment+.21*(pattern-.5));
   color=mix(color,vec3(.386,.598,.714)*(.46+.5*f+.21*shade),iceFoot*.67);
   float brash=smoothstep(.68,.95,depth)*smoothstep(.61,.823,sediment+.33*(streak-.44));
   color=mix(color,vec3(.42,.62,.661),brash*(.27+.39*shade));
   if(overhead<.5&&refl.y>.04){
     color+=aurora(refl,1.)*(.069+.61*fres)*(1.-blocked)*(.48+.83*sediment);
   }
`

type Floe={x:number,z:number,major:number,minor:number,lift:number,rotation:number,tint:number,seed:number}

// Generate broken rafts with a large lead through the deepest part of the
// channel. A spatial hash keeps neighbouring shards from piling through one
// another. The mesh is a thin water-level decoration, never a new landmass.
export function brokenIce(){
  let seed=56761
  const rng=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const cells=new Map<number,Floe[]>(),pieces:Floe[]=[]
  const tile=(x:number,z:number)=>x*65536+z
  function place(x:number,z:number,major:number,rotation:number){
    if(ground(x,z,'fjord')>0)return false
    const col=Math.floor(x/85),row=Math.floor(z/85)
    for(let i=col-1;i<=col+1;i++)for(let j=row-1;j<=row+1;j++){
      const around=cells.get(tile(i,j))
      if(around)for(const other of around){
        if((other.x-x)**2+(other.z-z)**2<(.98*(major+other.major))**2)return false
      }
    }
    const lift=.35+Math.sqrt(major)*(.107+.239*rng())
    const piece={x,z,major,minor:major*(.35+.61*rng()),lift,rotation,tint:rng(),seed:rng()}
    pieces.push(piece)
    const key=tile(col,row)
    let stack=cells.get(key)
    if(!stack)cells.set(key,stack=[])
    stack.push(piece)
    return true
  }
  for(let j=0;j<1820;j++){
    const x=(rng()-.5)*4190,z=(rng()-.5)*11880
    if(ground(x,z,'fjord')>0)continue
    const band=noise(.0016*x+11.84,.0019*z+3.2)*.63+noise(.0039*x+4.1,.0032*z)*.37
    const shore=ground(x+193,z,'fjord')||ground(x-193,z,'fjord')||ground(x,z+160,'fjord')||ground(x,z-160,'fjord')
    if(band<(shore?.28:Math.abs(x)<180?.67:.56))continue
    const major=8+rng()**1.4*32,rotation=.6*Math.sin(.003*z)+1.2*rng()
    if(!place(x,z,major,rotation))continue
    const fragments=9+Math.round(16*rng())
    for(let i=0;i<fragments;i++){
      const bearing=rng()*Math.PI*2
      const radius=major+3+rng()**2.1*92
      const x1=x+Math.cos(bearing)*radius,z1=z+Math.sin(bearing)*radius*1.45
      place(x1,z1,1.53+16.8*rng()**3.2,rotation+rng()*1.3)
    }
  }
  return pieces
}

// A faceted top, a steep chipped break and an immersed skirt. A per-instance
// radial offset shears the outline without cracking shared face boundaries.
function iceGeometry(small:boolean){
  const vertices=[0,1,0],indices:number[]=[],n=small?7:11
  const step=small?2:3
  for(let i=0;i<n;i++){
    const x=Math.cos(i*2*Math.PI/n),z=Math.sin(i*2*Math.PI/n)
    vertices.push(x*.875,.91,z*.875)
    if(!small)vertices.push(x,.51,z*.99)
    vertices.push(x*.97,-2.15,z*.97)
    const a=1+i*step,b=1+((i+1)%n)*step
    indices.push(0,b,a,a,b,b+1,a,b+1,a+1)
    if(!small)indices.push(a+1,b+1,b+2,a+1,b+2,a+2)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(indices)
  return g
}
const iceVS=`
varying vec3 p;
varying vec2 raft;
void main(){
 vec3 local=position;
 float id=instanceColor.x;
 float az=dot(normalize(local.xz+vec2(.0001,.0002)),vec2(9.3,14.2));
 float cut=dot(local.xz,vec2(cos(23.3*id),sin(23.3*id)));
 local.xz*=.826+.164*sin(az+id*42.)+.104*sin(az*1.6-id*112.);
 local.xz-=max(0.,cut-.29)*.77*vec2(cos(23.3*id),sin(23.3*id));
 local.y+=local.x*instanceColor.z+.092*cos(az+id*81.7);
 p=(instanceMatrix*vec4(local,1.)).xyz;
 raft=vec2(local.y,instanceColor.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const iceFS=`
uniform sampler2D shelf,groundTex,noiseTex;
uniform vec3 sun;
uniform float overhead;
varying vec3 p;
varying vec2 raft;
void main(){
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));
 float vis=texture2D(shelf,p.xz/24000.+.5).g;
 float dust=texture2D(groundTex,p.xz*.023).r;
 float ridge=texture2D(noiseTex,p.xz*.012).r;
 float seam=texture2D(noiseTex,p.xz*vec2(.0031,.0073)+.021*dust).r;
 float crease=1.-smoothstep(.005,.034,abs(ridge-.45+.19*(dust-.42)));
 float fracture=1.-smoothstep(.004,.043,abs(seam-.48+.084*(ridge-.49)));
 float soft=smoothstep(.56,.91,raft.x+.21*(ridge-.48));
 vec3 side=mix(vec3(.041,.183,.212),vec3(.231,.491,.561),smoothstep(-.24,.69,p.y));
 vec3 plate=mix(vec3(.255,.487,.618),vec3(.816,.895,.945),raft.y);
 vec3 col=mix(side,plate,soft)*(.71+.26*dust+.28*ridge-.12*crease-.254*fracture);
 col*=vec3(.29,.391,.519)*(.66+.35*n.y)+vec3(1.24,1.19,1.02)*max(dot(n,sun),0.)*(.03+.97*vis);
 col*=.8+.2*smoothstep(-.08,.46,p.y);
 float dist=overhead>.5?1800.:distance(p,cameraPosition);
 col=mix(col,vec3(.102,.221,.307),1.-exp(-dist*.000113));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
}`

export function createPackIce(group:T.Group,u:SurfaceUniforms):Select{
  const {shelf,groundTex,noiseTex,sun,overhead}=u
  const pieces=brokenIce()
  const uniforms={shelf,groundTex,noiseTex,sun,overhead}
  function batch(small:boolean){
    const set=pieces.filter(piece=>(piece.major<10)===small)
    const material=new T.ShaderMaterial({uniforms,vertexShader:iceVS,fragmentShader:iceFS})
    const mesh=new T.InstancedMesh(iceGeometry(small),material,set.length)
    const t=new T.Object3D(),c=new T.Color()
    set.forEach(({x,z,major,minor,lift,rotation,seed,tint},i)=>{
      t.position.set(x,0,z);t.scale.set(major,lift,minor)
      t.rotation.y=rotation;t.updateMatrix()
      mesh.setMatrixAt(i,t.matrix)
      mesh.setColorAt(i,c.setRGB(seed,tint,(tint-.47)*.39))
    })
    group.add(mesh)
    return scatter(mesh,small?150:200,small?12:44)
  }
  // Chips stop well before the visible ice rafts: at range their small
  // outlines would only flicker. A top-down map needs only the larger ice.
  const rafts=batch(false),chips=batch(true)
  return (eye,frustum,top,quality)=>{
    rafts(eye,frustum,top?Infinity:[1390,2670,3880][quality])
    chips(eye,frustum,top?0:[670,1240,1950][quality])
  }
}
