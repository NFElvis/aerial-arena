import * as T from 'three'
import type {Airframe} from './fleet.ts'
import type {Surface} from './surfaces.ts'
export {wingSkin} from './surfaces.ts'

export type Pt=[number,number,number]
export type Builder={
  add:(geometry:T.BufferGeometry,m:T.Material)=>void
  surface:(points:Pt[],m:T.Material,uv?:[number,number][])=>void
  shell:(sections:number[][],m:T.Material,x?:number,n?:number)=>void
  cone:T.Material,paint:T.Material,lower:T.Material,silver:T.Material,edge:T.Material,black:T.Material,titanium:T.Material,
  coal:T.Material,accent:T.Material,glass:T.Material,trim:T.Material
  nozzle:(x:number,y:number,z:number,r:number)=>void
  flap:(part:Surface)=>void
}

// Subdivide consecutive hull rings with constrained tangents. Hard junctions
// (trim rings and the interior of an opening) keep their original profiles.
export function loft(rows:number[][]){
  const out=[rows[0]]
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],pre=rows[i-2]??a,post=rows[i+1]??b
    const steps=Math.min(6,Math.ceil((b[0]-a[0])*2.2))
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
export function canopy(id:Airframe,b:Builder){
  const {add,black,edge,titanium,glass,coal,trim,silver,accent}=b
  const [z,y,w,l,h]={
    falcon:[-4.18,.76,.71,1,.83],orca:[-4.56,1.094,.925,1.04,1.02],
    volt:[-5.46,.795,.69,1.1,.76],raven:[-4.16,.812,.684,1,.78],wisp:[-3.66,.81,.61,.835,.68]
  }[id]
  const local=(x:number,v:number,q:number):Pt=>[x*w,y+v*h,z+q*l]
  const r=loft([[-2.57,.07,.035,-.15],[-2.1,.56,.33,-.075],[-1.6,.812,.68,.005],
    [-.71,.978,.936,.03],[.21,1,1,.054],[1.1,.937,.911,.08],[1.86,.754,.669,.15],
    [2.3,.52,.46,.166],[2.68,.26,.21,.188]])
  const arc=(k:number,t:number,s=1):Pt=>{
    const [q,ww,hh,offset]=r[k]
    return local(s*ww*Math.sin(t),offset+s*hh*Math.cos(t),q)
  }
  const n=24,v:number[]=[],f:number[]=[]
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
  for(const side of [-1,1]){
    const sill=r.map((_,k)=>arc(k,side*Math.PI/2))
    add(tube(sill,.053),edge)
    add(tube(sill.map(([x,a,q])=>[x,a+.045,q]),.022),black)
    for(let j=1;j<sill.length-1;j++){
      const [x,a,q]=sill[j]
      add(new T.OctahedronGeometry(.012).translate(x+.049*side,a,q),silver)
    }
  }
  for(const cut of [-1.6,1.86,2.3]){
    const k=r.findIndex(row=>row[0]===cut)
    const band=Array.from({length:17},(_,j)=>arc(k,(j/16-.5)*Math.PI,1.009))
    add(tube(band,cut===2.3?.067:.043),black)
    add(tube(band.map(([x,a,q])=>[x,a,q-.034]),.013),edge)
  }
  // Recessed coaming, seat, headrest and a small helmet behind tinted glass.
  const suit=new T.MeshStandardMaterial({color:0x464934,roughness:.81,metalness:.035})
  const helmet=new T.MeshStandardMaterial({color:0xa1a196,roughness:.45,metalness:.18})
  const visor=new T.MeshStandardMaterial({color:0x20252c,roughness:.119,metalness:.52})
  const oval=(x:number,v:number,q:number,dx:number,dy:number,dz:number,m:T.Material,n=12)=>
    add(new T.SphereGeometry(1,n,Math.ceil(n*.62)).scale(dx*w,dy*h,dz*l).translate(...local(x,v,q)),m)
  oval(0,.028,.06,.983,.228,2.1,coal)
  oval(0,.113,-1,.86,.314,.66,black)
  oval(0,.17,.79,.68,.42,.51,coal)
  add(new T.BoxGeometry(.88*w,.62*h,.34*l).rotateX(.16).translate(...local(0,.532,.86)),black)
  oval(0,.576,.356,.286,.286,.216,black)
  oval(0,.693,.344,.302,.263,.207,helmet,18)
  oval(0,.679,.231,.314,.148,.171,visor,16)
  oval(0,.544,.169,.149,.111,.147,edge,10)
  oval(0,.301,.346,.538,.226,.412,suit)
  add(tube([local(0,.532,.055),local(.073,.446,-.046),local(.197,.334,-.071),local(.316,.22,-.04)],.032),black)
  add(tube([local(-.26,.862,.315),local(-.172,.92,.317),local(.01,.964,.322),local(.196,.89,.32)],.014),edge)
  for(const s of [-1,1]){
    const block=(x:number,v:number,q:number,dx:number,dy:number,dz:number,m:T.Material)=>
      add(new T.BoxGeometry(dx*w,dy*h,dz*l).translate(...local(s*x,v,q)),m)
    block(.48,.46,.827,.127,.76,.28,black);block(.46,.78,.829,.166,.042,.296,titanium)
    block(.418,.24,1.38,.11,.29,.94,edge);block(.465,.34,1.177,.088,.07,.3,accent)
    block(.62,.176,.04,.127,.156,1.94,titanium)
    oval(s*.425,.321,.291,.164,.154,.245,suit,8)
    oval(s*.276,.606,.385,.055,.122,.087,edge,8)
    block(.276,.626,.372,.066,.053,.049,titanium)
    add(tube([local(s*.43,.73,.779),local(s*.34,.844,.774),local(s*.291,.777,.774)],.022),trim)
  }
  for(let k=0;k<4;k++)add(new T.BoxGeometry(.65*w,.26*h,.091*l).translate(...local(0,.35,1.15+.181*k)),titanium)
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

// A swept-in lip, recessed dark throat, internal baffles and curved fairing.
// These are decorative shells in local model coordinates.
export function inlet(id:Airframe,side:number,b:Builder){
  const {add,surface,edge,black,coal,titanium,silver,lower,paint}=b
  const [x,z,w,h]={
    falcon:[1.735,-3.953,.673,.502],wisp:[1.432,-3.04,.522,.406],volt:[1.581,-4.505,.61,.506],
    orca:[2.059,-3.811,.721,.598],raven:[1.718,-3.799,.664,.493]
  }[id]
  const at=(u:number,v:number,d:number):Pt=>[side*(x+u*w+.06*d),-.224+h*v,z+u*.22-v*.197+d]
  const corners=id==='volt'?[[-.93,1],[1.08,1],[.83,-.85],[-.65,-.94]]:[[-.94,.99],[.97,.99],[.924,-.6],[.51,-.992],[-.659,-.966],[-.96,-.62]]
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
  function band(a:Pt[],c:Pt[],m:T.Material){
    const g=new T.BufferGeometry(),f:number[]=[]
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      f.push(i,j,a.length+i,j,a.length+j,a.length+i)
    }
    g.setAttribute('position',new T.Float32BufferAttribute([...a,...c].flat(),3))
    g.setIndex(f);g.computeVertexNormals();add(g,m)
  }
  const layers=[rim(1.034,.056),rim(1,-.017),rim(.951,-.038),rim(.915,-.012),rim(.847,.121),rim(.735,.35)]
  for(let i=1;i<layers.length;i++)band(layers[i-1],layers[i],[paint,silver,edge,titanium,black][i-1])
  surface(layers.at(-1)!,coal)
  for(const u of [-.37,.34])surface([at(u,.698,.266),at(u,-.65,.253),at(u+.033,-.655,.33),at(u+.022,.698,.33)],black)
  const shoulder=rim(1.108,.61,.036),back=rim(1.208,1.62,.17)
  band(layers[0],shoulder,lower);band(shoulder,back,paint)
  // The aft edge must tuck completely inside the adjacent hull. Without this
  // return the dark throat is also visible from above and behind the canard.
  const center=id==='wisp'?.79:id==='falcon'?1.35:id==='orca'?1.48:1.27
  const root=loop.map(([u,v]):Pt=>[side*(center+u*.458),-.083+v*.451,z+2.94+u*.13])
  band(back,root,paint)
  surface([at(-.97,.844,-.086),at(-.97,-.681,-.09),at(-1.12,-.796,.75),at(-1.22,1.03,1.08)],edge)
  add(tube([at(.78,1.007,.017),at(.87,1.034,.28),at(.95,1.09,.72),at(1.025,1.24,1.27)],.018),titanium)
}

