import * as T from 'three'
declare const SKY_SOURCE:string

// Share the embedded panorama across the two renderers without inlining
// the encoded image twice into the offline build.
export function skyTexture(ready?:()=>void,settled?:(ok:boolean)=>void){
  const env=new T.TextureLoader().load(SKY_SOURCE,()=>{
    settled?.(true)
    ready?.()
  },undefined,()=>settled?.(false))
  env.colorSpace=T.SRGBColorSpace
  env.mapping=T.EquirectangularReflectionMapping
  env.wrapS=T.RepeatWrapping
  return env
}
