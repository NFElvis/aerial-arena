import * as T from 'three'
import type {Weather} from './weather.ts'
import {volcanicPlumes} from './landscapeMotion.ts'
import {talus} from './talus.ts'
import {groves} from './groves.ts'
import {scatter} from './scatter.ts'
import {landscapes,hill,noise} from './terrain.ts'
import type {Arena} from './catalog.ts'

type Clock={value:number}
// A single scene group per course. Remove its instances and buffers on a
// switch, retaining the aircraft, renderer, sky and shared cloud texture.
export function scenery(map:Arena,scene:T.Scene,clock:Clock,overhead:Clock,texture:T.Texture,weather:Weather,stones:()=>T.ShaderMaterial,forest:()=>T.ShaderMaterial){
  const root=new T.Group()
  scene.add(root)
  const plumes=map==='caldera'?volcanicPlumes(root,texture,weather):undefined
  const trees=map==='pillars'?groves(root,forest()):undefined
  let select=map==='canyon'?talus(root,stones()):undefined
  if(map==='fjord'){
    const geom=new T.IcosahedronGeometry(1,0)
    const stone=new T.InstancedMesh(geom,new T.MeshStandardMaterial({roughness:.97}),3200)
    const temp=new T.Object3D(),c=new T.Color()
    let n=0
    for(let j=0;j<5400&&n<3200;j++){
      const x=Math.sin(j*23.71)*1800,z=Math.cos(j*71.7)*5000
      const cluster=noise(x*.003,z*.0037)
      if(cluster<.42)continue
      let y=-90
      for(const island of landscapes[map]){
        if(Math.abs(island[0]-x)<island[2]&&Math.abs(island[1]-z)<island[3])y=Math.max(y,hill(island,x,z))
      }
      if(y>0||(y< -80&&(cluster<.63||Math.abs(x)<115)))continue
      const r=noise(.27*j,12.5)
      temp.position.set(x,Math.max(0,y)-.85,z)
      temp.scale.set(5+r*r*32,1.2+3.7*r,7+r*r*24)
      temp.rotation.set(0,j*1.37,0);temp.updateMatrix()
      stone.setMatrixAt(n,temp.matrix)
      stone.setColorAt(n++,c.setHex(0xc2efff).multiplyScalar(.68+.47*r))
    }
    stone.count=n;root.add(stone);select=scatter(stone,240,45)
  }
  return {
    update(t:number,top:boolean,cam:T.Camera,quality:number,frustum:T.Frustum){
      if(trees)trees.choose(cam.position,frustum,top?0:[640,1400,2070][quality])
      if(select){
        const range=quality===2?1950:quality?1320:710
        select(cam.position,frustum,top?Infinity:range*(map==='fjord'?2.2:1))
      }
      plumes?.(t,top,cam,quality,frustum)
    },
    dispose(){
      trees?.dispose()
      scene.remove(root)
      root.traverse(o=>{
        if(o instanceof T.InstancedMesh){o.geometry.dispose();o.dispose();o.material.dispose()}
      })
    }
  }
}
