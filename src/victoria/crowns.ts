// Original landmark geometry from 飞越维港 Z4, dot/archive-2026-12-18 @ a0b8f55.
import * as T from 'three';

export const crowns: Array<{name:string,x:number,z:number,height:number,rx:number,rz:number}> = [
  {name:'国际金融中心二期',x:-1105,z:520,height:412,rx:115,rz:104},
  {name:'中银大厦',x:-887,z:1199,height:367.4,rx:96,rz:96},
  {name:'中环广场',x:376,z:1113,height:374,rx:104,rz:99},
  {name:'香港会议展览中心二期',x:335,z:720,height:51,rx:186,rz:178},
  {name:'环球贸易广场',x:-1006,z:-1482,height:484,rx:148,rz:138},
  {name:'尖沙咀钟楼',x:-67,z:-401,height:51,rx:50,rz:50}
];

type V = [number,number,number];
type P = [number,number];
type Levels = [number,number,number][];
type Style = 'ivory'|'office'|'cool'|'teal'|'pale'|'amber'|'dark';
const pi = Math.PI;
const mix = (a:number,b:number,t:number) => a + (b-a)*t;
const point = (a:V,b:V,t:number):V => [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const off = (p:V,dx:number,dy:number,dz:number):V => [p[0]+dx,p[1]+dy,p[2]+dz];
const hash = (a:number,b:number,c=0) => {
  let h = Math.imul(a+279,0x21f0aaad)^Math.imul(b+53,0x735a2d97)^Math.imul(c+191,0x37796d7d);
  h = Math.imul(h^(h>>>15),0x7feb352d); return ((h^(h>>>16))>>>0)/4294967296;
};
const c = (hex:number) => new T.Color(hex);
const smooth = T.MathUtils.smoothstep;
// Original exterior interpretation, not a survey or a recreation of any light show.
const lightRise = (n:number) => smooth(n,.20,.91);
const glassTone = (night:number,top:number,dark:number) => (face:number,y:number) => {
  // Broad reflected sky tones: a cool zenith and a pale horizon, stronger on
  // selected orientations. It is baked ambience, not a second live reflection.
  const horizon = Math.exp(-Math.pow((y-105)/113,2));
  const rhythm = .82 + .26*hash(face,9);
  const twilight = c(dark).lerp(c(top),.35+.26*Math.min(y/400,1)+.30*horizon);
  return twilight.multiplyScalar(mix(1.10,.80,night)*rhythm);
};
const lamp = (s:Style,n:number,strength=1) => {
  const values:Record<Style,[number,number]> = {
    ivory:[0xe0ebef,0xffeed3], office:[0xc5b59a,0xffdeab], cool:[0x9db9cd,0xc4dfef],
    teal:[0x7f9ba9,0xadcfd6], pale:[0xc4d7e2,0xedf5f7], amber:[0xd3a073,0xffbf7d], dark:[0x21313d,0x233747],
  };
  return c(values[s][0]).lerp(c(values[s][1]),n).multiplyScalar(strength);
};

class Batch {
  p:number[] = []; colors:number[] = []; normals:number[] = [];
  tri(a:V,b:V,d:V,color:T.Color) {
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
    const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const l=Math.hypot(nx,ny,nz);
    if(l<1e-7) return;
    this.p.push(...a,...b,...d);
    for(let i=0;i<3;i++) { this.colors.push(color.r,color.g,color.b); this.normals.push(nx/l,ny/l,nz/l); }
  }
  q(a:V,b:V,d:V,e:V,color:T.Color) { this.tri(a,b,d,color); this.tri(a,d,e,color); }
  mesh(material:T.Material,name:string) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
    g.computeBoundingSphere();
    const m=new T.Mesh(g,material); m.name=name; return m;
  }
}
const square:P[]=[[-1,-1],[1,-1],[1,1],[-1,1]];
const boxcut = (recess:number):P[] => [[-1+recess,-1],[1-recess,-1],[1,-1+recess],[1,1-recess],[1-recess,1],[-1+recess,1],[-1,1-recess],[-1,-1+recess]];
function ring(poly:P[],y:number,rx:number,rz:number,dx=0,dz=0):V[] {
  return poly.map(([x,z])=>[dx+rx*x,y,dz+rz*z]);
}
function tube(target:Batch,a:V,b:V,w:number,col:T.Color,sides=4) {
  const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
  const u=new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.88 ? new T.Vector3(1,0,0) : new T.Vector3(0,1,0)).normalize();
  const v=new T.Vector3().crossVectors(axis,u);
  const centerRing=(cp:V)=>Array.from({length:sides},(_,i)=>{
    const f=2*pi*i/sides, x=Math.cos(f)*w, y=Math.sin(f)*w;
    return off(cp,u.x*x+v.x*y,u.y*x+v.y*y,u.z*x+v.z*y);
  });
  const r0=centerRing(a),r1=centerRing(b);
  for(let i=0;i<sides;i++){const j=(i+1)%sides; target.q(r0[i],r0[j],r1[j],r1[i],col);}
  cap(target,r1,col,b,true,true);
  cap(target,r0,col,a,false,true);
}
function cap(batch:Batch,r:V[],color:T.Color,center:V,up=true,tubeCap=false) {
  for(let i=0;i<r.length;i++) {
    const j=(i+1)%r.length;
    if(up!==tubeCap) batch.tri(center,r[j],r[i],color);
    else batch.tri(center,r[i],r[j],color);
  }
}
function loft(batch:Batch,poly:P[],levels:Levels,tone:(face:number,y:number)=>T.Color,dx=0,dz=0,
  surface?:(face:number,y:number)=>boolean, closeRoof=true){
  const rings=levels.map(([y,x,z])=>ring(poly,y,x,z,dx,dz));
  for(let k=1;k<rings.length;k++) for(let i=0;i<poly.length;i++){
    const a=rings[k-1],b=rings[k],j=(i+1)%poly.length;
    const y=(levels[k-1][0]+levels[k][0])/2;
    if(surface?.(i,y)!==false) batch.q(a[i],b[i],b[j],a[j],tone(i,y));
  }
  const y=levels.at(-1)![0];
  if(closeRoof)cap(batch,rings.at(-1)!,tone(20,y),[dx,y,dz]);
  return (y:number)=>{
    const idx=levels.findIndex(l=>l[0]>=y);
    if(idx<=0) return idx===0?rings[0]:rings.at(-1)!;
    const a=levels[idx-1],b=levels[idx],t=(y-a[0])/(b[0]-a[0]);
    return ring(poly,y,mix(a[1],b[1],t),mix(a[2],b[2],t),dx,dz);
  };
}
type Skin = (y:number)=>V[];
type Lab = { a:Batch,b:Batch,e:Batch,n:number };

