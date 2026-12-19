import {installPaint,dropImage,type ImagePaint} from './paint.ts'
import {Jet,haloMap} from './jet.ts'
import {transferParts,type ParkedParts} from './parkedParts.ts'
import type {Airframe} from './fleet.ts'

// The modelling code only needs 2D canvases. Use exactly the same drawing
// routines as the synchronous fallback and offline geometry pass.
const scope=globalThis as unknown as {
  document:{createElement:(tag:string)=>OffscreenCanvas}
  postMessage:(data:unknown,transfer:Transferable[])=>void
  onmessage:(e:MessageEvent<{jet:Airframe,team:number,paint?:ImagePaint}>)=>void
}
scope.document={createElement:()=>new OffscreenCanvas(1,1)}
const halo=haloMap()
scope.onmessage=({data:{jet,team,paint}})=>{
  if(paint)installPaint(paint)
  try{
    let model:ParkedParts|undefined
    new Jet(team,halo,jet,undefined,'parked',undefined,parts=>{model=parts})
    const {data,transfer}=transferParts(jet,model!)
    scope.postMessage({...data,team},transfer)
  }catch{scope.postMessage(null,[])}
  finally{if(paint)dropImage(team)}
}
