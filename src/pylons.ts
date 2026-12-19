import * as T from 'three'
import type {Airframe} from './fleet.ts'
import type {Builder,Pt} from './sculpt.ts'
import {sectionAt} from './planform.ts'
import {anchors} from './stage.ts'

// The fairing meets the fixed part of each wing. Even on the forward-swept
// tips the wide end stays clear of the moving trailing edge. The narrow foot
// and the rail keep the exact store station used by the flight recording.
export function pylons(id:Airframe,b:Builder){
  function loft(rows:Pt[][],m:T.Material){
    const g=new T.BufferGeometry(),tri:number[]=[],n=rows[0].length
    g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3))
    for(let i=1;i<rows.length;i++)for(let j=0;j<n;j++){
      const a=(i-1)*n+j,c=(i-1)*n+(j+1)%n
      tri.push(a,c,a+n,c,c+n,a+n)
    }
    for(let k=1,t=(rows.length-1)*n;k<n-1;k++)tri.push(0,k+1,k,t,t+k,t+k+1)
    g.setIndex(tri)
    b.add(g,m)
  }
  const light=new T.MeshStandardMaterial({color:0x919ba3,metalness:.3,roughness:.61})
  const dark=new T.MeshStandardMaterial({color:0x636e7b,metalness:.4,roughness:.52})
  for(const {x,y,z,row} of anchors(id)){
    const [,front,rear,level]=sectionAt(id,Math.abs(x))
    const chord=rear-front,top=level-y
    const a=Math.max(-.98,front+chord*.105-z),d=Math.min(.79,front+chord*.67-z)
    const blade=(h:number,l:number,r:number,w:number):Pt[]=>{
      const outline=[[0,0],[-.75,.063],[-1,.19],[-.94,.73],[0,1],[.94,.73],[1,.19],[.75,.063]]
      return outline.map(([u,v])=>[x+w*u,y+h,z+l+(r-l)*v])
    }
    loft([blade(.237,-.394,.537,.059),blade(top*.61+.09,a+.13,d-.025,.078),
      blade(top,a,d,.104)],light)
    const nose=row===3?-.928:-1.042
    const rail=(side:number):Pt[]=>[
      [nose,.166,.51],[nose+.04,.216,.82],[nose+.172,.265,1],[.708,.265,1],
      [.784,.23,.82],[.784,.157,.83],[.74,.114,1],[nose+.068,.114,.83]
    ].map(([q,h,w])=>[x+side*w*.078,y+h,z+q])
    loft([rail(-1),rail(1)],dark)
    const base=(side:number,q:number):Pt=>[x+.06*side,y+.1135,z+q]
    b.surface([base(-1,nose+.09),base(1,nose+.09),base(1,.721),base(-1,.721)],b.coal)
    if(!b.display)continue
    // Narrow rounds reach the rail through the same two mounting shoes.
    for(const q of [-.285,.318])b.add(new T.BoxGeometry(.069,.042,.117).translate(x,y+.123,z+q),b.edge)
    // Gussets and fasteners can be seen in the hangar. They use the
    // existing hardware batch and never allocate a draw per station.
    b.add(new T.BoxGeometry(.161,.027,.965).translate(x,y+.266,z+.087),b.titanium)
    for(const s of [-1,1]){
      const panel=(q:number,h:number):Pt=>[x+s*.079,y+h,z+q]
      const line=(l:number,r:number,h:number,v:number,m:T.Material)=>
        b.surface([panel(l,h),panel(r,h),panel(r,v),panel(l,v)],m)
      line(nose+.15,.702,.153,.168,b.black)
      line(nose+.21,nose+.297,.178,.208,b.trim)
      line(.457,.558,.207,.224,b.black)
      for(const p of [nose+.133,-.36,-.166,.184,.606])
        b.add(new T.CircleGeometry(.009,6).rotateY(s*Math.PI/2).translate(x+s*.08,y+.21,z+p),b.coal)
    }
  }
}