function panel(fa:V[],fb:V[],face:number,u:number,v:number,shift=.20):[V,V,V,V]{
  const j=(face+1)%fa.length;
  const dx=fa[j][0]-fa[face][0],dz=fa[j][2]-fa[face][2],len=Math.hypot(dx,dz);
  const push=(p:V)=>off(p,dz/len*shift,0,-dx/len*shift);
  return [push(point(fa[face],fa[j],u)),push(point(fb[face],fb[j],u)),
    push(point(fb[face],fb[j],v)),push(point(fa[face],fa[j],v))];
}
type Glazing = 'ifc'|'boc'|'plaza'|'hall'|'icc-body';
function glazing(l:Lab,skin:Skin,y0:number,y1:number,step:number,cols:number,seed:number,style:Style,occ:number,faces:number[],profile:Glazing,clip?:(face:number,u:number,v:number,y:number)=>boolean){
  const n=l.n;
  const warm=c(0xa7b7c2), cool=c(0x51718c), deep=c(0x29475f);
  const rise=lightRise(n);
  const hall=profile==='hall', ifcTower=profile==='ifc', plazaTower=profile==='plaza';
  const iccBody=profile==='icc-body';
  const level:Record<Glazing,number> = {'hall':.37,'plaza':.25,'ifc':.35,'boc':.20,'icc-body':.26};
  for(let y=y0,row=0;y+step*.9<y1;y+=step,row++){
    const a=skin(y+.20*step),b=skin(y+(hall ? .82 : .65)*step);
    const floorHeight=y+step*.83;
    for(const i of faces){
      const span = 3+((i+seed)%2);
      const powerFloor=hash(Math.floor(row/6),i,seed+22);
      const sharedFloor=hash(row,i,seed+9);
      const faceBias=.82+.35*hash(i,seed,11);
      for(let j=0;j<cols;j++){
        const rnd=hash(row,i*cols+j,seed);
        const u=(j+(hall ? .13 : .21))/cols,v=(j+(hall ? .87 : .79))/cols;
        if(clip&&!clip(i,u,v,floorHeight)) continue;
        // Room schedules share the same bay and floor, with independent blinds.
        // Some floors are quiet; selected floors share a coherent pool of light.
        const bay=Math.floor((j+((i+seed)%span))/span);
        const suite=hash(Math.floor(row/3),faceBias>.99?i+13:i,bay+seed);
        const upper=smooth(y,238,360);
        const course=1-.68*Math.pow(.5+.5*Math.cos((row+.27*i)*.76),4);
        const order=hall?1.10:ifcTower?course*mix(1,.48,upper):
          plazaTower?course*(j>2&&j<cols-3?1.0:.57):
          iccBody ? course*(j===5||j===6 ? .23 : 1) : course;
        const occupiedLevel = occ*faceBias*order*(.25+.62*powerFloor+.84*suite+.31*sharedFloor);
        const isOn=rnd<occupiedLevel;
        if(isOn){
          const secondary=hash(Math.floor(row/4),bay+i,seed+57);
          const tone=secondary>.94?'pale':secondary<.18?'amber':style;
          const occupiedCluster=sharedFloor>.70&&suite>.63&&rnd<.23&&(iccBody||ifcTower);
          const emphasis=occupiedCluster ? 1.94 : 1.24;
          const tint=lamp(tone,rise,mix(.115,level[profile]*emphasis,rise)*(.54+.46*suite)*(.67+.32*sharedFloor));
          l.e.q(...panel(a,b,i,u,v),tint);
        } else if(rnd>.67&&profile!=='boc'){
          const reflecting=.24+.54*hash(Math.floor(row/5),i+seed,Math.floor(j/2));
          const color=deep.clone().lerp(cool,reflecting).lerp(warm,.10+.15*sharedFloor);
          l.a.q(...panel(a,b,i,u,v,.10),color.multiplyScalar(mix(1,.59,n)));
        }
      }
    }
  }
}
function belt(batch:Batch,skin:Skin,y:number,thick:number,color:T.Color,faces?:number[],inset=0,push=.34){
  const a=skin(y),b=skin(y+thick);
  for(const i of (faces??a.map((_,k)=>k))) batch.q(...panel(a,b,i,inset,1-inset,push),color);
}
function fins(batch:Batch,skin:Skin,rows:number[],face:number,us:number[],w:number,col:T.Color,shift=.34){
  for(let k=1;k<rows.length;k++) for(const u of us){
    const a=skin(rows[k-1]),b=skin(rows[k]);
    batch.q(...panel(a,b,face,u-w,u+w,shift),col);
  }
}

// Pearl metal catches a little sky; shallow folds give the tall glass faces
// broad dark-and-light lanes rather than making the mullions a wall of lamps.
function glassLanes(l:Lab,skin:Skin,rows:number[],fs:number[],weights:number[],tone:(face:number,y:number)=>T.Color){
  const values=[0,.104,.275,.458,.542,.725,.896,1];
  for(const f of fs) for(let k=1;k<rows.length;k++) for(let i=1;i<values.length;i++){
    const a=skin(rows[k-1]),b=skin(rows[k]),y=(rows[k-1]+rows[k])/2;
    l.a.q(...panel(a,b,f,values[i-1],values[i],0),tone(f,y).multiplyScalar(weights[i-1]));
  }
}

function ifc(l:Lab) {
  const n=l.n, rise=lightRise(n);
  const fs=[0,2,4,6];
  const outline=boxcut(.23);
  const tone=(f:number,y:number)=> {
    // The corners turn to colder steel while each broad face carries its own
    // horizon band. In darkness the crown is still a silver object, not a bulb.
    const horizon = Math.exp(-Math.pow((y-135)/105,2));
    const shoulder = smooth(y,245,391);
    const faceN = [1.17,.79,.96,.68,1.08,.74,.84,.72][f%8];
    return c(0x536c89).lerp(c(0x8aaec1),.28+.45*horizon)
      .lerp(c(0xb6c7ce),shoulder*.46).lerp(c(0x445b79),n*.26).multiplyScalar(faceN);
  };
  const rows=[17,54,130,220,290,335,360,379,390];
  const skin=loft(l.a,outline,[[0,38.8,36.6],[17,38.5,35.9],[54,38.1,35.6],[130,37.1,34.9],[220,35.6,33.6],
    [290,33.8,31.9],[335,32.3,30.6],[360,30.6,29],[379,28.7,26.8],[390,25.4,24.2]],tone,0,0,(f,y)=>y<17||!fs.includes(f));
  const pearl=c(0xb8cbd1).lerp(c(0x8b9ca8),n);
  const recess=c(0x526779).lerp(c(0x41506a),n);
  loft(l.b,boxcut(.27),[[0,49,46],[7,49,46],[10,47,44],[14,43,41],[20,43,41]],()=>c(0x566776));
  glassLanes(l,skin,rows,fs,[1.25,.63,.87,1.14,.83,.62,1.19],tone);
  glazing(l,skin,20,367,4.45,11,4,'ivory',.29,fs,'ifc');
  for(const i of fs){
    fins(l.b,skin,rows,i,[.031,.135,.31,.485,.515,.69,.865,.969],.007,pearl,.44);
    fins(l.b,skin,rows,i,[.075,.925],.027,recess,.32);
    // Larger mechanical spandrels, with the ordinary floor cadence reduced to
    // one narrow lip every few rows so it doesn't alias into a solid line.
    for(let y=26;y<360;y+=14.85)
      l.b.q(...panel(skin(y),skin(y+.63),i,.039,.961,.33),recess);
    for(const y of [130,221,290,336,360,378,386])
      l.b.q(...panel(skin(y),skin(y+(y>330?1.65:1.05)),i,.039,.961,.40),pearl);
  }
  // A recessed head and four solid sculpted shoulders leave genuine sky gaps.
  // Their warm inner cheeks catch the crown lighting; the outer shell stays metal.
  const inner=loft(l.b,boxcut(.24),[[388,23,22],[395,21.8,21],[400.3,19.7,19.1]],()=>recess);
  for(const f of fs){
    const j=f+1;
    const near=(u:number,y:number):V=>point(skin(y)[f],skin(y)[j],u);
    const shoulder=(u:number,y:number,inward=1):V=>{
      const a=near(u,385);
      return [a[0]*inward,y,a[2]*inward];
    };
    for(const edge of [0,1]){
      const u0=edge===0?.015:.985, u1=edge===0?.385:.615, u2=edge===0?.245:.755;
      const a=near(u0,369), b=near(u1,369);
      const c0=shoulder(u0,387,1.04),d=shoulder(u1,387,1.04);
      const e=shoulder(u0,402,.99),f0=shoulder(u2,402,.99);
      const g=shoulder(u0,408.9,.91),h=shoulder(u2,411.85,.92);
      l.b.q(a,c0,d,b,pearl);
      l.b.q(c0,e,f0,d,pearl);
      l.b.q(e,g,h,f0,pearl);
      const fold=(v:V):V=>[v[0]*.84,v[1]-1.67,v[2]*.84];
      l.b.q(e,fold(e),fold(g),g,recess);
      l.b.q(f0,h,fold(h),fold(f0),pearl);
      l.b.q(g,fold(g),fold(h),h,pearl);
      // Only the cheeks facing the open notch are lit. The geometry keeps
      // its top outline against a daylight sky as well.
      const lit=(v:V):V=>[v[0]*1.007,v[1]+.15,v[2]*1.007];
      const surf=(v:V):V=>point(v,lit(v),.95);
      l.e.q(surf(f0),surf(h),off(fold(h),0,.18,0),off(fold(f0),0,.18,0),
        lamp('ivory',rise,mix(.105,.67,rise)));
      l.e.q(surf(point(d,f0,.42)),surf(f0),surf(point(e,f0,.65)),surf(point(c0,d,.58)),
        lamp('ivory',rise,mix(.08,.49,rise)));
    }
    // Short vertical flutes inside the notch, not a bright ring around the roof.
    for(const u of [.28,.385,.495,.605,.71]){
      const a=near(u,383), b=point(inner(400.3)[f],inner(400.3)[j],u);
      const tall:V=[a[0]*.91,398+1.5*Math.abs(u-.5),a[2]*.91];
      tube(l.b,a,tall,.78,pearl,4);
      tube(l.b,tall,b,.60,recess,4);
      const scale=(p:V):V=>[p[0]*1.045,p[1],p[2]*1.045];
      tube(l.e,scale(point(a,tall,.49)),scale(tall),.42,lamp('ivory',rise,mix(.09,.54,rise)),4);
    }
  }
}

