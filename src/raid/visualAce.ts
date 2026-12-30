import * as T from 'three'
import {nozzles,rimFactor} from '../nozzles.ts'
import {paintExtent} from '../outerShape.ts'
import {finish} from '../finish.ts'
import type {Jet} from '../jet.ts'
import type {RaidPlane} from './types.ts'
import {position,orientation} from '../core.ts'
import {clearBoom} from '../chase.ts'
import {flagship} from './aceModel.ts'

// Reflect the sequence for the return stroke. A complete cycle never
// jumps back at the loop boundary, even at slow or variable frame rates.
export function previewSweep(t:number){
  const k=12-Math.abs(t%24-12)
  return .55*T.MathUtils.smoothstep(k,2.25,5.35)+.45*T.MathUtils.smoothstep(k,7.6,10.42)
}

// One continuous fly-by. Every pose derives only from the saved aircraft
// transform and shot time. After the opening pass, orbit back for spectators.
export function portrait(cam:T.PerspectiveCamera,a:RaidPlane,seconds:number){
  const elapsed=Math.max(0,seconds)
  const u=elapsed/5.2
  const step=u<=1?u+.04*Math.sin(u*2*Math.PI):1+.24*(u-1)
  const angle=-2.91+2.49*step
  const rise=.134+.51*Math.sin(Math.min(1,step)*Math.PI)+.09*Math.cos(angle*2)
  const size=a.relic?1.8:a.duel?1.38:flagship(a)?1:.78
  const offset=new T.Vector3(Math.sin(angle),rise,Math.cos(angle))
  const zoom=1-.075*Math.sin(Math.min(1,u)*Math.PI)
  const reach=32*size*zoom*Math.max(1,1.42/cam.aspect)
  const q=orientation(a,a.horizon+.19*Math.sin(a.bank-a.horizon))
  const pivot=position(a)
  cam.position.copy(offset.normalize().multiplyScalar(reach).applyQuaternion(q)).add(pivot)
  clearBoom(cam,a,4)
  cam.up.set(0,1,0).applyQuaternion(q)
  cam.fov=38
  cam.lookAt(new T.Vector3(0,.46,(-4.4+7.1*Math.min(1,step))*size).applyQuaternion(q).add(pivot))
}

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
