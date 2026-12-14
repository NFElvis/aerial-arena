import * as T from 'three'
import type {Arena} from './catalog.ts'
import {valleyLand,dryWash,stoneCreek} from './realismRockShaders.ts'
import {rockScatter} from './realismRockScenery.ts'

declare const REALISM_MAP_TILES:Record<string,string>

// On a single 84 km quad, near-plane clipping at grazing angles can put
// the dry bed in front of *all* foreground props. Concentrate the same flat
// surface around the moving camera without changing its height or extent.
export function rockFloor(){
  const grid=new T.PlaneGeometry(2,2,32,32).rotateX(-Math.PI/2)
  const pos=grid.attributes.position
  const span=(t:number)=>42000*t*(.012+.988*t*t)
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,span(pos.getX(i)),0,span(pos.getZ(i)))
  return grid
}

// Only the active valley decodes its tiles. The build injects embedded WebPs, never URLs.
// No changes to the other four maps or to the terrain/LOD vertex program.
export function realismRock(map:Arena,scene:T.Scene,common:string,land:T.ShaderMaterial,floor:T.ShaderMaterial,ready?:()=>void){
  if(map!=='canyon'&&map!=='pillars')return
  const dry=map==='canyon'
  const tiles=typeof REALISM_MAP_TILES==='undefined'?{}:REALISM_MAP_TILES
  const [slab,grit]=dry?['cliff_side','rock_face_03']:['rock_face','aerial_rocks_04']
  const names=[slab,slab+'_nor',grit,grit+'_nor']
  if(dry)names.push('dry_ground_rocks','dry_ground_rocks_nor')
  const keys=names.map(k=>tiles['rock/'+k])
  if(keys.some(src=>!src?.startsWith('data:image/webp;base64,')))return

  // Decode after entry, without showing black rock / invalid tangent-space
  // normals on the first frame of an offline preview. The fallback colours
  // are the average albedo of the corresponding local texture pair.
  const rgb=dry?[[124,83,49],[131,105,81],[149,116,78]]:[[97,70,49],[97,80,40]]
  const tiny=keys.map((_,i)=>{
    const color=i%2?[128,128,255]:rgb[i/2]
    const pixel=new T.DataTexture(new Uint8Array([...color,255]),1,1)
    if(i%2===0)pixel.colorSpace=T.SRGBColorSpace
    pixel.needsUpdate=true
    return pixel
  })
  const samplers:T.IUniform<T.Texture>[]=tiny.map(value=>({value}))
  let active=true,loaded=0
  const loader=new T.TextureLoader(), detail={value:1}
  const finish=()=>{if(active&&++loaded===keys.length)ready?.()}
  const maps=keys.map((src,i)=>{
    const image=loader.load(src,texture=>{
      if(active)samplers[i].value=texture
      finish()
    },undefined,finish)
    image.wrapS=image.wrapT=T.RepeatWrapping
    image.anisotropy=2
    if(i%2===0)image.colorSpace=T.SRGBColorSpace
    return image
  })
  const materials={
    slabTex:samplers[0],slabN:samplers[1],screeTex:samplers[2],screeN:samplers[3],
    gritTex:samplers[4]??samplers[2],gritN:samplers[5]??samplers[3],valleyDetail:detail
  }
  const props=rockScatter(map,scene,common,{...land.uniforms,...materials})
  // Three may reuse a previously compiled program and its uniform dictionary
  // across swaps. Keep the dictionary identity; release only this layer's keys,
  // so even a direct canyon → pillars → canyon cannot bind unloaded samplers.
  function use(target:T.ShaderMaterial,shader:string){
    const {fragmentShader,uniforms}=target
    const added={...materials,valleyField:{value:props.field}}
    const original=Object.keys(added).map(key=>[key,uniforms[key]] as const)
    Object.assign(uniforms,added)
    target.fragmentShader=common+shader
    target.uniformsNeedUpdate=true
    target.needsUpdate=true
    return ()=>{
      target.fragmentShader=fragmentShader
      for(const [key,item] of original){
        if(item===undefined)delete uniforms[key]
        else uniforms[key]=item
      }
      target.uniformsNeedUpdate=true
      target.needsUpdate=true
    }
  }
  const restoreLand=use(land,valleyLand)
  const restoreFloor=use(floor,dry?dryWash:stoneCreek)
  return {
    update(_t:number,top:boolean,cam:T.Camera,quality:number,frustum:T.Frustum){
      detail.value=top?0:quality
      props.update(top,cam,quality,frustum)
    },
    dispose(){
      if(!active)return
      active=false
      restoreFloor()
      restoreLand()
      props.dispose()
      for(const texture of [...maps,...tiny])texture.dispose()
    }
  }
}