function boc(l:Lab) {
  const n=l.n;
  // PCF: a 52 m square divides into four triangular shafts which end
  // in succession. BOCHK: 315 m body and 367.4 m including the mast.
  // Retain the original artistic bearing; not a measured reconstruction.
  const dim=26,base=5;
  const p=ring(square,base,dim,dim);
  const shades=[c(0x7198b3),c(0x4a6685),c(0x587e9a),c(0x86adbf)];
  // Each sloping lid belongs to its own shaft. Shared outer coordinates
  // need not have the same height: the discontinuity exposes the next
  // shaft's vertical triangular cheek and genuinely removes mass in section.
  const tips = [[268,315,315],[251,202,257],[131,90,139],[142,192,198]];
  const m=c(0xc1d2d9).lerp(c(0xafbfc7),n);
  const silver=c(0xe1e9ed).lerp(m,n);
  const graphite=c(0x173146);
  const visibility=1-smooth(n,.12,.92);
  const capcol=c(0x849fb6).lerp(c(0x43596d),n);
  const faceSkin=(y:number)=>ring(square,y,dim,dim);
  loft(l.b,boxcut(.13),[[0,36,36],[3,36,36],[5,31.6,31.6]],()=>c(0x64727c));
  for(let i=0;i<4;i++) {
    const j=(i+1)%4, [ha,hb,hc]=tips[i];
    const a=off(p[i],0,ha-base,0),b=off(p[j],0,hb-base,0),d:V=[0,hc,0];
    // Broad sky ribbons in the exposed glass triangles. Fold the colour
    // into one opaque skin rather than a second coplanar layer or a light.
    const facetShade=(v:number,s:number)=>{
      const horizon=Math.exp(-((v-.27-.055*i)**2)/.045);
      const dusk=c(0x547496).lerp(c(0x302b52),s*.47);
      const veil=c(0x61778e).lerp(c(0xc8dae6),.26+.65*horizon);
      // Change the dominant blue of alternating planes without adding lamps.
      const sky=[0x365772,0x7599ae,0x324b68,0x7699ad][i];
      const daylight=c(sky).lerp(veil,.10+.37*horizon).multiplyScalar(.94+.13*s+.12*v);
      return daylight.lerp(dusk.lerp(veil,.12+.29*horizon),n)
        .multiplyScalar([1.30,.84,1.10,.73][i]*(.86+.11*hash(s,i,97)));
    };
    // Rows decrease towards the high vertex. Clip every piece to its
    // existing plane: this does not change the silhouette or its bounds.
    const slice=(v:number,s:number)=>point(point(a,b,s),d,v);
    for(let k=0;k<9;k++){
      const floor=k/9,ceil=(k+1)/9;
      for(let j=0;j<4;j++){
        const u=j*.25,v=(j+1)*.25;
        l.a.q(slice(ceil,u),slice(ceil,v),slice(floor,v),slice(floor,u),facetShade(floor,j*.25));
      }
    }
    // Each brace bay carries distinct, contiguous triangular reflections.
    // Interior light cannot stand in for glass; the plane is visible before
    // its perimeter light is drawn, at both hours and from both banks.
    const glass=shades[i].clone().lerp(c(0x96bed6),.32);
    const triangleGlass = (v:number)=>c(0x213e58).lerp(c(0x90bad2),v);
    const seam=(u:number,y:number):V=>off(point(p[i],p[j],u),0,y-base,0);
    l.a.q(p[i],seam(0,7),seam(1,7),p[j],glass);
    for(let k=0;k<6;k++){
      const ya=7+k*54,yb=ya+54;
      const place=(u:number,y:number)=>seam(u,Math.min(y,mix(ha,hb,u)));
      if(ya>=Math.max(ha,hb))break;
      const even=k%2===0;
      const midY=even?yb:ya;
      const m0=place(.5,midY),o0=place(0,even?ya:yb),o1=place(1,even?ya:yb);
      const colour=(v:number,t:number)=>glass.clone().multiplyScalar(mix(v,.68*v,n))
        .lerp(triangleGlass(t),visibility);
      // Visible blue/silver panels alternate as the sky reflection swings
      // from one triangular cell to the next. All panels are on the old skin.
      const faceExposure=[+.06,-.08,+.02,-.03][i];
      const g1=colour(.94+.30*hash(k,i,51),.40+.19*hash(k,i,51)+faceExposure);
      const g2=colour(.44+.23*hash(k,i,74),.09+.09*hash(k,i,74)+faceExposure);
      const g3=colour(.68+.28*hash(k,i,79),.26+.15*hash(k,i,79)+faceExposure);
      // These three triangles ARE the façade, not a coplanar highlight
      // painted over it; depth precision stays stable across the harbour.
      if (even) {
        l.a.tri(o0,m0,o1,g1);
        l.a.tri(o0,place(0,midY),m0,g2);
        l.a.tri(m0,place(1,midY),o1,g3);
      } else {
        l.a.tri(o1,m0,o0,g1);
        l.a.tri(m0,place(0,midY),o0,g2);
        l.a.tri(o1,place(1,midY),m0,g3);
      }
    }
    const facet=(t:number):[V,V]=>[point(a,d,t),point(b,d,t)];
    for(const f of [.32,.66]) {
      const [u,v]=facet(f);
      tube(l.b,off(u,0,.4,0),off(v,0,.4,0),.27,capcol.clone().multiplyScalar(i===0?1.18:.76));
    }
    // Only the exposed upper cleavage planes are built; the rest overlap inside the mass.
    const prev=tips[(i+3)%4];
    if(hc>prev[2]||ha>prev[1]) {
      const lowA=off(a,0,Math.min(0,prev[1]-ha),0),lowD:V=[0,Math.min(hc,prev[2]),0];
      const height=Math.max(hc-lowD[1],ha-lowA[1]);
      const floors=Math.max(2,Math.ceil(height/5.5));
      for(let r=0;r<floors;r++){
        const u=r/floors,v=(r+1)/floors;
        const band=capcol.clone().multiplyScalar(.85+.62*hash(i,r,723));
        l.a.q(point(lowA,a,u),point(lowD,d,u),point(lowD,d,v),point(lowA,a,v),band);
      }
    }
    const next=tips[j];
    if(hc>next[2]||hb>next[0]) {
      const lowB=off(b,0,Math.min(0,next[0]-hb),0),lowD:V=[0,Math.min(hc,next[2]),0];
      const height=Math.max(hc-lowD[1],hb-lowB[1]);
      const floors=Math.max(2,Math.ceil(height/5.5));
      for(let r=0;r<floors;r++){
        const u=r/floors,v=(r+1)/floors;
        const band=capcol.clone().multiplyScalar(1.08+.71*hash(i,r,749));
        l.a.q(point(lowD,d,u),point(lowB,b,u),point(lowB,b,v),point(lowD,d,v),band);
      }
    }
    glazing(l,faceSkin,9,Math.max(ha,hb),4.08,11,24+i,i===0?'office':'pale',.18,[i],'boc',
      (_,u,v,y)=>y+2<Math.min(mix(ha,hb,u),mix(ha,hb,v)));
    fins(l.b,faceSkin,[7,Math.min(ha,hb)-3],i,[.08,.24,.40,.60,.76,.92],.009,m,.45);
    tube(l.b,p[i],a,1.35,m);
    const bands=6, w=1.48;
    const dx=p[j][0]-p[i][0],dz=p[j][2]-p[i][2],ox=dz/(2*dim),oz=-dx/(2*dim);
    const pos=(u:number,y:number,shift:number):V=>off(point(p[i],p[j],u),ox*shift,y-base,oz*shift);
    const edge=(u:number)=>mix(ha,hb,u);
    const line=(u0:number,y0:number,u1:number,y1:number,accent:boolean)=>{
      const d0=edge(u0)-y0,d1=edge(u1)-y1;
      if(d0<=0&&d1<=0) return;
      if(d1<0) {const s=d0/(d0-d1);u1=mix(u0,u1,s);y1=edge(u1);}
      if(d0<0) {const s=d1/(d1-d0);u0=mix(u1,u0,s);y0=edge(u0);}
      // Broad dark gasket behind a light steel ridge. It adds a paired
      // value edge without enlarging the end points of any diagonal.
      const ya=pos(u0,y0,.70),yb=pos(u1,y1,.70);
      if (visibility>.05) {
        const inset=(v:V,y:number):V=>off(v,ox*-.30,y,oz*-.30);
        l.b.q(inset(ya,-2.7),inset(yb,-2.7),inset(yb,2.7),inset(ya,2.7),
          m.clone().lerp(graphite,visibility));
      }
      tube(l.b,ya,yb,w,silver,4);
      if(accent) tube(l.e,pos(u0,y0,2.14),pos(u1,y1,2.14),.67,
        lamp('pale',n,mix(.30,.54,lightRise(n))*(Math.max(y0,y1)>190?1:.71)),4);
    };
    for(let k=0;k<bands;k++){
      const ya=7+k*54,yb=ya+54;
      if(k%2===0){line(0,ya,.5,yb,true);line(1,ya,.5,yb,true);}
      else {line(.5,ya,0,yb,true);line(.5,ya,1,yb,true);}
    }
    line(0,ha,1,hb,true);
    const roofTrim=m.clone().lerp(silver,.44);
    tube(l.b,a,d,1.0,roofTrim); tube(l.b,b,d,1.0,roofTrim);
    // A soft steel spill, not a lit antenna or a copy of the real light show.
    tube(l.e,off(a,0,1.10,0),off(d,0,1.10,0),.47,lamp('pale',n,mix(.34,.82,n)));
    tube(l.e,off(b,0,1.10,0),off(d,0,1.10,0),.47,lamp('pale',n,mix(.34,.82,n)));
  }
  tube(l.b,[0,313.8,0],[0,367.4,0],.99,m,6);
  tube(l.b,[24,313.8,-24],[24,361.2,-24],.92,m,6);
  tube(l.e,[0,366.35,0],[0,367.4,0],1.04,lamp('amber',n,.6),6);
  tube(l.e,[24,360.25,-24],[24,361.2,-24],.95,lamp('amber',n,.55),6);
}

