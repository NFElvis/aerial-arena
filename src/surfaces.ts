import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {angle,clamp,type Plane} from './core.ts'
import type {Airframe} from './fleet.ts'
import type {Builder,Pt} from './sculpt.ts'
import {leadingSetback,skinRows} from './outerShape.ts'
import {sectionAt,tails,ravenForeplane,fins} from './planform.ts'
import {hingeDrive} from './servicePanels.ts'

type Kind='inner'|'aileron'|'stabilator'|'canard'|'rudder'
type Point=(span:number,chord:number,face:number)=>Pt
export type Surface={kind:Kind,side:number,pivot:T.Vector3,axis:T.Vector3,geometry:T.BufferGeometry}
export type Deflection=Pick<Plane,'lift'|'turn'>&Partial<Pick<Plane,'load'|'rollInput'|'bank'|'manual'|'rudder'|'rollDir'|'rollTimer'|'spin'|'bodyTicks'|'rollHold'|'realistic'|'surfaceRoll'|'surfacePitch'|'surfaceYaw'|'flapPosition'>>
const lerp=T.MathUtils.lerp
const horizontalCuts=[0,.012,.059,.142,.29,.435,.58,.73,.91,.982,1]
const vector=(a:Pt)=>new T.Vector3(...a)
const profile=(u:number)=>.054+2.52*Math.sqrt(u)*(1-u)*(1-.48*u)

