import {Vector3 as V,Quaternion,Box3} from 'three'

// The render mesh never enters the simulator. Build one local convex hull per
// section. Surfaces and body contact use the same stations, centres and axes.
type Vec=[number,number,number]
export type Pose={x:number,y:number,z:number,inverse:Quaternion}
type Flat={n:V,limit:number}
type Cell<P extends string>={part:P,points:V[],edges:V[],normals:V[],flats:Flat[],center:V,radius:number}
type Node<P extends string>={min:V,max:V,a?:Node<P>,b?:Node<P>,cells?:Cell<P>[]}
export type Shape<P extends string>={cells:Cell<P>[],root:Node<P>,radius:number}
export function cell<P extends string>(part:P,lower:V[],upper:V[]):Cell<P>{
  const count=lower.length
  if(count<3||upper.length!==count)throw Error('无效截面')
  const points=lower.concat(upper),center=new V()
  for(const p of points)center.add(p)
  center.divideScalar(points.length)
  const radius=Math.max(...points.map(v=>center.distanceTo(v)))
  const edges:V[]=[],normals:V[]=[],flats:Flat[]=[]
  const face=(a:V,b:V,c:V)=>{
    const u=b.clone().sub(a),v=c.clone().sub(a)
    const n=u.clone().cross(v).normalize()
    if(!n.lengthSq())return
    if(n.dot(a)<n.dot(center))n.negate()
    flats.push({n,limit:Math.max(...points.map(p=>n.dot(p)))})
    normals.push(n)
  }
  face(lower[0],lower[1],lower[2]);face(upper[0],upper[1],upper[2])
  for(let i=0;i<count;i++){
    const j=(i+1)%count
    face(lower[i],lower[j],upper[i])
    for(const v of [lower[i].clone().sub(lower[j]),upper[i].clone().sub(upper[j]),upper[i].clone().sub(lower[i])]){
      v.normalize()
      if(v.lengthSq()&&!edges.some(d=>Math.abs(d.dot(v))>.999999))edges.push(v)
    }
  }
  if(!Number.isFinite(radius)||!radius||flats.length<count+2)throw Error('退化截面 '+part)
  return {part,points,edges,normals,flats,center,radius}
}
export function box<P extends string>(id:P,center:Vec,size:Vec,q=new Quaternion()){
  if(!size.every(n=>Number.isFinite(n)&&n>0))throw Error('无效包围盒')
  const c=new V(...center)
  const ring=(z:number)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>
    new V(size[0]*i/2,size[1]*j/2,z*size[2]/2).applyQuaternion(q).add(c))
  return cell(id,ring(-1),ring(1))
}
export function compile<P extends string>(cells:Cell<P>[]):Shape<P>{
  if(!cells.length)throw Error('空碰撞结构')
  function tree(items:Cell<P>[]):Node<P>{
    const bounds=new Box3().setFromPoints(items.flatMap(c=>c.points))
    const {min,max}=bounds
    if(items.length<=3)return {min,max,cells:items}
    const extent=bounds.getSize(new V())
    const axis=extent.x>extent.y&&extent.x>extent.z?'x':extent.y>extent.z?'y':'z'
    items.sort((a,b)=>a.center[axis]-b.center[axis])
    const mid=items.length>>1
    return {min,max,a:tree(items.slice(0,mid)),b:tree(items.slice(mid))}
  }
  return {cells,root:tree(cells.slice()),radius:Math.max(...cells.map(c=>c.center.length()+c.radius))}
}
// Test both endpoints relative to the moving object's poses. A bullet may
// enter and leave a thin rotating part between two simulation ticks.
export function cast<P extends string>(shape:Shape<P>,from:V,to:V,before:Pose,after:Pose,pad=0){
  const local=(v:V,p:Pose)=>new V(v.x-p.x,v.y-p.y,v.z-p.z).applyQuaternion(p.inverse)
  const a=local(from,before),b=local(to,after),delta=b.clone().sub(a)
  let time=Infinity,part:P|undefined
  function visit(n:Node<P>){
    if(Math.min(a.x,b.x)>n.max.x+pad||Math.max(a.x,b.x)<n.min.x-pad||
       Math.min(a.y,b.y)>n.max.y+pad||Math.max(a.y,b.y)<n.min.y-pad||
       Math.min(a.z,b.z)>n.max.z+pad||Math.max(a.z,b.z)<n.min.z-pad)return
    if(n.a&&n.b){visit(n.a);visit(n.b);return}
    outer:for(const c of n.cells!){
      let enter=0,exit=Math.min(1,time)
      for(const f of c.flats){
        const speed=f.n.dot(delta),d=f.limit+pad-f.n.dot(a)
        if(Math.abs(speed)<1e-10){if(d<0)continue outer;continue}
        if(speed<0)enter=Math.max(enter,d/speed)
        else exit=Math.min(exit,d/speed)
        if(enter>exit)continue outer
      }
      if(enter<time){time=enter;part=c.part}
    }
  }
  visit(shape.root)
  return {part,time,point:part===undefined?a:a.addScaledVector(delta,time)}
}
export type ModuleSpec={capacity:number,armor?:number,critical?:boolean}
export type ModuleState={damage:number,disabled:boolean}
export function applyModule(module:ModuleSpec,current:ModuleState,amount:number){
  if(current.disabled||amount<=0)return 0
  const d=Math.max(0,Math.min(module.capacity-current.damage,amount-(module.armor??0)))
  current.damage+=d
  if(current.damage>=module.capacity)current.disabled=true
  return d
}
