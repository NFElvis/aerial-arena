import * as T from 'three'
import type {Airframe} from './fleet.ts'
import {exterior} from './outerShape.ts'
import {serial} from './livery.ts'
import type {Surface} from './surfaces.ts'
export {wingSkin} from './surfaces.ts'

export type Pt=[number,number,number]
export type Builder={
  display?:boolean,parked?:boolean
  add:(geometry:T.BufferGeometry,m:T.Material)=>void
  surface:(points:Pt[],m:T.Material,uv?:[number,number][])=>void
  shell:(sections:number[][],m:T.Material,x?:number,n?:number)=>void
  outline:(sections:number[][],rim:T.BufferGeometry)=>void
  paint:T.Material,lower:T.Material,cowl:T.Material,silver:T.Material,edge:T.Material,black:T.Material,titanium:T.Material,
  coal:T.Material,accent:T.Material,glass:T.Material,trim:T.Material
  nozzle:(side:number)=>void
  flap:(part:Surface)=>void
}

// Subdivide consecutive hull rings with constrained tangents. Hard junctions
// (trim rings and the interior of an opening) keep their original profiles.
export function loft(rows:number[][],density=1){
  const out=[rows[0]]
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],pre=rows[i-2]??a,post=rows[i+1]??b
    const steps=Math.min(6*density,Math.ceil((b[0]-a[0])*2.2*density))
    for(let j=1;j<steps;j++){
      const u=j/steps
      out.push(a.map((x,k)=>{
        if(!k)return x+(b[k]-x)*u
        const diff=b[k]-x
        const tangent=(d:number)=>d*diff<=0?0:2*d*diff/(diff+d)
        return x+diff*u*u*(3-2*u)+u*(1-u)*((1-u)*tangent(x-pre[k])-u*tangent(post[k]-b[k]))
      }))
    }
    out.push(b)
  }
  return out
}
function tube(points:Pt[],radius:number){
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),Math.max(5,points.length),radius,5,false)
}
export function canopy(id:Airframe,b:Builder,top:(x:number,z:number)=>number){
  const {add,black,edge,titanium,glass,coal,trim,silver,accent}=b
  const [z,w,l,h]=exterior[id].glass
  const y=top(0,z)-.052
  const local=(x:number,v:number,q:number):Pt=>[x*w,y+v*h,z+q*l]
  // The glass follows a changing sill height: at the front the rake flows
  // out of the deck; at the back it lands exactly on the dorsal shoulder.
  const r=loft([[-2.57,.04,.008],[-2.3,.397,.131],[-1.94,.651,.422],[-1.53,.823,.701],
    [-.71,.962,.941],[.21,1,1.0],[1.1,.933,.897],[1.89,.744,.563],
    [2.31,.52,.235],[2.58,.256,.055],[2.68,.03,.008]],b.display?3:1)
  const arc=(k:number,t:number,s=1):Pt=>{
    const [q,ww,hh]=r[k]
    const rise=Math.cos(t),zz=z+q*l+.089*rise*Math.sin(-q)
    const sill=top(w*ww,z+q*l)+.017,cap=top(0,zz)+hh*h+.011
    return [w*s*ww*Math.sin(t),sill+(cap-sill)*rise*s,zz]
  }
  const n=b.display?64:32,v:number[]=[],f:number[]=[]
  for(let i=0;i<r.length;i++)for(let j=0;j<=n;j++){
    v.push(...arc(i,(j/n-.5)*Math.PI))
    if(i&&j){
      const p=i*(n+1)+j
      f.push(p-n-2,p-1,p-n-1,p-n-1,p-1,p)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(f)
  geo.computeVertexNormals();add(geo,glass)
  const seal=new T.MeshStandardMaterial({color:0x0e151b,roughness:.79,metalness:.045})
  const frame=new T.MeshStandardMaterial({color:0x65717a,roughness:.415,metalness:.72})
  for(const side of [-1,1]){
    const sill=r.map((_,k)=>arc(k,side*Math.PI/2))
    add(tube(sill,.042),edge)
    add(tube(sill.map(([x,a,q])=>[x,a+.031,q]),.016),black)
    for(let j=1;j<sill.length-1;j++){
      // At flight distance each pin is a fraction of a pixel. Spend those
      // triangles on the continuous canopy frame and visible intake instead.
      if(!b.display&&j%3!==1)continue
      const [x,a,q]=sill[j]
      const pin=b.display?new T.CylinderGeometry(.014,.014,.009,8).rotateZ(Math.PI/2):new T.OctahedronGeometry(.012)
      add(pin.translate(x+.039*side,a,q),silver)
    }
    // The seal sits behind the metallic sill. Give it a lip, depth and
    // two real catches instead of hiding the edge of the dome with paint.
    const path=r.map((_,k)=>arc(k,side*1.455,1.018))
    for(let j=1;j<r.length;j++){
      const prev=j-1
      b.surface([sill[prev],sill[j],path[j],path[prev]],seal)
      if(b.display){
        const up=(i:number)=>arc(i,side*1.415,1.02)
        b.surface([path[prev],path[j],up(j),up(prev)],frame)
      }
    }
    for(const q of [-.71,1.1]){
      const k=r.findIndex(t=>t[0]===q),p=path[k]
      add(new T.BoxGeometry(.066,.091,.166).translate(...p),edge)
      if(b.display)add(new T.BoxGeometry(.026,.049,.096).translate(p[0]+.032*side,p[1],p[2]),trim)
    }
  }
  for(const cut of [-1.53,1.89,2.31]){
    const k=r.findIndex(row=>row[0]===cut)
    const count=b.display?42:16
    const band=Array.from({length:count+1},(_,j)=>arc(k,(j/count-.5)*Math.PI,1.009))
    add(tube(band,cut===2.31?.041:cut<0?.024:.032),black)
    add(tube(band.map(([x,a,q])=>[x,a,q-.019]),.009),edge)
    if(b.display){
      add(tube(band.map(([x,a,q])=>[x,a,q+.022]),.008),titanium)
      for(let j=2;j<count;j+=4)add(new T.SphereGeometry(.012,8,6).translate(...arc(k,(j/count-.5)*Math.PI,1.045)),silver)
    }
  }
  // Recessed coaming, seat, headrest and a small helmet behind tinted glass.
  const suit=new T.MeshStandardMaterial({color:0x464934,roughness:.81,metalness:.035})
  const helmet=new T.MeshStandardMaterial({color:0x86877c,roughness:.45,metalness:.18})
  const visor=new T.MeshStandardMaterial({color:0x20252c,roughness:.119,metalness:.52})
  const oval=(x:number,v:number,q:number,dx:number,dy:number,dz:number,m:T.Material,n=12)=>{
    const slices=b.display?n:Math.max(8,Math.round(n*.78))
    add(new T.SphereGeometry(1,slices,Math.ceil(slices*.62)).scale(dx*w,dy*h,dz*l).translate(...local(x,v,q)),m)
  }
  oval(0,.028,.06,.983,.228,2.1,coal)
  oval(0,.113,-1,.86,.314,.66,black)
  oval(0,.17,.79,.68,.42,.51,coal)
  // Bevelled headrest over the padded seat. Its two bands and rear face
  // are particularly visible through the dome in a banked chase view.
  const headrest=(q:number,inset:number)=>[
    local(-.41+inset,.32,q),local(-.411+inset,.711,q+.073),
    local(-.292+inset,.824-inset,q+.094),local(.292-inset,.824-inset,q+.094),
    local(.411-inset,.711,q+.073),local(.41-inset,.32,q)]
  const bands=[headrest(.608,.041),headrest(.666,0),headrest(.916,0),headrest(.968,.052)]
  b.surface(bands[0],black);b.surface(bands[3],coal)
  for(let i=1;i<bands.length;i++)for(let j=0;j<5;j++){
    const a=bands[i-1],c=bands[i]
    b.surface([a[j],c[j],c[j+1],a[j+1]],i===2?black:edge)
  }
  // Ejection rails and the sight projector are visible above the coaming.
  // Keep both on the inside of the canopy, even on the narrow single jet.
  const optic=new T.MeshStandardMaterial({color:0x497f77,roughness:.16,metalness:.41})
  b.surface([local(-.246,.42,-.882),local(.246,.42,-.882),
    local(.189,.721,-.744),local(-.189,.721,-.744)],optic)
  const pad=(x:number,y:number,q:number,dx:number,dy:number,dz:number,m:T.Material)=>
    add(new T.BoxGeometry(dx*w,dy*h,dz*l).translate(...local(x,y,q)),m)
  pad(0,.534,.99,.558,.28,.041,seal)
  pad(0,.577,1.018,.357,.087,.021,trim)
  if(b.display)for(const x of [-.118,.012,.106])pad(x,.578,1.035,.028,.072,.017,black)
  if(!b.parked){
    oval(0,.576,.356,.286,.286,.216,black)
    oval(0,.693,.344,.302,.263,.207,helmet,18)
    oval(0,.679,.231,.314,.148,.171,visor,16)
    oval(0,.544,.169,.149,.111,.147,edge,10)
    oval(0,.301,.346,.538,.226,.412,suit)
    add(tube([local(0,.532,.055),local(.073,.446,-.046),local(.197,.334,-.071),local(.316,.22,-.04)],.032),black)
    add(tube([local(-.26,.862,.315),local(-.172,.92,.317),local(.01,.964,.322),local(.196,.89,.32)],.014),edge)
  }else{
    for(let j=0;j<6;j++)oval(0,.26+j*.065,.498+.03*j,.39,.07,.145,suit,24)
    oval(0,.721,.652,.305,.116,.103,black,24)
  }
  for(const s of [-1,1]){
    const block=(x:number,v:number,q:number,dx:number,dy:number,dz:number,m:T.Material)=>
      add(new T.BoxGeometry(dx*w,dy*h,dz*l).translate(...local(s*x,v,q)),m)
    block(.48,.46,.827,.127,.76,.28,black);block(.46,.78,.829,.166,.042,.296,titanium)
    block(.483,.475,1.004,.067,.549,.055,frame)
    if(b.display){
      // The two independent buckles follow their straps down the seat.
      block(.486,.593,1.039,.049,.056,.023,silver)
      block(.478,.35,1.043,.111,.097,.061,seal)
      block(.226,.399,.043,.102,.077,.088,trim)
      block(.22,.401,.01,.056,.049,.034,black)
      add(tube([local(s*.564,.297,-.73),local(s*.648,.308,-.104),
        local(s*.592,.294,.769),local(s*.523,.491,1.061)],.012),seal)
      // Anti-glare hood, with separate sloped bezels and a glass lens.
      block(.329,.413,-.833,.175,.068,.271,seal)
      block(.337,.465,-.769,.116,.029,.138,frame)
      block(.333,.485,-.759,.079,.017,.074,optic)
    }
    block(.418,.24,1.38,.11,.29,.94,edge);block(.465,.34,1.177,.088,.07,.3,accent)
    block(.62,.176,.04,.127,.156,1.94,titanium)
    block(.614,.248,-.122,.127,.047,1.6,black)
    for(const v of [-.562,-.412,.208,.47])block(.62,.28,v,.103,.025,.081,v===-.412?accent:trim)
    if(b.parked){
      for(let k=0;k<12;k++)block(.617,.271,-.768+.087*k,.076,.044,.036,k%4?edge:trim)
      add(tube([local(s*.31,.745,.682),local(s*.34,.602,.432),local(s*.28,.481,.377)],.028),titanium)
    }else{
      add(tube([local(s*.395,.32,.211),local(s*.474,.228,-.018),local(s*.266,.301,-.368)],.051),suit)
      oval(s*.425,.321,.291,.164,.154,.245,suit,8)
      oval(s*.276,.606,.385,.055,.122,.087,edge,8)
      block(.276,.626,.372,.066,.053,.049,titanium)
    }
    add(tube([local(s*.43,.73,.779),local(s*.34,.844,.774),local(s*.291,.777,.774)],.022),trim)
  }
  for(let k=0;k<4;k++){
    const q=1.15+.181*k
    add(new T.BoxGeometry((.67-k*.046)*w,(.232-k*.018)*h,.092*l).rotateX(.16).translate(...local(0,.34-k*.019,q)),k===0?titanium:edge)
  }
  add(new T.BoxGeometry(.485*w,.233*h,.045).rotateX(-.23).translate(...local(0,.445,-.765)),edge)
  // Glare shield, instrument combiner, a gasket and muted woven belts.
  b.surface([local(-.266,.401,-.871),local(.266,.401,-.871),local(.197,.738,-.736),local(-.197,.738,-.736)],glass)
  for(const s of [-1,1]){
    add(tube([local(s*.265,.403,-.868),local(s*.22,.61,-.784),local(s*.197,.738,-.736)],.016),edge)
    const strap=(x:number)=>[local(s*x,.217,.005),local(s*x,.352,.032),local(s*x,.46,.201),
      local(s*x,.496,.353),local(s*x,.451,.629)]
    const a=strap(.261),c=strap(.368)
    for(let i=1;i<a.length;i++)b.surface([a[i-1],a[i],c[i],c[i-1]],edge)
    add(new T.BoxGeometry(.114*w,.064*h,.051*l).rotateX(.49).translate(...local(s*.31,.408,.107)),titanium)
  }
}

// Reserve unused space alongside the nose, opposite the vertical-fin patch.
// Developing the cowls here keeps the markings readable on vertical faces.
export const inletPatch={left:774,top:16,width:234,height:208}

// A swept-in lip, recessed dark throat, internal baffles and curved fairing.
// These are decorative shells in local model coordinates.
export function inlet(id:Airframe,side:number,b:Builder){
  const {add,surface,edge,black,coal,titanium,silver,lower,paint}=b
  const [x,z,w,h,y,sweep]={
    falcon:[1.54,-3.79,.624,.524,-.402,.433],wisp:[1.177,-2.191,.418,.417,-.328,.393],
    volt:[1.507,-4.019,.578,.398,-.464,.494],orca:[1.805,-3.243,.718,.604,-.479,.33],
    raven:[1.423,-2.402,.521,.491,-.381,.437]
  }[id]
  const at=(u:number,v:number,d:number):Pt=>[side*(x+u*w+.035*d),y+h*v,z+u*w*sweep-v*h*.367+d]
  const corners={
    falcon:[[-.953,.972],[1,1],[.541,-.918],[.398,-.998],[-.703,-.976],[-.943,-.816]],
    wisp:[[-.923,.98],[.677,1],[1,.536],[.923,-.426],[.384,-.969],[-.398,-1],[-.905,-.713]],
    volt:[[-.967,1],[1,1],[.727,-.948],[-.672,-.984]],
    orca:[[-.97,.951],[.913,.99],[.99,.26],[.83,-.694],[.565,-.985],[-.861,-.974]],
    raven:[[-.953,.951],[.712,.996],[.987,.676],[.591,-.91],[.286,-.987],[-.816,-.904]]
  }[id]
  const loop:number[][]=[]
  // Rounded corners with long straight tangents and a narrow rolled lip.
  for(let i=0;i<corners.length;i++){
    const a=corners[(i+corners.length-1)%corners.length],p=corners[i],c=corners[(i+1)%corners.length]
    for(const t of [0,.33,.67,1]){
      const radius=id==='wisp'?.303:id==='volt'?.096:.166
      loop.push(p.map((v,k)=>v+radius*((a[k]-v)*(1-t)**2+(c[k]-v)*t*t)))
    }
  }
  const rim=(factor:number,depth:number,rise=0)=>loop.map(([u,v])=>at(u*factor,v*factor+rise,depth))
  function band(a:Pt[],c:Pt[],m:T.Material,from=0,to=.049){
    const g=new T.BufferGeometry(),f:number[]=[]
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      f.push(i,j,a.length+i,j,a.length+j,a.length+i)
    }
    g.setAttribute('position',new T.Float32BufferAttribute([...a,...c].flat(),3))
    if(m===paint||m===lower){
      const uv:number[]=[],{left,top,width,height}=inletPatch
      for(const t of [from,to])for(const [u,v] of loop){
        uv.push((left+width*t)/1024,1-(top+height*(.5-v*.418+u*.046))/1280)
      }
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    }
    g.setIndex(f);g.computeVertexNormals();add(g,m)
  }
  const layers=[rim(1.031,.061),rim(1,-.017),rim(.967,-.032),rim(.938,-.011),rim(.873,.122),rim(.755,.352)]
  for(let i=1;i<layers.length;i++)band(layers[i-1],layers[i],[paint,silver,edge,titanium,black][i-1],.049,0)
  // Deepen the pocket rather than ending the rolled lip on a black card.
  // The inner rim breaks the reflection at oblique views; the recessed
  // graphite webs remain subdued at the normal game camera distance.
  const inner=rim(.721,.462,.029),dark=rim(.622,.605,.066)
  band(layers.at(-1)!,inner,edge)
  band(inner,dark,coal)
  surface(dark,coal)
  // A recessed guide-vane stage behind the splitter. The roots lean
  // into the intake and the dull pressure face alternates with a thinner
  // leading edge. The stage is stationary and shadowed by the lip.
  const blades={falcon:13,wisp:11,volt:14,orca:12,raven:13}[id]
  const step=Math.PI*2/blades
  const hub=(t:number,r:number,d:number)=>at(-.055+Math.cos(t)*r,.052+Math.sin(t)*r,d)
  const vanes=new T.MeshStandardMaterial({color:0x394046,roughness:.54,metalness:.57})
  const cavity=new T.MeshStandardMaterial({color:0x0c1116,roughness:.91,metalness:.06})
  for(let j=0;j<blades;j++){
    const t=j*step
    surface([hub(t,.124,.509),hub(t+step*.92,.112,.561),hub(t+step*1.18,.519,.582),
      hub(t+step*.52,.501,.528)],j%3?vanes:black)
    if(b.display)surface([hub(t,.124,.506),hub(t+.035,.126,.511),hub(t+step*.55,.506,.53),
      hub(t+step*.52,.501,.526)],edge)
    surface([hub(t,.134,.508),hub(t+step,.134,.508),at(-.054,.051,.422)],cavity)
  }
  const guides=id==='volt'?[-.47,-.23,.17,.39]:id==='wisp'?[-.32,.23]:[-.416,-.196,.292]
  for(const u of guides){
    const a=at(u-.038,.619,.311),c=at(u,-.559,.346)
    surface([a,c,at(u+.124,-.529,.548),at(u+.08,.603,.566)],black)
    surface([a,c,at(u+.024,-.566,.333),at(u-.017,.638,.301)],edge)
  }
  // Splitter along the inboard wall, ahead of the recessed nose of the
  // duct. Do not mount anything across the adjacent gun port.
  surface([at(-.78,.781,.052),at(-.747,-.673,.115),at(-.61,-.47,.475),at(-.693,.572,.371)],black)
  surface([at(-.78,.781,.052),at(-.747,-.673,.115),at(-.712,-.663,.114),at(-.749,.761,.049)],titanium)
  if(b.display){
    band(rim(.987,-.028),rim(.974,-.035),silver)
    band(rim(.892,.083),rim(.886,.112),cavity)
    for(const t of [-.5,-.29,-.09,.151,.378,.575]){
      add(new T.OctahedronGeometry(.016).translate(...at(t,.984,-.02)),titanium)
    }
  }
  const shoulder=rim(1.071,.66,.018),back=rim(1.098,1.684,.115)
  band(layers[0],shoulder,paint,.049,.298);band(shoulder,back,b.cowl,.298,.655)
  // The aft edge must tuck completely inside the adjacent hull. Without this
  // return the dark throat is also visible from above and behind the canard.
  const center=id==='wisp'?.79:id==='falcon'?1.35:id==='orca'?1.48:1.27
  const root=loop.map(([u,v]):Pt=>[side*(center+u*.458),-.083+v*.451,z+2.94+u*.13])
  band(back,root,paint,.655,1)
  add(tube([at(.63,1.007,.017),at(.742,1.028,.28),at(.826,1.08,.72),at(.827,1.14,1.27)],.012),titanium)
}

// Wrap squadron stencils around the actual front hull rings, keeping them
// separate from the plan-view pigment so they remain legible in profile.
export function placards(id:Airframe,team:number,rows:Pt[][]|T.BufferGeometry){
  const c=document.createElement('canvas')
  c.width=640;c.height=192
  const g=c.getContext('2d')!
  const dark=id==='volt'||id==='raven'
  const ink=dark?'#c5c3b9':'#20272c'
  g.font='bold 56px Arial';g.fillStyle=ink
  g.fillText(serial(id,team),24,114)
  g.fillRect(24,125,86,2);g.font='bold 12px monospace';g.fillText('FORWARD',24,144)
  // A compact maintenance chevron and small caution placard. Keep the
  // aft margin clear: it approaches the wing-root crease on shorter noses.
  g.strokeStyle='#9f442a';g.lineWidth=5;g.beginPath()
  g.moveTo(348,61);g.lineTo(418,61);g.lineTo(383,117);g.closePath();g.stroke()
  g.fillStyle=ink;g.fillRect(367,76,32,3);g.fillRect(373,84,20,2)
  g.fillStyle='#303332';g.fillRect(459,67,82,45)
  g.fillStyle='#cfad70';g.fillRect(466,73,46,7);g.fillRect(466,86,65,3);g.fillRect(466,94,50,3);g.fillRect(466,101,42,2)
  const tex=new T.CanvasTexture(c);tex.anisotropy=4;tex.colorSpace=T.SRGBColorSpace
  const paper=new T.MeshStandardMaterial({map:tex,side:T.DoubleSide,roughness:.69,transparent:true,opacity:.76,depthWrite:false})
  paper.forceSinglePass=true
  if(rows instanceof T.BufferGeometry)return new T.Mesh(rows,paper)
  const p:number[]=[],uv:number[]=[],indices:number[]=[]
  const first=rows[0][0][2],last=rows.at(-1)![0][2]
  for(const side of [-1,1])for(const [i,row] of rows.entries()){
    for(const [j,[x,y,z]] of row.entries()){
      const u=(z-first)/(last-first),n=row.length,k=p.length/3
      p.push(side*x,y,z);uv.push(side<0?u:1-u,.5+(y-.226)/.648)
      if(i*j)indices.push(k-n-1,k-1,k-n,k-n,k-1,k)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals()
  return new T.Mesh(geo,paper)
}
