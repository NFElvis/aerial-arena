import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {noise,ground} from './terrain.ts'
import {scatter} from './scatter.ts'
import {sun} from './weather.ts'

// Wind-shaped tufts at the edges of the dry channels. Share three crossed
// planes and a single cutout mask whose darker base shades the rooting point.
function scrub(group:T.Group){
  let seed=4111
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const canvas=document.createElement('canvas')
  canvas.width=192;canvas.height=128
  const g=canvas.getContext('2d')!
  for(let j=0;j<150;j++){
    const a=(rand()-.5)*2.96,r=35+rand()*55
    const x=95+Math.sin(a)*r,y=105-Math.cos(a)*r
    g.strokeStyle='#5d4c39';g.lineWidth=.65+rand()*1.4
    g.beginPath();g.moveTo(94+rand()*5,126);g.quadraticCurveTo(x*.8+20,109,x,y);g.stroke()
    for(let k=0;k<28;k++){
      const h=rand()*21
      const light=Math.floor(44+rand()*114+79*(1-y/125)+h)
      g.fillStyle='rgb('+light+','+light+','+Math.floor(light*.87)+')'
      g.beginPath();g.ellipse(x+(rand()-.5)*24,y-h,1.1+rand()*2.1,1+rand()*4.7,a*.8,0,2*Math.PI);g.fill()
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const geometry=mergeGeometries([0,1,2].map(i=>new T.PlaneGeometry(2.6,1.2).translate(0,.56,0).rotateY(i*Math.PI/3)))
  const shrubs=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({
    map,alphaTest:.37,alphaToCoverage:true,side:T.DoubleSide
  }),5600)
  const color=new T.Color(),ochre=new T.Color(0xcba46a),pose=new T.Object3D()
  let n=0
  for(let i=0;i<1250&&n<5600;i++){
    const z=rand()*9400-4700
    const bank=(rand()<.5?-1:1)*(35+rand()**1.7*550)
    const x=340*Math.sin(.00082*z+.30)+68*Math.sin(.0027*z+1.5)+bank
    if(noise(x*.005,z*.004)<.47)continue
    const size=.48+rand()*1.02,spread=12+rand()*53,plants=3+rand()*15
    for(let j=0;j<plants&&n<5600;j++){
      const sx=x+(rand()-.5)*spread,sz=z+(rand()-.5)*spread*1.94
      if(ground(sx,sz,'canyon')>0)continue
      pose.position.set(sx,-.05,sz)
      pose.scale.setScalar(size*(.36+rand()*.8))
      pose.rotation.y=rand()*Math.PI;pose.updateMatrix()
      shrubs.setMatrixAt(n,pose.matrix)
      shrubs.setColorAt(n++,color.setHex(0x5f6036).lerp(ochre,rand()*.86).multiplyScalar(.72+rand()*.25))
    }
  }
  shrubs.count=n;group.add(shrubs)
  const update=scatter(shrubs,115,5)
  return {update,dispose:()=>map.dispose()}
}

// Erosion deposits debris in groups below scarps and on the banks of the
// intermittent stream. Avoid placing props on the steep parts of the mesh,
// where a small difference from the continuous elevation leaves them in air.
export function talus(group:T.Group,stoneMaterial:T.ShaderMaterial){
  let seed=180
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const limit=12500,rock=new T.IcosahedronGeometry(1,0),pos=rock.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const density=.78+.44*noise(x*8+z*5,y*7)
    pos.setXYZ(i,x*density+.28*y,Math.min(.59,y*density),z*density-.14*y)
  }
  rock.computeVertexNormals()
  const objects=new T.InstancedMesh(rock,stoneMaterial,limit)
  const pose=new T.Object3D(),tint=new T.Color(),dust=new T.Color(0xc58c57)
  let n=0
  for(let k=0;k<2650&&n<limit;k++){
    const z=(rand()-.5)*12700
    const channel=340*Math.sin(.00082*z+.3)+68*Math.sin(.0027*z+1.5)
    const offset=(rand()<.5?-1:1)*(38+rand()**1.55*1200)
    const foot=Math.abs(offset)>305
    const x=channel+offset
    const h=ground(x,z,'canyon')
    if(h>9||noise(x*.003,z*.003)<.30)continue
    const size=(.27+rand()**3)*(foot?7.6:2.15),angle=rand()*Math.PI
    const count=4+Math.floor(rand()*11)
    const color=rand()
    for(let i=0;i<count&&n<limit;i++){
      const f=i/count,r=size*(1-.78*f)*(.48+.66*rand())
      const px=x+(rand()-.5)*(3+size*11)*f,pz=z+(rand()-.5)*(23+size*17)*f
      const py=ground(px,pz,'canyon')
      if(py>Math.min(.16*r,1.25))continue
      pose.position.set(px,-.17*r,pz)
      pose.scale.set((.82+rand()*.65)*r,(.60+rand()*.82)*r,r)
      pose.rotation.set(.15*(rand()-.5),angle+.95*rand(),(rand()-.5)*.33)
      pose.updateMatrix()
      objects.setMatrixAt(n,pose.matrix)
      objects.setColorAt(n++,tint.setHex(0x7f4630).lerp(dust,color).multiplyScalar(.64+.59*rand()))
    }
  }
  objects.count=n
  const select=scatter(objects,145,27)
  const contacts=new T.InstancedMesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{sun:{value:sun}},
    vertexShader:`
      varying vec2 delta;
      uniform vec3 sun;
      void main(){
        vec2 size=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
        vec2 center=instanceMatrix[3].xz;
        float h=length(instanceMatrix[1].xyz);
        delta=position.xy;
        vec2 direction=normalize(sun.xz);
        vec2 p=center+direction*(delta.x*(size.x*1.73+h)-.56*h)+vec2(-direction.y,direction.x)*(delta.y*size.y*1.42);
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,.035,p.y,1.);
      }`,
    fragmentShader:`
      varying vec2 delta;
      void main(){gl_FragColor=vec4(.042,.016,.018,.64*(1.-smoothstep(.045,1.,dot(delta,delta))));}
    `,
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }),0)
  contacts.frustumCulled=false
  contacts.instanceMatrix=objects.instanceMatrix
  group.add(objects,contacts)
  const brush=scrub(group)
  objects.addEventListener('dispose',brush.dispose)
  return (eye:T.Vector3,frustum:T.Frustum,reach:number)=>{
    brush.update(eye,frustum,Math.min(900,reach*.76))
    select(eye,frustum,reach)
    contacts.count=objects.count
    contacts.visible=objects.visible=objects.count>0
  }
}
