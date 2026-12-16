import * as T from 'three'
import type {Airframe} from './fleet.ts'
import type {Surface} from './surfaces.ts'
import type {enamel} from './finish.ts'

// Geometry and the two high resolution atlases travel once, by ownership
// transfer. The main thread keeps all Three materials and WebGL state.
export type Slot='paint'|'lower'|'glass'|'fittings'|'core'|'ring'
type Skin=T.Texture
export type ParkedParts={
  atlas:Omit<ReturnType<typeof enamel>,'map'|'surface'>&{map:Skin,surface:Skin}
  panels:[Slot,T.BufferGeometry][]
  decals:T.BufferGeometry
  flaps:Surface[]
}
type Packed=ReturnType<typeof pack>
type Buffer=T.TypedArray
type Pixels={width:number,height:number,bytes:Uint8Array<ArrayBuffer>}
function pack(g:T.BufferGeometry,buffers:Set<Transferable>){
  const add=(array:Buffer)=>{
    buffers.add(array.buffer as ArrayBuffer)
    return array
  }
  const attrs=Object.entries(g.attributes).map(([key,v])=>({key,n:v.itemSize,array:add(v.array),normalized:v.normalized}))
  return {attrs,index:g.index?add(g.index.array):null}
}
function unpack(g:Packed){
  const geometry=new T.BufferGeometry()
  for(const a of g.attrs)geometry.setAttribute(a.key,new T.BufferAttribute(a.array,a.n,a.normalized))
  if(g.index)geometry.setIndex(new T.BufferAttribute(g.index,1))
  return geometry
}
export function transferParts(jet:Airframe,parts:ParkedParts){
  const buffers=new Set<Transferable>()
  const {map,surface,...bounds}=parts.atlas
  const bitmap=(tex:Skin):Pixels=>{
    // Do the readback and row reversal here. Uploading an ImageBitmap on
    // the UI thread can require a synchronous format conversion in WebGL.
    const canvas=tex.image as OffscreenCanvas
    const {width,height}=canvas
    const pixels=canvas.getContext('2d')!.getImageData(0,0,width,height)
    const bytes=new Uint8Array(pixels.data.buffer),stride=width*4
    const row=new Uint8Array(stride)
    for(let a=0,b=(height-1)*stride;a<b;a+=stride,b-=stride){
      row.set(bytes.subarray(a,a+stride))
      bytes.copyWithin(a,b,b+stride)
      bytes.set(row,b)
    }
    buffers.add(bytes.buffer)
    return {width,height,bytes}
  }
  const images={map:bitmap(map),surface:bitmap(surface)}
  const data={
    jet,images,bounds,
    panels:parts.panels.map(([key,g])=>({key,geometry:pack(g,buffers)})),
    decals:pack(parts.decals,buffers),
    flaps:parts.flaps.map(({geometry,pivot,axis,kind,side})=>({
      geometry:pack(geometry,buffers),pivot:pivot.toArray(),axis:axis.toArray(),kind,side
    }))
  }
  return {data,transfer:[...buffers]}
}
export type Bundle=ReturnType<typeof transferParts>['data']
export function receiveParts(data:Bundle):ParkedParts{
  const texture=({width,height,bytes}:Pixels)=>{
    const tex=new T.DataTexture(bytes,width,height)
    tex.anisotropy=8
    tex.magFilter=T.LinearFilter
    tex.minFilter=T.LinearMipmapLinearFilter
    tex.generateMipmaps=true
    tex.needsUpdate=true
    return tex
  }
  const map=texture(data.images.map)
  map.colorSpace=T.SRGBColorSpace
  return {
    atlas:{...data.bounds,map,surface:texture(data.images.surface)},
    panels:data.panels.map(({key,geometry})=>[key,unpack(geometry)]),
    decals:unpack(data.decals),
    flaps:data.flaps.map(({geometry,pivot,axis,kind,side})=>({
      geometry:unpack(geometry),pivot:new T.Vector3().fromArray(pivot),axis:new T.Vector3().fromArray(axis),kind,side
    }))
  }
}
