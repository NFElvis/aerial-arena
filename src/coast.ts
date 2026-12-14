import * as T from 'three'
import {scatter} from './scatter.ts'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {hill,islands,beacon,noise} from './terrain.ts'

// Grow clusters of branch tips into an opacity mask once. Three crossing
// sheets keep their shape from either shore, using 6 triangles per tree.
function conifer(){
  let seed=61
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const c=document.createElement('canvas')
  c.width=256;c.height=384
  const g=c.getContext('2d')!
  g.fillStyle='#584b3b'
  g.beginPath();g.moveTo(120,384);g.lineTo(128,3);g.lineTo(134,384);g.fill()
  const twig=(x:number,y:number,r:number,angle:number,value:number)=>{
    const l=Math.round(Math.min(255,value))
    g.fillStyle='rgb('+l+','+l+','+l+')'
    g.beginPath();g.ellipse(x,y,r,r*.47,angle,0,Math.PI*2);g.fill()
  }
  for(let j=0;j<176;j++){
    const y=331-j*1.82
    const w=(5+104*Math.pow(y/350,.74))*(.31+rand()*.75)
    const side=j%2?1:-1
    const shade=107+rand()*75+(1-y/380)*68
    for(let i=0;i<=38;i++){
      const t=i/38
      const x=128+w*side*t,dy=w*t*(.15+.25*(1-t))
      const r=(.66+Math.sin(Math.PI*t)*.46)*(3+w*.123)*(1-.57*t)
      twig(x,y+dy,r,-side*.6,shade*.64)
      for(let k=0;k<3;k++)twig(x+(rand()-.5)*r,y+dy-1.7*rand()*r,r*(.37+rand()*.46),-side*1.06,shade+rand()*42)
    }
  }
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}
// The three side sheets are edge-on from directly above. Draw concentric
// tiers of branch tips for that view, using the same tree poses and tints.
function canopy(){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const g=c.getContext('2d')!
  g.translate(64,64)
  let seed=83
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  for(let ring=5;ring>0;ring--){
    for(let i=0;i<ring*5+3;i++){
      g.rotate(2.4)
      const r=ring*(8+rand()*3.4)
      const l=Math.floor(245-20*ring+rand()*29)
      g.fillStyle='rgb('+l+','+l+','+l+')'
      for(let k=0;k<11;k++){
        const t=k/10
        g.beginPath()
        g.ellipse(r*t,(rand()-.5)*6,6-t*3,9-t*6,rand()-.5,0,Math.PI*2)
        g.fill()
      }
    }
  }
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}
function relief(){
  const g=new T.IcosahedronGeometry(1,1),v=g.attributes.position
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),z=v.getZ(i)
    const r=.66+.46*noise(x*2.8+y*1.7,z*3)
    v.setXYZ(i,(x+.27*y)*r,y*r,z*r)
  }
  g.computeVertexNormals()
  return g
}

// Store contact shadows sparsely in the pass, at about two meters per pixel.
function shadowField(){
  const w=1536,h=2304,field=new Uint8Array(w*h)
  const stamp=(x:number,z:number,r:number)=>{
    const i=Math.floor((x+2048)/4096*w),j=Math.floor((z+3072)/6144*h)
    const half=Math.ceil(r)
    for(let y=Math.max(0,j-half);y<=Math.min(h-1,j+half);y++)
    for(let n=Math.max(0,i-half);n<=Math.min(w-1,i+half);n++){
      const weight=Math.max(0,1-((n-i)**2+(j-y)**2)/(r*r))
      field[y*w+n]=Math.max(field[y*w+n],weight*weight*255)
    }
  }
  const map=new T.DataTexture(field,w,h,T.RedFormat)
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return {map,stamp}
}