// Keep curved panels smooth across span stations, but split the normals at
// the cut faces. Row and column samples are in the original wing's coordinates.
function sheet(xs:number[],us:number[],at:(x:number,u:number)=>Pt,flip=false,
  omit?:(x:number,u:number)=>boolean){
  const v:number[]=[],indices:number[]=[],n=us.length
  for(let i=0;i<xs.length;i++)for(let j=0;j<n;j++){
    v.push(...at(xs[i],us[j]))
    if(!i||!j||omit?.(xs[i],us[j]))continue
    const k=i*n+j
    if(flip)indices.push(k-n-1,k-1,k-n,k-1,k,k-n)
    else indices.push(k-n-1,k-n,k-1,k-1,k-n,k)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// A separate closed shell per moving section. Its local hinge can sweep
// forward, back, or lean outwards with a fin. Never rotate around world axes.
function moving(b:Builder,kind:Kind,side:number,at:Point,xs:number[],us:number[],pin:number){
  const x0=xs[0],x1=xs.at(-1)!,u0=us[0],u1=us.at(-1)!
  const pivot=vector(at(x0,pin,0)),axis=vector(at(x1,pin,0)).sub(pivot).normalize()
  const vertical=kind==='rudder'
  if(!vertical)axis.multiplyScalar(side)
  const parts:T.BufferGeometry[]=[]
  function part(g:T.BufferGeometry,tone:number,cool=0){
    const rgb:number[]=[]
    for(let i=0;i<g.attributes.position.count;i++)rgb.push(tone-cool,tone,tone+cool*.65)
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    if(vertical){
      const uv=parts.length<2?xs.flatMap(x=>us.flatMap(u=>finUV(x,u))):
        Array.from({length:rgb.length/3},()=>finUV(.15,.73)).flat()
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    }
    parts.push(g)
  }
  for(const face of [1,-1]){
    part(sheet(xs,us,(x,u)=>at(x,u,face),vertical?face>0:side*face<0),
      vertical?.86:face>0?.96:.66,.024)
  }
  for(const x of [x0,x1])part(sheet(us,[-1,1],(u,f)=>at(x,u,f)),.34)
  for(const u of [u0,u1])part(sheet(xs,[-1,1],(x,f)=>at(x,u,f)),u===u0?.32:.47)
  b.flap({kind,side,pivot,axis,geometry:mergeGeometries(parts)})
}

export const boundaries:Record<Airframe,[number,number,number]>={
  falcon:[2.87,4.62,6.39],wisp:[1.94,3.86,5.63],volt:[2.76,5.73,6.73],
  orca:[3.65,5.24,8.28],raven:[2.9,4.97,6.88]
}
// The top-left corner of the skin sheet is outside every aircraft's plan
// view. Map upright surfaces there to keep the panel sizes right edge-on.
export const finPatch={left:16,top:16,width:224,height:222}
const finUV=(h:number,u:number):[number,number]=>[
  (finPatch.left+u*finPatch.width)/1024,1-(finPatch.top+(1-h)*finPatch.height)/1280]
// Optional X-09 print layout. Only the fixed panels need handed artwork.
// The rudders still move on the standard upper-left chart.
export function ravenFinUV(face:number,h:number,u:number):[number,number]{
  return [((face<0?260:594)+170*u/.74)/1024,1-(finPatch.top+(1-h)*finPatch.height)/1280]
}
export const hinge=.742
export function wingSkin(id:Airframe,side:number,b:Builder){
  const stations=skinRows[id],root=stations[0][0],tip=stations.at(-1)![0]
  const [start,split,end]=boundaries[id]
  const foil:Point=(x,u,face)=>{
    const [,l,r,h]=sectionAt(id,x)
    const thick=(1-.804*(x-root)/(tip-root))*(id==='orca'?.356:id==='falcon'?.338:.292)
    // The Falcon's chine sits below the old inboard leading edge. Bury the
    // end cap in the shoulder and roll both skins into the intake shelf.
    // The hinge, pylons and shared flight planform stay in place.
    const join=id==='falcon'?(1-T.MathUtils.smoothstep(x,2.08,2.85))*(1-T.MathUtils.smoothstep(u,0,.3)):0
    const arc=profile(u)*(1-.32*join)
    const inset=join*.41*(1-T.MathUtils.smoothstep(x,root,2.20))
    return [side*x,lerp(h,.151,join)+thick*(.089+.911*face)*arc,lerp(l,r,u)+leadingSetback(id,x,u)+inset]
  }
  const blend=id==='falcon'?[1.61,1.83,2.26,2.43,2.62]:[]
  const xs=[...new Set([...stations.map(v=>v[0]),...blend,root+(start-root)*.5,start,(start+split)/2,
    split,(split+end)/2,end,tip*.958,tip*.976,tip*.993])].sort((x,y)=>x-y)
  const cuts=[0,.006,.02,.061,.128,.214,.33,.47,.61,.705,hinge,.824,.92,.985,1]
  const cut=(x:number,u:number)=>x>start&&x<=end&&u>hinge
  for(const face of [1,-1])
    b.add(sheet(xs,cuts,(x,u)=>foil(x,u,face),side*face<0,cut),face>0?b.paint:b.lower)
  for(const x of [root,start,end,tip]){
    const range=x===root||x===tip?cuts:cuts.filter(u=>u>=hinge)
    b.add(sheet(range,[-1,1],(u,f)=>foil(x,u,f)),b.edge)
  }
  for(let i=1;i<xs.length;i++){
    const x=xs[i-1],y=xs[i]
    for(const u of [0,cut(y,1)?hinge:1])
      b.surface([foil(x,u,1),foil(x,u,-1),foil(y,u,-1),foil(y,u,1)],u===hinge?b.coal:b.titanium)
    const band=(lo:number,hi:number,m:T.Material)=>{
      const up=(a:number,t:number):Pt=>{
        const v=foil(a,t,1)
        v[1]+=.006;return v
      }
      b.surface([up(x,lo),up(y,lo),up(y,hi),up(x,hi)],m)
    }
    if(id!=='falcon'||x>=2.43)band(.006,.02,b.edge)
    if(x>=start&&y<=end){
      band(.116,.128,b.edge)
      band(.128,.135,b.trim)
    }
    if(cut(y,1))band(hinge-.008,hinge,b.black)
    if(x>=tip*.958)for(let j=2;j<cuts.length;j++)
      band(cuts[j-1],cuts[j],x<tip*.976?b.trim:x<tip*.993?b.accent:b.edge)
  }
  for(const outer of [false,true]){
    const a=outer?split:start,c=outer?end:split
    for(const k of [.2,.79])hingeDrive(b,foil,lerp(a,c,k),hinge)
    const pin=(x:number)=>foil(x,hinge,0)
    // The thin dark knuckle fills the reveal, even at full deflection.
    const p=vector(pin(a)),q=vector(pin(c)),d=q.clone().sub(p)
    const barrel=new T.CylinderGeometry(.032,.032,d.length(),7,1,true)
    barrel.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()))
    barrel.translate(...p.lerp(q,.5).toArray());b.add(barrel,b.black)
    moving(b,outer?'aileron':'inner',side,foil,[a+.017,(a+c)/2,c-.017],
      [hinge+.009,.78,.85,.921,.985,1],hinge)
    for(const x of [a+.13,c-.13]){
      const [u,v,z]=foil(x,hinge,-1)
      b.add(new T.SphereGeometry(1,8,5).scale(.053,.059,.193).translate(u,v-.006,z-.107),b.titanium)
    }
  }
}

