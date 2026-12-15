import {readFile} from 'node:fs/promises'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {ConvexHull} from 'three/addons/math/ConvexHull.js'
import {displayModel} from '../src/parking.ts'
import {jetIds} from '../src/fleet.ts'
import {haloMap} from '../src/jet.ts'
import {Radiance} from '../src/radiance.ts'

// A perspective projection of a convex set in front of the camera is convex.
// The support points of the 3D hull therefore frame the full aircraft from
// any angle. Bake them once so neither rotating nor swapping needs to scan
// the mesh. Paint operations do not influence the vertices.
function geometryCanvas(){
  const canvas={},noop=()=>{},gradient=()=>({addColorStop:noop})
  const ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(obj,key)=>obj[key]??noop})
  canvas.getContext=()=>ctx
  return canvas
}

export function outline(root){
  const points=[]
  root.updateMatrixWorld(true)
  root.traverseVisible(m=>{
    if(!m.isMesh||m.isInstancedMesh)return
    const p=m.geometry.attributes.position
    for(let i=0;i<p.count;i++)points.push(new Vector3().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld))
  })
  const hull=new ConvexHull().setFromPoints(points)
  const vertices=new Set()
  for(const {edge} of hull.faces){
    vertices.add(edge.tail().point)
    vertices.add(edge.head().point)
    vertices.add(edge.next.head().point)
  }
  // Millimetre precision after the common root transform.
  return [...vertices].flatMap(v=>v.toArray().map(n=>Math.round(n*1000)))
}

export async function hangarGeometry(){
  const bytes=await readFile(new URL('../assets/dusk-gear.glb',import.meta.url))
  const gear=(await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')).scene
  const prior={document:globalThis.document,Path2D:globalThis.Path2D}
  try{
    globalThis.document={createElement:geometryCanvas}
    globalThis.Path2D=class{moveTo(){} lineTo(){}}
    const halo=haloMap(),light=new Radiance()
    const outlines={}
    for(const jet of jetIds){
      const plane=displayModel(jet,gear,halo,light)
      plane.update({jet,gun:'classic',missile:'standard'})
      outlines[jet]=outline(plane.root)
      plane.release()
    }
    return outlines
  }finally{
    for(const [key,value] of Object.entries(prior)){
      if(value===undefined)delete globalThis[key]
      else globalThis[key]=value
    }
  }
}
