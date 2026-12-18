import * as T from 'three'
import {createQuays} from './realismCity.ts'
import {createPackIce} from './realismFjord.ts'

declare const REALISM_MAP_TILES:Record<string,string>
export type SurfaceUniforms={
  cliffTex:{value:T.Texture},groundTex:{value:T.Texture},shelf:{value:T.Texture},
  sky:{value:T.Texture},noiseTex:{value:T.Texture},sun:{value:T.Vector3},tm:{value:number},overhead:{value:number}
}
export type Select=(eye:T.Vector3,frustum:T.Frustum,top:boolean,quality:number)=>void

// The world owns the live terrain uniforms. Only replace the textures of the
// active course, never the atlas that the other courses fall back to.
export function settlement(map:'city'|'fjord',scene:T.Scene,u:SurfaceUniforms,anisotropy:number,ready?:()=>void,atlas?:{value:T.Texture}){
  const group=new T.Group()
  group.name=map==='city'?'Victoria Harbour':'Drift ice'
  scene.add(group)
  const owned:T.Texture[]=[]
  const restore:(()=>void)[]=[]
  let disposed=false
  function surface(slot:{value:T.Texture},key:string){
    const url=typeof REALISM_MAP_TILES==='undefined'?'':REALISM_MAP_TILES['settlement/'+key]
    if(!url)return
    const fallback=slot.value
    const tile=new T.TextureLoader().load(url,texture=>{
      // Switching course during asynchronous image decoding must not repaint
      // the new course or replace a later selection's material.
      if(disposed)return
      slot.value=texture
      ready?.()
    })
    tile.wrapS=tile.wrapT=T.MirroredRepeatWrapping
    tile.colorSpace=T.SRGBColorSpace
    tile.anisotropy=Math.min(4,anisotropy)
    restore.push(()=>{if(slot.value===tile)slot.value=fallback})
    owned.push(tile)
  }
  let select:Select
  if(map==='fjord'){
    surface(u.cliffTex,'marble_cliff_05')
    surface(u.groundTex,'snow_02')
    select=createPackIce(group,u)
  }else{
    const masonry={value:u.cliffTex.value}
    surface(masonry,'concrete_tile_facade')
    const city=createQuays(group,u,masonry)
    owned.push(city.map)
    select=city.select
    if(atlas){
      const fallback=atlas.value
      atlas.value=city.map
      restore.push(()=>{if(atlas.value===city.map)atlas.value=fallback})
    }
  }
  return {
    update(_t:number,top:boolean,cam:T.Camera,quality:number,frustum:T.Frustum){
      select(cam.position,frustum,top,quality)
    },
    dispose(){
      disposed=true
      scene.remove(group)
      const materials=new Set<T.Material>()
      group.traverse(item=>{
        if(item instanceof T.Mesh){
          item.geometry.dispose()
          materials.add(item.material)
          if(item instanceof T.InstancedMesh)item.dispose()
        }
      })
      for(const mat of materials)mat.dispose()
      for(const reset of restore)reset()
      for(const texture of owned)texture.dispose()
      group.clear()
    }
  }
}