function plaza(l:Lab) {
  const n=l.n;
  // North-pointing wedge with lightly clipped corners, clear harbour-facing faces.
  const tri:P[]=[[-.09,-.90],[.09,-.90],[.97,.53],[.90,.63],[-.9,.63],[-.97,.53]];
  const fs=[1,3,5];
  const metal=c(0xbda896).lerp(c(0xa6906c),n);
  const late=lightRise(n), visibility=1-smooth(n,.10,.90);
  const oldtone=(f:number,y:number)=>glassTone(n,0xcbb29f,0x70594b)(f,y)
    .multiplyScalar([.67,1.08,.74,.84,.68,.88][f%6]);
  const skin=loft(l.a,tri,[[0,37,40],[21,36,38],[35,33,35],[150,32,34],[245,32,34],[281,31.8,33.5],[296,30,31],[307,24,26],[318,17,19],[330,8,11],[339,1.5,1.5]],oldtone,0,0,(f,y)=>!fs.includes(f) || y<21);
  // The original footprint and taper are untouched: replace each face with
  // broad co-planar glass bays. A warm leading edge meets a steel-blue recess.
  const rows=[21,35,74,113,150,184,223,245,268,281,296,307,318,330,339];
  const cols=[0,.058,.151,.30,.47,.53,.70,.849,.942,1];
  for(const f of fs) for(let k=1;k<rows.length;k++){
    const a=skin(rows[k-1]), b=skin(rows[k]), y=(rows[k-1]+rows[k])/2;
    const horizon=Math.exp(-(((y-105)/95)**2));
    const warmth=[.52,.19,.34][(f-1)/2];
    const oldY=[0,21,35,150,245,281,296,307,318,330,339];
    const band=oldY.findIndex(v=>v>y);
    const legacy=oldtone(f,(oldY[band]+oldY[band-1])/2);
    for(let j=1;j<cols.length;j++){
      const edge=j===1||j===9;
      const lane=[.83,.42,.62,.53,.44,.60,.43,.31,.70][j-1];
      const hue=c(0x2d4255).lerp(c(0xc7a07d),(.38+(.28*horizon)+warmth*.21)*(edge?1.32:1));
      hue.lerp(c(0x827d8b),smooth(y,281,332)*.52);
      hue.multiplyScalar(lane + .32 + (edge?.09:0) + .13*hash(j,f,13) + .035*(k%3));
      l.a.q(...panel(a,b,f,cols[j-1],cols[j],0),legacy.clone().lerp(hue,visibility));
    }
  }
  loft(l.b,boxcut(.26),[[0,49,44],[9,49,44],[12,45,40],[17,40,37]],()=>c(0x565961));
  glazing(l,skin,20,292,4.33,12,42,'office',.30,fs,'plaza');
  for(const f of fs){
    const lit=c(0xaa7d4d).lerp(c(0xd9a96a),late).multiplyScalar(mix(.12,.35,late));
    // Recessed golden bays separated by black glass. Keep the pyramid face dark
    // toward the ridge and allow the lit shoulder to read between surrounding offices.
    const a=skin(296),b=skin(307),d=skin(318),e=skin(330),g=skin(339);
    l.e.q(...panel(a,b,f,.11,.89,.14),lit);
    l.e.q(...panel(b,d,f,.17,.83,.14),lit.clone().multiplyScalar(.89));
    l.e.q(...panel(d,e,f,.24,.76,.13),lit.clone().multiplyScalar(.72));
    l.e.q(...panel(e,g,f,.35,.65,.12),lit.clone().multiplyScalar(.48));
    const lip=metal.clone().lerp(c(0xa58672),visibility);
    const reveal=metal.clone().lerp(c(0x364048),visibility);
    fins(l.b,skin,[6,...rows],f,[.025,.13,.29,.47,.63,.8,.975],.012,lip,.35);
    if (visibility>.05) {
      fins(l.b,skin,[35,150,245,281],f,[.074,.920],.015,reveal,.43);
      for(const y of [71,113,150,184,223,245,268,281]) {
        l.b.q(...panel(skin(y-1.85),skin(y),f,.048,.951,.34),reveal);
      }
    }
    fins(l.e,skin,[95,150,245,281],f,[.085,.915],.016,lamp('amber',n,mix(.14,.51,lightRise(n))),.56);
    fins(l.e,skin,[281,296,307,318,330,339],f,[.024,.976],.019,lamp('amber',n,mix(.20,.65,lightRise(n))),.57);
  }
  for(const y of [21,35,71,113,150,184,223,245,268,281,296,307,318,330]) belt(l.b,skin,y,.75,metal);
  // Static gold, warm white, rose, and pale violet. No timed sequence or clock replication.
  const crownBars = [[283.9,0xe5ad73],[288.0,0xffdcb0],[292.1,0xf7b9a4],[296.2,0xddcce5]] as const;
  for(const [y,hue] of crownBars) {
    belt(l.b,skin,y-.5,1.78,metal,fs,0,.51);
    belt(l.e,skin,y,1.03,c(hue).multiplyScalar(mix(.22,.90,lightRise(n))),fs,.045,.63);
  }
  belt(l.e,skin,319,.62,lamp('amber',n,mix(.16,.50,lightRise(n))),fs,.035,.61);
  tube(l.b,[0,334,0],[0,374,0],.68,metal,8);
  tube(l.e,[0,365,0],[0,374,0],.77,lamp('ivory',n,mix(.4,.84,n)),8);
}

