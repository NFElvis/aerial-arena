import * as T from 'three'

// Keep the original poses on the CPU. Only the visible cells occupy the
// start of the two GPU buffers. Leaving the selection unchanged costs no
// buffer upload, and dozens of groups can still be drawn in one call.
export function scatter(mesh:T.InstancedMesh,cellSize=180,pad=22){
  const count=mesh.count,mat=mesh.instanceMatrix,col=mesh.instanceColor
  const poses=mat.array.slice(0,count*16),tints=col?.array.slice(0,count*3)
  const cells=new Map<number,{ids:number[],bounds:T.Box3,active:boolean}>()
  const p=new T.Vector3()
  for(let j=0;j<count;j++){
    p.fromArray(poses,j*16+12)
    const key=Math.floor(p.x/cellSize)*65536+Math.floor(p.z/cellSize)
    let cell=cells.get(key)
    if(!cell)cells.set(key,cell={ids:[],bounds:new T.Box3(),active:false})
    cell.ids.push(j);cell.bounds.expandByPoint(p)
  }
  const groups=Array.from(cells.values())
  for(const g of groups)g.bounds.expandByScalar(pad)
  mat.setUsage(T.DynamicDrawUsage);col?.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.count=0
  return (eye:T.Vector3,frustum:T.Frustum,reach:number)=>{
    let dirty=false
    for(const g of groups){
      const active=g.bounds.distanceToPoint(eye)<reach&&frustum.intersectsBox(g.bounds)
      if(active!==g.active){dirty=true;g.active=active}
    }
    if(!dirty)return
    let n=0
    for(const g of groups)if(g.active){
      for(const i of g.ids){
        for(let k=0;k<16;k++)mat.array[n*16+k]=poses[i*16+k]
        if(col&&tints)for(let k=0;k<3;k++)col.array[n*3+k]=tints[i*3+k]
        n++
      }
    }
    mesh.count=n
    if(!n)return
    mat.clearUpdateRanges();mat.addUpdateRange(0,n*16);mat.needsUpdate=true
    if(col){col.clearUpdateRanges();col.addUpdateRange(0,n*3);col.needsUpdate=true}
  }
}