export function empennage(id:Airframe,side:number,b:Builder,printedFins=false){
  function horizontal(points:number[][],fore:boolean){
    const [a,c,d,e]=points
    const foil:Point=(s,u,f)=>{
      const x=lerp(lerp(a[0],e[0],u),lerp(c[0],d[0],u),s)
      const z=lerp(lerp(a[1],e[1],u),lerp(c[1],d[1],u),s)
      const y=fore?.26+x*.044:id==='falcon'?-.036-.106*s:.12+.023*x
      return [side*x,y+f*(fore?.109:.142)*(1-.68*s)*profile(u),z]
    }
    moving(b,fore?'canard':'stabilator',side,foil,[0,.38,.77,1],
      horizontalCuts,fore?.4:.414)
  }
  if(id==='raven'||id==='wisp')horizontal(id==='raven'?ravenForeplane:tails.wisp,true)
  // Keep the visual root on the outside of the nozzle fairing. The shared
  // plan view silhouettes remain untouched for recorded matches.
  if(id==='falcon')horizontal([[2.11,3.69],tails[id][1],tails[id][2],[2.045,7.14]],false)
  else if(id!=='wisp'&&id!=='volt')horizontal(tails[id],false)
  if(id==='wisp'&&side<0)return
  const [a,c,d,e]=fins[id]
  const fin:Point=(h,u,f)=>{
    const p=(k:number)=>lerp(lerp(a[k],e[k],u),lerp(c[k],d[k],u),h)
    // Centre the single fin, taper the metal cap at either edge.
    const radius=(.107-h*.051)*Math.min(1,.19+u*11,.18+(1-u)*3.66)
    return [side*(p(0)-.048)+radius*f,p(1),p(2)]
  }
  const us=[0,.017,.081,.34,.62,.734,.74,.836,.968,1],levels=[0,.097,.32,.67,.876,.902,.967,1]
  for(let i=1;i<levels.length;i++){
    const l=levels[i-1],h=levels[i],open=h<=.876&&l>=.097
    const coat=h===1?b.black:l>=.902?b.accent:l>=.876?b.trim:l===0?b.edge:b.paint
    for(const f of [-1,1]){
      const panel=printedFins&&id==='raven'?(t:number,u:number)=>ravenFinUV(f,t,u):finUV
      for(let j=1;j<us.length;j++){
        const u=us[j-1],v=us[j]
        if(open&&v>.74)break
        const m=j===1?b.titanium:open&&v===.74?b.black:coat
        const uv=v<=.74?panel:finUV
        b.surface([fin(l,u,f),fin(h,u,f),fin(h,v,f),fin(l,v,f)],m,
          [uv(l,u),uv(h,u),uv(h,v),uv(l,v)])
      }
    }
    for(const u of [0,open?.74:1])
      b.surface([fin(l,u,-1),fin(h,u,-1),fin(h,u,1),fin(l,u,1)],u===.74?b.black:b.titanium)
  }
  for(const h of [0,.097,.876,1]){
    const range=h===0||h===1?us:us.filter(u=>u>=.74)
    b.add(sheet(range,[-1,1],(u,f)=>fin(h,u,f)),b.edge)
  }
  for(const h of [.158,.43,.785]){
    for(const f of [-1,1]){
      const cap=(height:number,u:number)=>fin(height,u,f*1.04)
      b.surface([cap(h,.697),cap(h+.031,.697),cap(h+.031,.741),cap(h,.741)],b.titanium)
      b.surface([cap(h+.004,.701),cap(h+.021,.701),cap(h+.021,.718),cap(h+.004,.718)],b.edge)
    }
  }
  moving(b,'rudder',side,fin,[.103,.43,.69,.87],[.746,.815,.938,.987,1],.742)
}

export function rollDemand(a:Deflection){
  if(a.realistic)return a.surfaceRoll??a.rollInput??0
  if(a.manual)return a.turn
  if(a.bodyTicks||a.rollHold)return a.rollInput??0
  if(a.rollTimer)return (a.rollDir??0)*Math.sin((a.spin??0)*.5)**2
  return clamp(angle((a.bank??0)+1.31*a.turn)*1.65)
}