function convention(l:Lab) {
  const n=l.n;
  // SOM / Wong & Ouyang describe a single envelope of wing-like forms,
  // not three transverse plates. Hip Hing's exterior view also shows a
  // dark, crescent-shaped clerestory between upper and lower flanks.
  // Original parameterised sculpture: no image, survey or interior asset.
  const night=lightRise(n), silver=c(0xb3c1c3).lerp(c(0x9baab5),n);
  const trim=c(0xacb9ba).lerp(c(0x899aa9),n);
  const shade=c(0x304958).lerp(c(0x263646),n);
  const limestone=c(0xb1aaa0).lerp(c(0x90959c),n);
  const curtain=c(0x507786).lerp(c(0x345366),n);
  // A harbour-facing bow and splayed sidewalls. A recessed foot and two
  // projecting concrete galleries permit the blue glass to read in silhouette.
  const plan:P[]=[[-.36,-1],[.36,-1],[.62,-.88],[.83,-.63],[.98,-.24],
    [1,.26],[.9,.72],[.69,.97],[-.69,.97],[-.9,.72],[-1,.26],[-.98,-.24],[-.83,-.63],[-.62,-.88]];
  const faces=plan.map((_,i)=>i);
  loft(l.b,plan,[[0,122,111],[2.5,122,111],[4.5,118,108]],()=>limestone.clone().multiplyScalar(.58),0,6);
  const skin=loft(l.a,plan,[[3,111,103],[7,111,103],[12.2,114,104],[18.4,115,104],
    [23.6,116,105],[29.4,118,106],[32.1,115,106]],
    (f,y)=>curtain.clone().multiplyScalar(.57+.46*hash(f,91)+.30*y/30),0,6);
  for(const f of faces){
    const inwardBow=[0,1,2,11,12,13].includes(f);
    for(const h of [8.4,14.6,20.8,27.1]){
      // Lit public rooms sit behind dark glass, with opaque floors and a
      // few dark bays. No perimeter light follows the roof silhouette.
      const count=f===0||f===7?9:4;
      for(let j=0;j<count;j++){
        const u=(j+.08)/count,v=(j+.87)/count;
        const fill=hash(Math.floor(j/2),f,Math.round(h))>.53;
        const color=fill?lamp('ivory',n,mix(.13,.45,night)):
          curtain.clone().lerp(c(0x788e93),.08+.26*hash(f,j,31));
        const batch=fill?l.e:l.a;
        batch.q(...panel(skin(h),skin(h+(inwardBow?2.7:1.8)),f,u,v,.26),color);
      }
    }
    if(inwardBow){
      fins(l.b,skin,[4,7,12,18,24,29,32],f,f===0?[.04,.22,.40,.58,.76,.96]:[.08,.58],.011,trim,.39);
      for(const y of [7.2,14.1,20.2,27.1])belt(l.b,skin,y,.50,trim,[f],0,.46);
    }else{
      for(const [y,h] of [[8.4,2.5],[16.1,2.35],[23.4,2.65]]){
        const a=skin(y),b=skin(y+h);
        l.b.q(...panel(a,b,f,0,1,1.36),limestone);
        l.b.q(...panel(a,skin(y+.56),f,0,1,1.43),shade);
      }
    }
  }
  // v is longitudinal: zero is the harbour, one the landward end.
  // Two high swept sheets meet at a spine. Each drapes over a lower,
  // broader wing; the hollow between is widest amidships and pinches
  // off at both ends. Its black-glass wall remains visible obliquely.
  const tall=(side:number,t:number,v:number):V=>{
    const arch=Math.sin(pi*v), flare=Math.sin(pi*Math.pow(v,.86));
    const span=72+39*flare-16*v;
    const seamY=44.4+5.3*v+3.7*arch;
    const lateral=1.8*arch*Math.sin(2*pi*v);
    // The two shoulders fan toward opposite front corners. The bow is a
    // separate, lower visor, not the end of a continuous barrel vault.
    const swept=mix(-81-27*t-7*t*t,121-14*t,v)+10*t*arch;
    const leaf=2.8*Math.sin(pi*t)*arch+1.8*t*flare;
    return [lateral+side*t*span, seamY-(13.4-3.4*v)*t+leaf,swept];
  };
  const low=(side:number,t:number,v:number):V=>{
    const arch=Math.sin(pi*v);
    const edge=tall(side,1,v);
    const spread=26+20*arch+5*v;
    const slit=(4.1+6.8*arch)*(.37+.63*Math.sin(pi*Math.pow(v,.79)));
    return [edge[0]+side*mix(-4,spread,t),edge[1]-slit-1.3+4.8*t*t-2.5*Math.sin(pi*t),
      edge[2]+12*t*t+3*t-(1-t)*1.6];
  };
  const segments=30,slices=12;
  const below=(p:V,h:number):V=>off(p,0,-h,0);
  const aluminum=c(0xbcc9c9).lerp(c(0xaab9c5),n);
  for(const side of [-1,1])for(const upper of [false,true]){
    const roof=upper?tall:low, w=upper?slices:6;
    for(let a=0;a<segments;a++)for(let b=0;b<w;b++){
      const v=a/segments,z=(a+1)/segments,t=b/w,u=(b+1)/w;
      const p0=roof(side,t,v),p1=roof(side,t,z),p2=roof(side,u,z),p3=roof(side,u,v);
      // Consistent winding on both wings; all top normals point upwards.
      const seam=.5+.5*Math.cos(pi*t);
      const bounce=upper?((side>0?.68:1.22)+.08*seam):(.50+.27*t);
      const cc=aluminum.clone().multiplyScalar(bounce*(.82+.17*Math.sin(pi*(v+.1))));
      if(side===1)l.b.q(p0,p1,p2,p3,cc);else l.b.q(p3,p2,p1,p0,cc);
      if(a===0||a===segments-1){
        const p=a===0?p0:p1,q=a===0?p3:p2;
        l.b.q(p,q,below(q,1.30),below(p,1.30),trim);
        const back=a===0?z:v;
        l.b.q(below(p,1.30),below(q,1.30),below(roof(side,u,back),1.30),below(roof(side,t,back),1.30),shade);
      }
      if(b===w-1){
        l.b.q(p3,p2,below(p2,1.25),below(p3,1.25),trim);
        if(upper){
          const q0=low(side,0,v),q1=low(side,0,z);
          const az=below(p2,1.25),av=below(p3,1.25);
          l.a.q(av,az,q1,q0,shade.clone().multiplyScalar(.86+.13*Math.cos(pi*v)));
          if(a%3===0)tube(l.b,point(q0,av,.05),point(q0,av,.95),.32,trim,4);
        }
      }
    }
    // A few standing seams follow the sweep, not alternating bright stripes.
    for(let j=2;j<w;j+=3)for(let i=0;i<segments;i++){
      const t=j/w,v=i/segments,z=(i+1)/segments;
      l.b.q(off(roof(side,t,v),0,.10,0),off(roof(side,t,z),0,.10,0),
          off(roof(side,t+.005,z),0,.10,0),off(roof(side,t+.005,v),0,.10,0),
          silver.clone().multiplyScalar(upper?.76:.64));
    }
  }
  // One low seaward eyebrow under both high leaves. Its shallow V in
  // plan and the sweeping, exposed front return frame the bay-facing foyer.
  const brow=(side:number,t:number,v:number):V=>{
    const p=tall(side,t,0);
    const front:V=[side*t*90,31.8+4.2*(1-t)+2.0*t*t,-132+19*t*t];
    const rear:V=[p[0]*1.005,p[1]-2.1-2.8*Math.sin(pi*t),p[2]+3.3];
    return point(front,rear,v);
  };
  for(const side of [-1,1]){
    for(let j=0;j<16;j++){
      const t=j/16,u=(j+1)/16;
      const front=brow(side,t,0),other=brow(side,u,0);
      const rear=brow(side,t,1),far=brow(side,u,1);
      const coat=c(0x8d9da8).lerp(c(0x8293a4),n).multiplyScalar(.83+.11*t);
      l.b.q(front,rear,far,other,coat);
      l.b.q(front,other,below(other,1.15),below(front,1.15),trim);
      l.a.q(rear,tall(side,t,0),tall(side,u,0),far,shade);
    }
    // Rolled landward taper in the meeting of the two main leaves.
    for(let j=0;j<segments;j++){
      const v=j/segments,w=(j+1)/segments;
      const rail=(q:number,s:number):V=>{const p=tall(side,q,s);return off(p,0,(1-q/.046)*.78,0)};
      l.b.q(rail(0,v),rail(0,w),rail(.046,w),rail(.046,v),
        c(0x667b8a).lerp(c(0x748b9e),n).multiplyScalar(side>0?.72:.91));
    }
  }
  // Tall harbour-front glazing follows the overhang like a shallow proscenium.
  for(const side of [-1,1])for(let j=0;j<12;j++){
    const t=j/12,u=(j+1)/12;
    const top=(q:number):V=>{const a=brow(side,q,0);return [a[0]*.958,a[1]-1.35,a[2]+7.4];};
    const foot=(q:number):V=>{const a=top(q);return [a[0]*.985,8.6,a[2]+1.6];};
    const x=top(t),y=top(u),a=foot(t),b=foot(u);
    l.a.q(a,x,y,b,curtain.clone().multiplyScalar(.70+.26*t));
    tube(l.b,a,x,.46,trim,4);
    for(const k of [.265,.52,.765]){
      const c0=point(a,x,k),c1=point(b,y,k);
      tube(l.b,c0,c1,.37,trim,4);
      if((j+Math.round(k*20))%5===0)
        l.e.q(point(c0,c1,.09),point(point(a,x,k+.065),point(b,y,k+.065),.09),
          point(point(a,x,k+.065),point(b,y,k+.065),.80),point(c0,c1,.80),lamp('ivory',night,mix(.10,.29,night)));
    }
  }

}

