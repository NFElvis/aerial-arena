import * as T from 'three'
import type {Airframe} from './fleet.ts'
import {canopy,inlet,loft,wingSkin,placards,type Builder,type Pt} from './sculpt.ts'
import {fuselage,panels,ridge,shoulders} from './hulls.ts'

function fillet(id:Airframe,side:number,b:Builder,top:(x:number,z:number)=>number){
  const vertices:number[]=[],faces:number[]=[]
  const profile=[-1,-.86,-.48,0,.57,.905,1]
  const rise=id==='volt'||id==='raven'?[0,.21,.81,1,.483,.12,0]:[0,.13,.742,1,.678,.091,0]
  for(const [i,[z,c,w,h]] of loft(shoulders[id]).entries()){
    for(const [j,f] of profile.entries()){
      const x=c+f*w,n=profile.length,k=i*n+j
      vertices.push(side*x,top(x,z)+rise[j]*h-.019,z)
      if(!i||!j)continue
      if(side===1)faces.push(k-n-1,k-1,k-n,k-n,k-1,k)
      else faces.push(k-n-1,k-n,k-1,k-n,k,k-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(faces);g.computeVertexNormals();b.add(g,b.paint)
}

// Exterior only. All five models share the original wing cut-outs, movable
// surfaces, pivot axes, lights and plume origins used by the flight renderer.
export function makeVariant(id:Airframe,team:number,b:Builder){
  const body=fuselage(id,b)
  canopy(id,b,body.top)
  const {paint,edge,black,titanium,shell,nozzle}=b
  const single=id==='wisp'
  if(single)nozzle(0,.005,6.38,1.16)
  for(const side of [-1,1]){
    wingSkin(id,side,b)
    inlet(id,side,b)
    fillet(id,side,b,body.top)
    if(id==='orca'){
      // Outboard fins continue aft of the main shell on individual booms.
      shell([[-2.455,.018,.026,.26],[-2.193,.249,.184,.3],[-1.443,.437,.382,.35],
        [.461,.605,.591,.359],[2.079,.588,.61,.351],[3.582,.514,.541,.354],[5.107,.454,.464,.372],
        [6.547,.372,.404,.332],[7.454,.293,.292,.268],[7.909,.141,.189,.247],[8.12,.008,.015,.215]],
        paint,side*2.91,20)
      // A pair of coloured end collars makes the two long booms legible
      // from behind. Their silhouette is still defined by the original loft.
      shell([[7.208,.335,.339,.287],[7.296,.323,.329,.28]],edge,side*2.91,20)
      shell([[7.309,.321,.327,.279],[7.398,.307,.314,.274]],b.accent,side*2.91,20)
    }
    if(id==='falcon')nozzle(side*1.35,.04,7.27,1)
    // Preserve the authored offsets, including the original addition order.
    if(id==='volt')nozzle(side*1.22,.02,7.14+1.17,1.06)
    if(id==='orca')nozzle(side*1.21,.02,6.21+1.17,1.1)
    if(id==='raven')nozzle(side*1.31,.02,5.84+1.17,1.02)

    // A shallow louvred panel on each back. Sample the skin instead of
    // adding a floating rectangular box over a sloping surface.
    const [x,z,w,count,angle]=panels[id].vent
    const at=(u:number,dz:number,h:number):Pt=>{
      const q=z+dz+u*angle
      return [side*(x+u),body.top(x+u,q)+h,q]
    }
    for(let j=0;j<count;j++){
      const f=j*.115
      for(const u of [-w,0]){
        const lip=(dx:number)=>at(u+dx,f,.018),back=(dx:number)=>at(u+dx,f+.062,.014)
        b.surface([lip(0),lip(w),back(w),back(0)],black)
        b.surface([back(0),back(w),at(u+w,f+.082,.026),at(u,f+.082,.026)],titanium)
      }
    }
  }
  // The ridge is surface-fitted rather than another tube intersecting
  // the fuselage. A low chamfer catches the sun in the chase camera.
  const ribs=ridge(id),across=[-1,-.936,-.79,-.46,0,.46,.79,.936,1]
  const height=[-.006,.075,.56,.917,1,.917,.56,.075,-.006]
  const p:number[]=[],index:number[]=[]
  for(const [i,[z,w,h]] of ribs.entries())for(const [j,f] of across.entries()){
    p.push(f*w,body.top(f*w,z)+height[j]*h,z)
    const n=across.length,k=i*n+j
    if(i*j)index.push(k-n-1,k-1,k-n,k-n,k-1,k)
  }
  const deck=new T.BufferGeometry()
  deck.setAttribute('position',new T.Float32BufferAttribute(p,3));deck.setIndex(index)
  deck.computeVertexNormals();b.add(deck,paint)
  const floor=body.top(0,.23)+panels[id].spine[3]

  // Swept dorsal blade, with an elliptical gasket seated on this model's
  // crown. Keeping the base flush matters at the low, rear chase angle.
  const foot=new T.SphereGeometry(1,12,7).scale(.093,.058,.278).translate(0,floor-.02,.23)
  b.add(foot,edge)
  const blade=(x:number):Pt[]=>[
    [x,floor+.006,.047],[x*.6,floor+.283,.286],[x*.6,floor+.283,.377],[x,floor+.006,.42]]
  const a=blade(-.018),c=blade(.018)
  b.surface(a,edge);b.surface(c,edge)
  for(let i=0;i<3;i++)b.surface([a[i],a[i+1],c[i+1],c[i]],titanium)
  return placards(id,team,body.cheek)
}