// One vertex upload and one draw for all hinged parts. Rigid transforms always
// start from the neutral mesh so pausing or seeking a replay never accumulates error.
export class ControlRig extends T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>{
  private rest:Float32Array
  private normals:Float32Array
  readonly joints:{kind:Kind,axis:T.Vector3,pivot:T.Vector3,side:number,first:number,end:number,angle:number}[]=[]
  private q=new T.Quaternion()
  private vec=new T.Vector3()
  private delta=new T.Vector3()
  private model:Airframe
  constructor(id:Airframe,parts:Surface[],paint:T.MeshStandardMaterial){
    const coat=paint.clone()
    coat.vertexColors=true;coat.onBeforeCompile=paint.onBeforeCompile
    coat.defines={...coat.defines,CONTROL_SKIN:1}
    coat.customProgramCacheKey=()=>paint.customProgramCacheKey()+':controls'
    super(mergeGeometries(parts.map(p=>p.geometry)),coat)
    this.model=id
    this.castShadow=this.receiveShadow=true
    let first=0
    for(const {kind,side,pivot,axis,geometry} of parts){
      const end=first+geometry.attributes.position.count
      this.joints.push({kind,axis,pivot,side,first,end,angle:0})
      first=end
    }
    const p=this.geometry.getAttribute('position') as T.BufferAttribute
    const n=this.geometry.getAttribute('normal') as T.BufferAttribute
    p.setUsage(T.DynamicDrawUsage);n.setUsage(T.DynamicDrawUsage)
    this.rest=new Float32Array(p.array);this.normals=new Float32Array(n.array)
    // Reuse the undeformed geometry. A stain must travel with the hinge.
    this.geometry.setAttribute('restPoint',new T.BufferAttribute(this.rest,3))
    this.geometry.computeBoundingSphere();this.geometry.boundingSphere!.radius+=1.6
  }
  pose(a:Deflection,speed:number,wear:T.Vector4,t:number){
    // Actual surface demands reverse to brake a turn before the bank has
    // settled. The classic and static hangar poses only carry stick input.
    const roll=rollDemand(a),pitch=a.realistic?a.surfacePitch??a.lift:a.lift
    const yaw=a.realistic?a.surfaceYaw??a.rudder??0:clamp((a.rudder??0)+(a.manual||a.bodyTicks?0:.14*a.turn))
    const gain=a.realistic?1:clamp(1.16-speed*.00067,.83,1.07)
    const {position,normal}=this.geometry.attributes
    let dirty=false
    const delta=this.delta,q=this.q,v=this.vec
    for(const j of this.joints){
      const side=j.side,wing=side<0?wear.x:wear.y
      let r=0,damage=wear.w
      switch(j.kind){
        case 'aileron':
          r=-.394*side*roll-(this.model==='volt'?.328:this.model==='wisp'?.21:.06)*pitch
          damage=wing;break
        case 'inner':
          r=this.model==='volt'?-.436*pitch-.122*side*roll:this.model==='wisp'?-.31*pitch:.156*pitch-.067*side*roll
            if(a.realistic)r+=.32*(a.flapPosition??0)
          damage=wing;break
        case 'stabilator':r=-.352*pitch-.097*side*roll;break
        case 'canard':r=.322*pitch+.071*side*roll;break
        case 'rudder':r=.442*yaw;break
      }
      const flutter=a.realistic?.012+.07*(a.load??0):.052
      r=clamp(gain*r,-.49,.49)*(1-.53*damage)+damage*(.24+flutter*Math.sin(t*32+side))
      if(a.realistic&&damage>=1&&(j.kind==='aileron'||j.kind==='inner'))r=.24
      if(r===j.angle)continue
      dirty=true;j.angle=r
      q.setFromAxisAngle(j.axis,r)
      delta.copy(j.pivot).applyQuaternion(q).negate().add(j.pivot)
      for(let i=j.first*3;i<j.end*3;i+=3){
        v.fromArray(this.rest,i).applyQuaternion(q).add(delta).toArray(position.array,i)
        v.fromArray(this.normals,i).applyQuaternion(q).toArray(normal.array,i)
      }
    }
    if(dirty)position.needsUpdate=normal.needsUpdate=true
    return dirty
  }
}