function icc(l:Lab){
  const n=l.n, rise=lightRise(n);
  // Public silhouette inspiration: KPF's exterior description (re-entrant
  // corners, taper and shingled curtain wall). Crown finish is original.
  // A prismatic slab, with real concave rebates in the corners and a markedly
  // flared skirt. Opposite ICC/IFC silhouettes should not be interchangeable.
  const corner:P[]=[[-.76,-1],[.76,-1],[.76,-.85],[.88,-.85],[1,-.72],[1,.72],[.88,.85],[.76,.85],[.76,1],[-.76,1],[-.76,.85],[-.88,.85],[-1,.72],[-1,-.72],[-.88,-.85],[-.76,-.85]];
  const fs=[0,4,8,12];
  const tone=(f:number,y:number)=>{
    const cloud=Math.exp(-Math.pow((y-181)/168,2));
    const face=[1.08,.36,.58,.72,.82,.42,.70,.42,.93,.40,.63,.53,.71,.36,.65,.46][f%16];
    const color=c(0x46617d).lerp(c(0x7892a8),.30+.32*cloud);
    const shoulder=smooth(y,386,484);
    const returnTint=f%4===0?0x7095ac:[0x465d73,0x46687f,0x6b879c,0x344859][f%5];
    return color.lerp(c(returnTint),shoulder*.62)
      .lerp(c(0x3c516c),n*.16).multiplyScalar(face);
  };
  const rows=[12,22,34,50,68,116,180,255,322,376,402,431,455,470,481,484];
  const skin=loft(l.a,corner,[[0,50,49],[9,48,48],[12,46,46],[22,39,39],[34,35,35],[50,32.3,32.3],
    [68,31.7,31.7],[116,31.6,31.6],[180,31.1,31.1],[255,30.1,30.0],[322,29.6,29.5],[376,28.9,28.8],
    [402,28.8,28.6],[431,28.7,28.4],[455,28.6,28.3],[470,28.4,28.2],[481,28.4,28.2],[484,26.8,26.6]],tone,0,0,(f,y)=>y<12||!fs.includes(f),false);
  const steel=c(0x8eaabe).lerp(c(0x7691a6),n);
  const shadow=c(0x3b526d).lerp(c(0x263b55),n);
  const crown=c(0x899eaa).lerp(c(0x62778a),n);
  // A silver edge, pitched enamel shoulders, and a shallow inset crown.
  // No plant or roof detail is reproduced. All relief stays below the old rim.
  const rim=skin(484);
  const inner=(q:number, y:number, camber:number)=>rim.map(([x,,z]):V=>
    [x*q,y+camber*(1-Math.abs(x/26.8)),z*q]);
  const satin=inner(.96,483.60,.10);
  const throat=inner(.902,481.73,.19), returnRing=inner(.86,481.08,.27);
  // A thin bright fold, a darker inner cheek and a blue satin infill.
  // The closed crown stays an abstract uninterrupted exterior surface.
  const infill=inner(.44,481.78,.46);
  const sweep:V=[-3,482.39,2];
  for(let i=0;i<rim.length;i++){
    const j=(i+1)%rim.length;
    const facing=[1.00,.85,.75,.64,.51,.48,.51,.61,.67,.81,.93,.94,.94,.95,.97,.99][i];
    const lip=c(0xb0c4c9).lerp(c(0x8298ac),n).multiplyScalar(.47+.67*facing);
    const slope=c(0x2f495c).lerp(c(0x294458),n).multiplyScalar(.73+.41*facing);
    l.b.q(rim[i],rim[j],satin[j],satin[i],lip);
    l.b.q(satin[i],satin[j],throat[j],throat[i],slope);
    l.b.q(throat[i],throat[j],returnRing[j],returnRing[i],lip.clone().multiplyScalar(.65));
    const fill=c(0x7198ac).lerp(c(0x526f8c),n).lerp(c(0x9d9386),facing*.23);
    l.b.q(returnRing[i],returnRing[j],infill[j],infill[i],fill.clone().multiplyScalar(.82+.24*facing));
    l.b.tri(infill[j],infill[i],sweep,fill.multiplyScalar(.94+.26*facing));
  }
  loft(l.b,boxcut(.26),[[0,58,57],[6,58,57],[8,55,53],[10,49,48]],()=>c(0x5f6a7d).lerp(c(0x474558),n));
  glassLanes(l,skin,rows,fs,[.81,1.08,.96,.76,.91,1.13,.77],tone);
  glazing(l,skin,23,390,4.27,11,53,'cool',.21,fs,'icc-body');
  // Soft reflections group into wide glazed courses; warm occupied courses
  // read through blinds as slivers, never four full rows of identical cells.
  for(const f of fs) for(let row=0;row<19;row++){
    const y=391+4.22*row, top=smooth(y,417,469);
    const full=hash(Math.floor((row+((f/4)%3))/4),f,64);
    const quiet=hash(Math.floor((row+1)/6),f,116);
    const stagger=(row>8?.033:0)*(f%8===0?1:-1);
    for(let k=0;k<5;k++){
      const block=hash(Math.floor((row+1)/3),k+f,51);
      const cell=hash(row,k+f,57);
      const u=.043+k*.189+stagger, v=u+[.126,.161,.143,.158,.139][k];
      const pane=c(0x516e8e).lerp(c(0x799ba9),.35+.46*block)
        .lerp(c(0xa1938a),.19*top*full)
        .multiplyScalar(mix(.93,.65,n)*(.84+.23*cell+.09*full));
      l.a.q(...panel(skin(y+.23),skin(y+3.68),f,u,v,.13),pane);
      const strength=(.19+.23*top)*(.58+.67*full)*(.66+.53*block);
      const band=hash(Math.floor((row+1)/3),Math.floor((k+f)/2),119);
      if(cell>.32+.31*block+.16*band||quiet<.20&&k>1||row===12||row===17)continue;
      const blind=.60+1.15*hash(row,k+f,31);
      const left=u+.010+cell*.023, right=v-.010-.031*hash(row,k+f,63);
      const inkTint=hash(Math.floor(row/4),Math.floor((k+f)/2),173);
      const nightInk=lamp(inkTint>.42?'ivory':'amber',rise,strength*(.73+.53*band)).lerp(c(0x8baab7),.13+.17*inkTint);
      const ink=pane.clone().lerp(c(0x758998),.16).lerp(nightInk,rise);
      const transom=hash(row,k+f,138);
      const head=3.27-.62*transom;
      if(transom>.52) {
        const mullion=mix(left,right,.43+.19*cell);
        l.e.q(...panel(skin(y+blind),skin(y+head),f,left,mullion-.004,.37),ink);
        l.e.q(...panel(skin(y+blind+.24),skin(y+head),f,mullion+.006,right,.37),ink.clone().multiplyScalar(.59+.36*transom));
      } else l.e.q(...panel(skin(y+blind),skin(y+head),f,left,right,.37),ink);
    }
  }
  // Cold spill catches a few short surfaces inside the actual recess, with
  // shadows between them. No perimeter line or full-width glowing roof.
  for(const f of [1,3,5,7,9,11,13,15]){
    for(const [y,dy,x,w] of [[463,3.9,.21,.40],[475,3.5,.25,.46],[480.2,1.5,.37,.28]] as const){
      const cool=c(0x90aecb).multiplyScalar(mix(.32,.52,rise)*(f%4===1?.82:1));
      l.e.q(...panel(skin(y),skin(y+dy),f,x,x+w,.22),cool);
    }
  }
  for(const f of fs){
    fins(l.b,skin,rows.filter(y=>y<=376),f,[.028,.085,.195,.32,.465,.535,.68,.805,.915,.972],.006,
      steel.clone().multiplyScalar(.66),.42);
    fins(l.b,skin,[376,402,431,455,470,481],f,[.033,.188,.375,.56,.746,.935],.004,
      steel.clone().multiplyScalar(.69),.38);
    // Overlap the glazing like shallow shingles. A tucked gap above each plate
    // casts the local dark tone baked into the mesh; not another shadow pass.
    for(let y=31;y<481;y+=10.75){
      const a=skin(y),b=skin(y+.43);
      const edge=steel.clone().multiplyScalar(.50+.23*hash(Math.round(y),f,44));
      l.b.q(...panel(a,b,f,.052,.948,.44),edge);
      l.b.q(...panel(b,skin(y+1.17),f,.072,.928,.32),shadow);
    }
    // At the shoulder, wide recessed blue spandrels read through a veil
    // of glass. The copper-silver on just two short pieces is indirect spill.
    for(const [y,h] of [[397,1.46],[416,1.20],[438,2.10],[459,1.31],[469,1.70],[474.5,.99]]){
      const a=skin(y),b=skin(y+h);
      l.b.q(...panel(a,b,f,.021,.979,.36),shadow.clone().lerp(crown,.28+.31*hash(y|0,f,72)));
    }
    for(const [q,y] of [[.13,428.5],[.49,469.7]] as const)
      l.e.q(...panel(skin(y),skin(y+.39),f,q,q+.23,.34),
        lamp('pale',rise,mix(.069,.23,rise)));

  }
  // Cool concealed light at the concave returns is local to the splayed canopy.
  for(const f of [1,3,5,7,9,11,13,15]){
    const col=lamp('cool',rise,mix(.12,.42,rise));
    l.e.q(...panel(skin(13),skin(34),f,.26,.71,.30),col);
  }
  for(const y of [10,385,437,474.8,482.4])
    belt(l.b,skin,y,y>470?1.10:.64,crown.clone().multiplyScalar(y===482.4?1.16:.85));
  for(const f of fs){
    const lip=steel.clone().lerp(c(0x9a9ca2),.25);
    const dark=shadow.clone().multiplyScalar(.84);
    l.b.q(...panel(skin(478.4),skin(481.42),f,.025,.975,.34),dark);
    l.b.q(...panel(skin(481.43),skin(482.05),f,.055,.945,.43),lip);
  }
}