// Both shores of the narrows use real silhouettes for low passes. Share
// geometry across whole groves, with less detail beyond the channel.
export function shoreline(scene:T.Object3D,granite:T.Material){
  let seed=48291
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const branch=mergeGeometries([0,1,2].map(i=>new T.PlaneGeometry(2.6,1).translate(0,.5,0).rotateY(i*Math.PI/3)))
  const crown=new T.MeshBasicMaterial({map:conifer(),alphaTest:.35,side:T.DoubleSide,alphaToCoverage:true})
  const cap=new T.PlaneGeometry(2.45,2.45).rotateX(-Math.PI/2).translate(0,.58,0)
  const foliage=new T.MeshBasicMaterial({map:canopy(),alphaTest:.32,alphaToCoverage:true})
  // A distant crown occupies a few pixels. The air between it and the
  // camera should wash it out at the same rate as the hillside behind it.
  for(const material of [crown,foliage]){
    material.onBeforeCompile=shader=>{
      // Haze belongs after instance colour. Applying it before the tint
      // made distant crowns black against a sunlit, fogged island.
      shader.vertexShader='varying vec2 swTree;\n'+shader.vertexShader
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          vec3 swView=instanceMatrix[3].xyz-cameraPosition;
          swTree=vec2(position.y,dot(swView,vec3(.55,.31,-.79))/max(1.,length(swView)));`)
      shader.fragmentShader='varying vec2 swTree;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          #ifdef USE_FOG
            float swAir=smoothstep(330.,2570.,vFogDepth);
            float swSun=pow(clamp(swTree.y,0.,1.),6.);
            vec3 swVeil=mix(vec3(.119,.177,.191),vec3(.425,.339,.252),swSun);
            diffuseColor.rgb*=.81+.39*smoothstep(.06,.90,swTree.x);
            diffuseColor.rgb=mix(diffuseColor.rgb,swVeil,swAir*(.62+.20*swSun));
          #endif`)
    }
  }
  const stone=relief(),field=shadowField()
  const obj=new T.Object3D(),col=new T.Color()
  const groves:(typeof update)[]=[]
  for(const i of [6,7,0,1]){
    const island=islands[i]
    const trees=new T.InstancedMesh(branch,crown,i>=6?4600:1650)
    const rocks=new T.InstancedMesh(stone,granite,760)
    let treeCount=0,rockCount=0
    for(let j=0;j<(i>=6?10900:7100);j++){
      const x=i>=6?island[0]+(rand()*2-1)*island[2]:(i===0?-1:1)*(780+rand()*1200)
      const z=i>=6?island[1]+(rand()*2-1)*island[3]:-3150+rand()*3600
      const y=hill(island,x,z)
      if(y< -2||Math.abs(x-beacon.x)<25&&Math.abs(z-beacon.z)<25)continue
      const size=.4+rand()*.8
      if(y<14||y<58&&rand()<.14){
        if(rockCount>=rocks.instanceMatrix.count)continue
        const h=1.8+6.35*size*size
        field.stamp(x,z,h*.76)
        obj.position.set(x,y-.39*h,z)
        obj.scale.set(h*1.5,h,h*.87)
        obj.rotation.set(.27+rand()*.6,rand()*6,.28+rand()*.56)
        obj.updateMatrix()
        rocks.setMatrixAt(rockCount,obj.matrix)
        rocks.setColorAt(rockCount++,col.setHex(0x776f61).multiplyScalar(.48+rand()*.58))
      }else{
        if(treeCount>=trees.instanceMatrix.count||noise(x*.011,z*.011)<.37||y>440)continue
        const slope=Math.hypot(hill(island,x+4,z)-y,hill(island,x,z+4)-y)
        if(slope>4.36)continue
        const h=5.6+size*size*8.1
        field.stamp(x-h*.13,z+h*.2,h*.43)
        obj.position.set(x,y-3.4,z)
        obj.scale.set(h*.29,h,h*.33)
        obj.rotation.set(rand()*.25-.125,rand()*6,rand()*.25-.125)
        obj.updateMatrix()
        trees.setMatrixAt(treeCount,obj.matrix)
        const leaf=col.setHex(0x334f39).lerp(new T.Color(0x7a8942),rand()**2)
        trees.setColorAt(treeCount++,leaf.multiplyScalar(.81+rand()*.41))
      }
    }
    rocks.count=rockCount;trees.count=treeCount
    trees.computeBoundingSphere();rocks.computeBoundingSphere()
    const crowns=new T.InstancedMesh(cap,foliage,0)
    crowns.instanceMatrix=trees.instanceMatrix;crowns.instanceColor=trees.instanceColor
    crowns.count=treeCount;crowns.boundingSphere=trees.boundingSphere
    scene.add(trees,rocks,crowns)
    const branches=scatter(trees),boulders=scatter(rocks,155)
    groves.push((cam,quality,frustum)=>{
      const top=cam instanceof T.OrthographicCamera
      const span=top?cam.top-cam.bottom:0
      const show=!top||span<(quality?4500:1100)
      const reach=top?Infinity:quality===2?2440:quality?1450:640
      branches(cam.position,frustum,show?reach:0)
      boulders(cam.position,frustum,show?reach*.84:0)
      rocks.visible=rocks.count>0
      crowns.count=trees.count
      crowns.visible=top&&trees.count>0
      trees.visible=!top&&trees.count>0
    })
  }
  function update(cam:T.Camera,quality:number,frustum:T.Frustum){
    for(const draw of groves)draw(cam,quality,frustum)
  }
  return {update,map:field.map}
}
