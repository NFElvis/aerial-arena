import * as T from 'three'
import {nozzles,rimFactor} from '../nozzles.ts'
import {paintExtent} from '../outerShape.ts'
import {finish} from '../finish.ts'
import type {Jet} from '../jet.ts'
import type {RaidPlane} from './types.ts'

// Ink is in the same airframe coordinates as the panel atlas. Keep panel
// relief and the actual shape of the moving controls underneath the stripes.
function insignia(jet:Jet){
  const skin=finish(jet.paintId,'raven').map
  if(skin.userData.ace)return
  const ctx=(skin.image as HTMLCanvasElement).getContext('2d')!
  const {start,width,length}=paintExtent('raven')
  const point=(x:number,z:number)=>[512+1024*x/width,1280*(z-start)/length] as const
  const gold='#f7c069',red='#f74328',coal='#101620'
  ctx.save()
  for(const sign of [-1,1]){
    function shape(fill:string,pts:number[]){
      ctx.beginPath()
      for(let j=0;j<pts.length;j+=2){
        const p=point(sign*pts[j],pts[j+1])
        if(j)ctx.lineTo(...p);else ctx.moveTo(...p)
      }
      ctx.closePath()
      ctx.fillStyle=fill
      ctx.fill()
    }
    // Forward pointing edge interrupted at each change of sweep.
    shape(coal+'b8',[1.2,-.6,2.5,.49,7.9,-3.3,7.87,-2.27,2.44,1.44])
    shape(red+'f5',[1.23,-.55,2.56,.63,7.9,-3.19,7.88,-2.56,2.45,1.15])
    shape(gold,[2.45,1.31,7.82,-2.38,7.8,-2.28,2.61,1.31])
    shape(gold,[6.92,-3.17,7.04,-3.34,7.18,-1.02,7.05,-.9])
    shape(red+'dc',[.92,-3.75,3.62,-3.2,3.7,-2.88])
    shape(gold,[.96,-3.64,3.59,-2.81,3.57,-2.73])
    // Two split knives and the short root accent straddle the service spine.
    shape(red,[.81,-4.13,1.52,-2.9,1.57,-2.15,1.25,-2.63,.83,1.71,1.13,-2.87])
    shape(gold,[.87,-3.58,1.05,-2.88,.85,-.48,.91,-2.76])
    shape(gold,[.18,-2.51,.46,-1.52,.25,-1.6,.07,.58,.1,-1.8])
    for(let i=0;i<3;i++){
      const d=i*.23
      shape(gold,[1.32+d,4.4,1.48+d,4.49,1.4+d,4.92,1.24+d,4.86])
    }
  }
  ctx.restore()
  skin.userData.ace=true
  skin.needsUpdate=true
}

// A ring of overlapping titanium petals beyond the fuselage's fixed lip.
// Pitch follows the moment applied by the boss controller in the simulation.
function petals(){
  const shape=nozzles.raven,vertices:number[]=[],colors:number[]=[]
  function vertex(angle:number,z:number,radius:number,paint:number){
    const x=Math.cos(angle),y=Math.sin(angle),r=rimFactor(x,y,shape.power)*radius
    vertices.push(shape.width*r*x,shape.height*r*y,z)
    const color=new T.Color(paint)
    colors.push(color.r,color.g,color.b)
  }
  for(let i=0;i<18;i++){
    const arc=Math.PI/9,start=arc*(i-.47),end=arc*(i+.47)
    for(const [from,to,r1,r2,fill] of [
      [-.11,.02,1.02,1.055,0x554b46],[.02,.14,1.055,1.05,0xab8961],
      [.14,.50,1.05,.91,i%2?0x69727b:0x545764],[.5,.69,.91,.86,0x272935],
      [.69,.73,.86,.84,0xbcb3a2],[.73,.72,.84,.75,0x464046],[.72,.01,.75,.82,0x2a211f]
    ]){
      vertex(start,from,r1,fill);vertex(end,from,r1,fill);vertex(end,to,r2,fill)
      vertex(start,from,r1,fill);vertex(end,to,r2,fill);vertex(start,to,r2,fill)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  return g
}

export function vectorRig(jet:Jet){
  insignia(jet)
  const geometry=petals(),material=new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.75,side:T.DoubleSide})
  const joints=jet.plumes.map(flame=>{
    const m=new T.Mesh(geometry,material)
    m.position.set(flame.position.x,nozzles.raven.y,nozzles.raven.z)
    jet.add(m)
    return m
  })
  return (a:RaidPlane,distance:number)=>{
    const bend=(a.vectorBurn??0)*.29
    for(const [i,joint] of joints.entries()){
      joint.visible=distance<320
      joint.rotation.x=-bend
      joint.rotation.y=.04*bend*(a.vectorSide??0)
      const flame=jet.plumes[i]
      flame.rotation.copy(joint.rotation)
      flame.position.set(0,0,.55).applyQuaternion(joint.quaternion).add(joint.position)
      jet.glows[i].position.copy(flame.position)
    }
  }
}