function clock(l:Lab){
  const n=l.n;
  const sandstone=c(0xd8c9b8).lerp(c(0xd6bc99),n);
  const red=c(0xa56047).lerp(c(0xb06e4c),n);
  const copper=c(0x779b91).lerp(c(0x657b71),n);
  const oct:P[]=Array.from({length:8},(_,i)=>{
    const t=pi*(i/4-.625); return [Math.cos(t),Math.sin(t)];
  });
  const skin=loft(l.b,boxcut(.13),[[0,4,4],[1.5,4,4],[2,3.75,3.75],[6,3.75,3.75],[7,3.45,3.45],[21,3.45,3.45],[22,3.55,3.55],[26,3.47,3.47],[28.8,3.48,3.48],[29.7,4.02,4.02],[31,3.86,3.86],[32,3.59,3.59]],(f,y)=>y<6||y>=29?sandstone:red.clone().multiplyScalar(.89+.17*hash(f,12)));
  for(const y of [2.1,6,9,15.1,20.9,23.1,28.1,29.8,30.6,31.8]) belt(l.b,skin,y,y<10?.24:.36,sandstone,[0,2,4,6],0,.10);
  const stoneWash =(weight:number)=>c(0xfad1a0).multiplyScalar(mix(.14,.31,lightRise(n))*weight);
  for(const q of [0,2,4,6]){
    const levels=[2,6,7,13,21,22,26,28.8,29.7,31,31.99];
    for(let j=1;j<levels.length;j++) {
      const y=levels[j], a=skin(levels[j-1]),b=skin(y);
      const w=(.65+.35*Math.exp(-Math.pow((y-14)/13,2)))*(q===0?.98:.78);
      for(const u of [.032,.853]) l.e.q(...panel(a,b,q,u,u+.11,.049),stoneWash(w));
    }
    for(const y of [6,9,15.1,23.1,28.1,29.8,30.6,31.71])
      belt(l.e,skin,y,.16,stoneWash(y<28?.65:1.1),[q],.055,.19);
  }
  const lantern=loft(l.b,oct,[[31.9,3.1,3.1],[33.7,2.65,2.65],[39.8,2.55,2.55],[40.2,2.87,2.87],[41.3,2.65,2.65]],(f,y)=>y<34||y>39.8?sandstone:c(0x2e2425));
  const tops:Levels=Array.from({length:7},(_,i)=>{
    const r=pi/2*i/6;return [41.3+2.7*Math.sin(r),Math.max(.09,2.65*Math.cos(r)),Math.max(.09,2.65*Math.cos(r))];
  });
  loft(l.b,oval12(),tops,(face,y)=>copper.clone().multiplyScalar(
    .92+.22*Math.cos(face*pi/6)+.17*(y-41.3)/2.7));
  tube(l.b,[0,44,0],[0,51,0],.12,copper,6);
  const rail=lantern(34),rib=lantern(40.5);
  for(let i=0;i<8;i++){
    tube(l.b,rail[i],rib[i],.24,sandstone,6);
    l.e.q(...panel(lantern(34.6),lantern(38.5),i,.23,.77,.15),lamp('amber',n,mix(.31,.90,lightRise(n))));
  }
  belt(l.b,lantern,34,.32,sandstone,[0,1,2,3,4,5,6,7],0,.16);
  belt(l.b,lantern,39.5,.49,sandstone,[0,1,2,3,4,5,6,7],0,.22);
  belt(l.e,lantern,39.69,.29,stoneWash(1.40),undefined,.039,.25);
  belt(l.e,lantern,34.09,.17,stoneWash(1.19),undefined,.070,.23);
  function oval12():P[]{
    return Array.from({length:12},(_,i)=>[Math.cos(pi*i/6),Math.sin(pi*i/6)]);
  }
  for(let side=0;side<4;side++) {
    const q=side*2;
    const r0=skin(25.8),r1=skin(25.9);
    const [a,_,__,d]=panel(r0,r1,q,.5,.5001,.19);
    const j=(q+1)%r0.length;
    const dx=r0[j][0]-r0[q][0],dz=r0[j][2]-r0[q][2],mag=Math.hypot(dx,dz);
    const p=(x:number,y:number,shift=0):V=>off(a,(x*dx+shift*dz)/mag,y,(x*dz-shift*dx)/mag);
    for(const at of [10.4,16.35,20.95]){
      l.b.q(...panel(skin(at),skin(at+2.0),q,.37,.63,.13),sandstone);
      l.a.q(...panel(skin(at+.25),skin(at+1.75),q,.418,.582,.23),c(0x323440));
      l.e.q(...panel(skin(at+.36),skin(at+1.50),q,.466,.534,.25),lamp('amber',n,mix(.14,.44,n)));
      const ped=panel(skin(at+2.15),skin(at+2.65),q,.32,.68,.18);
      l.b.tri(ped[0],point(ped[1],ped[2],.5),ped[3],sandstone);
    }
    for(let i=0;i<32;i++) {
      const theta=i*pi/16, beta=(i+1)*pi/16;
      const cir=(r:number,t:number,shift:number)=>p(r*Math.cos(t),r*Math.sin(t),shift);
      l.b.q(cir(1.62,theta,.018),cir(1.62,beta,.018),cir(1.36,beta,.03),cir(1.36,theta,.03),sandstone);
      l.e.tri(p(0,0,.09),cir(1.38,theta,.075),cir(1.38,beta,.075),lamp('ivory',n,mix(.50,1.0,lightRise(n))));
    }
    for(let k=0;k<12;k++) {
      const t=k*pi/6;
      tube(l.e,p(1.00*Math.cos(t),1.00*Math.sin(t),.115),p(1.18*Math.cos(t),1.18*Math.sin(t),.115),.036,c(0x333138),4);
    }
    tube(l.e,p(0,0,.14),p(-.65,.58,.14),.065,c(0x272532),4);
    tube(l.e,p(0,0,.145),p(.71,.77,.145),.058,c(0x272532),4);
    if(!Number.isFinite(d[0])) throw new Error('Clock geometry degenerate');
  }
}