// Wrap squadron stencils around the actual front hull rings, keeping them
// separate from the plan-view pigment so they remain legible in profile.
export function placards(id:Airframe,team:number,rows:number[][]){
  const group=new T.Group(),c=document.createElement('canvas')
  c.width=512;c.height=128
  const g=c.getContext('2d')!
  g.font='bold 74px Arial';g.fillStyle=id==='volt'?'#ced6cf':'#263139'
  g.fillText((team?'82':'51')+['wisp','orca','volt','falcon','raven'].indexOf(id),14,92)
  g.fillRect(15,104,130,3)
  g.strokeStyle='#a34222';g.lineWidth=6;g.beginPath()
  g.moveTo(304,32);g.lineTo(386,32);g.lineTo(345,99);g.closePath();g.stroke()
  g.fillStyle='#2e3033';g.fillRect(416,28,80,46)
  g.fillStyle='#d4b374';g.fillRect(424,35,39,8);g.fillRect(424,50,62,3);g.fillRect(424,59,45,3)
  const tex=new T.CanvasTexture(c);tex.anisotropy=4;tex.colorSpace=T.SRGBColorSpace
  const ink=new T.MeshStandardMaterial({map:tex,side:T.DoubleSide,roughness:.66,transparent:true,opacity:.86,depthWrite:false})
  const list=rows.filter(r=>r[0]-rows[0][0]<2.5)
  for(const side of [-1,1]){
    const p:number[]=[],uv:number[]=[],indices:number[]=[]
    for(const [i,[z,w,h,y]] of list.entries()){
      for(let j=0;j<=6;j++){
        const t=(j-3)*.123
        p.push(side*(w+.013)*Math.cos(t),y+h*Math.sin(t),z)
        uv.push(side<0?i/(list.length-1):1-i/(list.length-1),j/6)
        const k=i*7+j
        if(i*j)indices.push(k-8,k-1,k-7,k-7,k-1,k)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals()
    group.add(new T.Mesh(geo,ink))
  }
  return group
}