export function makeCrowns(night:number,ground:(x:number,z:number)=>number):T.Group {
  const n=T.MathUtils.clamp(night,0,1);
  const root=new T.Group(); root.name='维港六景｜地标外观';
  const facade=new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.08,side:T.DoubleSide});
  const detail=new T.MeshStandardMaterial({vertexColors:true,roughness:.71,metalness:.05,side:T.DoubleSide});
  // Vertex-color-bounded ambient bounce makes glass, bricks, and roof metal
  // legible even on the side away from the scene lights. Keeping it in the
  // same opaque batch preserves both main and mirror draw budgets.
  for (const [mat,amount] of [[facade,mix(.29,.188,n)],[detail,mix(.261,.24,n)]] as const) {
    mat.emissive.set(0xffffff);
    mat.emissiveIntensity=amount;
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n  totalEmissiveRadiance *= vColor.rgb;\n#endif'
      );
    };
  }
  const lighting=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const builders=[ifc,boc,plaza,convention,icc,clock];
  const bearings=[-.05,-.31,.05,0,.11,-.11]; // artistic; broad waterfront orientation only
  for(let i=0;i<builders.length;i++){
    const row=crowns[i];
    const l:Lab={a:new Batch(),b:new Batch(),e:new Batch(),n};
    const g=new T.Group();g.name=row.name;
    builders[i](l);
    g.position.set(row.x,ground(row.x,row.z),row.z);
    g.rotation.y=bearings[i];
    g.userData.landmark = {...row};
    g.add(l.a.mesh(facade,'玻璃与围护'),l.b.mesh(detail,'边框与冠部'),l.e.mesh(lighting,'发光窗与亮线'));
    root.add(g);
  }
  return root;
}
