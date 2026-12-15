import * as T from 'three'
import {crossing,landscapes,noise} from './terrain.ts'
import {climateBands,type Weather} from './weather.ts'

// Only the extra subpixel coverage is rendered after clouds. Stop it at
// the cloud base and beyond the ends of the span; the solid steel stays
// underneath are still shaded and occluded normally in the world pass.
export function bridgeStayOpacity(eye:T.Vector3,weather:Weather){
  const {left,right,top,z}=crossing
  const base=climateBands.coast.base
  const range=Math.hypot(eye.x-T.MathUtils.clamp(eye.x,left,right),Math.max(0,eye.y-top),eye.z-z)
  if(range>=2900||eye.y>=base*1.38)return 0
  const coverage=.55*(1-T.MathUtils.smoothstep(range,540,2900))
  if(eye.y<=.82*base)return coverage
  return coverage*(1-T.MathUtils.smoothstep(eye.y,.82*base,1.38*base))*
    (1-T.MathUtils.smoothstep(weather.sample(eye).inside,.02,.53))
}

// Moving details are functions of replay time, not integrated particle state.
// Both the chase camera and a backwards seek see the same crossing.
export function bridgeTraffic(span:T.Group,metal:T.Material){
  const {left,right,deck,z}=crossing
  const run=right-left-16
  const paint=[0xd4d1c6,0xe0e2de,0x59707c,0x8a4434,0x263847,0xc99852,0x2b5969]
  const cars:{offset:number,velocity:number,pieces:{matrix:T.Matrix4,dx:number}[]}[]=[]
  const colors:T.Color[]=[]
  for(const dir of [-1,1])for(const lane of [0,1]){
    const count=lane?21:12
    for(let i=0;i<count;i++){
      const id=i+lane*36+dir*74
      const f=noise(id,6),van=lane&&f>.67
      const pieces:{matrix:T.Matrix4,dx:number}[]=[]
      const cabin=paint[Math.floor(noise(id,27)*paint.length)]
      const block=(x:number,y:number,w:number,h:number,d:number,color:number)=>{
        const matrix=new T.Matrix4().makeScale(w,h,d).setPosition(0,deck+y,dir*(lane?10.56:4.02))
        pieces.push({matrix,dx:x*dir})
        colors.push(new T.Color(color))
      }
      // The entire vehicle fits in the existing solid deck collider. Leave
      // both cable runs and the open underpass completely clear.
      if(van){
        block(0,.53,11.6,.76,2.42,0x242831)
        block(-1.4,2.25,8.8,2.75,2.53,f>.86?cabin:0xe4dfca)
        block(4.57,1.29,2.72,1.42,2.48,cabin)
        block(4.45,2.45,2.35,.96,2.23,0x243742)
        block(4.45,3,2.48,.18,2.4,cabin)
      }else{
        block(0,.3,4.42,.45,1.97,0x242831)
        block(0,.78,4.84,.84,2.12,cabin)
        block(-.26,1.43,2.87,.56,1.95,0x223644)
        block(-.26,1.76,2.6,.14,1.96,cabin)
      }
      // A jittered schedule per lane, with constant lane speed, prevents
      // overtakes within a lane and uneven stacking at the wrap point.
      const offset=(i+.28+.44*f+.19*dir)*run/count
      cars.push({offset,velocity:dir*(lane?18.5:26.2),pieces})
    }
  }
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),metal,colors.length)
  mesh.name='Crossing · traffic'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  colors.forEach((c,i)=>mesh.setColorAt(i,c))
  mesh.boundingSphere=new T.Sphere(new T.Vector3((left+right)/2,deck,0),run/2+16)
  span.add(mesh)
  return (t:number,cam:T.Camera)=>{
    const {x,y,z:eyeZ}=cam.position
    const dx=x-T.MathUtils.clamp(x,left,right)
    mesh.visible=!(cam instanceof T.OrthographicCamera)&&dx*dx+(y-deck)**2+(eyeZ-z)**2<3700**2
    if(!mesh.visible)return
    let idx=0
    for(const {offset,velocity,pieces} of cars){
      const centre=left+8+T.MathUtils.euclideanModulo(offset+velocity*t,run)
      for(const {matrix,dx} of pieces){
        matrix.elements[12]=centre+dx
        mesh.setMatrixAt(idx++,matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate=true
  }
}

// View-facing ash puffs are sorted together, not one transparent draw per
// puff. Sample the existing tiling landscape noise at three rolling scales.
// The red underside fades into cool shadow before the wind fans the top.
const smokeVS=`
varying vec2 q;
varying vec3 layer;
void main(){
  q=position.xy*2.;
  layer=instanceColor;
  vec4 eye=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
  // Keep the hot side facing the ground even when the camera rolls.
  vec2 up=viewMatrix[1].xy;
  float face=length(up);
  up=face>.001?up/face:vec2(0.,1.);
  vec2 extent=vec2(instanceMatrix[0].x,instanceMatrix[1].y);
  eye.xy+=mat2(up.y,-up.x,up.x,up.y)*(position.xy*extent);
  gl_Position=projectionMatrix*eye;
}`
const smokeFS=`
varying vec2 q;
varying vec3 layer;
uniform sampler2D field;
uniform highp sampler3D body;
void main(){
  float age=layer.x,seed=layer.y;
  vec2 uv=q*vec2(.126,.095)+vec2(seed,seed*.37-age*.46);
  float core=texture2D(field,uv).r;
  float curl=texture2D(field,uv*2.32+vec2(.057*core+age*.22,0.)).r;
  float ash=texture2D(field,uv*6.81+curl*.047-age*.19).r;
  float bud=texture(body,vec3(uv*1.64+curl*.078,seed+age*.41)).r;
  float billow=.24*core+.19*curl+.14*ash+.43*bud;
  float wisps=smoothstep(.292,.674,billow+.126*(ash-.5));
  float radius=dot(q,q);
  float bank=1.-smoothstep(.073,.88,radius-(billow-.49)*2.93);
  float alpha=bank*(1.-smoothstep(.54,.99,radius))*layer.z*(.28+.99*wisps);
  float heat=1.-smoothstep(.112,.363,age+.094*q.y+.166*(billow-.46));
  float rim=smoothstep(.11,.79,radius)*smoothstep(.32,.66,billow);
  vec3 dark=mix(vec3(.016,.006,.018),vec3(.238,.123,.119),wisps+.15*q.y);
  dark+=vec3(.173,.063,.024)*rim*(.63+.36*q.y);
  vec3 glow=vec3(1.52,.214,.024)*(.24+1.29*billow)+vec3(.25,.108,.008)*rim;
  gl_FragColor=vec4(mix(dark,glow,heat),alpha);
  #include <colorspace_fragment>
}`

export function volcanicPlumes(group:T.Group,texture:T.Texture,weather:Weather){
  const sources=landscapes.caldera.filter(i=>i[6]===3)
  const [windX,windZ]=climateBands.caldera.wind
  const perVent=16
  const particles=sources.flatMap(([x,z,,,height,seed],index)=>
    Array.from({length:perVent},(_,j)=>({
      x,z,height,seed:noise(seed,j),offset:j/perVent+noise(seed,index),
      rate:.026+.008*noise(index,seed),slot:j,
      matrix:new T.Matrix4(),color:new T.Color(),depth:0
    })))
  const sorted:typeof particles=[]
  const volume=new T.Sphere(),midpoint=new T.Vector3()
  const mat=new T.ShaderMaterial({vertexShader:smokeVS,fragmentShader:smokeFS,
    uniforms:{field:{value:texture},body:{value:weather.shape}},transparent:true,depthWrite:false})
  const plume=new T.InstancedMesh(new T.PlaneGeometry(),mat,particles.length)
  plume.name='Caldera · ash'
  plume.frustumCulled=false
  // Do not let the sky's opaque depth put the entire cloud deck in front
  // of low billows. Reuse the atmospheric foreground pass and its depth.
  plume.layers.set(1)
  plume.renderOrder=-20
  plume.instanceMatrix.setUsage(T.DynamicDrawUsage)
  plume.setColorAt(0,new T.Color())
  plume.instanceColor!.setUsage(T.DynamicDrawUsage)
  group.add(plume)
  return (t:number,top:boolean,cam:T.Camera,quality:number,frustum:T.Frustum)=>{
    plume.visible=!top
    if(top)return
    const m=cam.matrixWorldInverse.elements
    const eye=cam.position
    const inside=weather.sample(eye).inside
    sorted.length=0
    for(const p of particles){
      if(!quality&&p.slot%2)continue
      const f=(p.offset+t*p.rate)%1
      // Emerge from below the lip; roll outward along the map's wind.
      const wind=f*f*(102+28*p.seed),eddy=(28+113*f)*Math.sin(8*f+19*p.seed)
      const x=p.x+windX*wind+eddy
      const z=p.z+windZ*wind-.64*eddy
      const y=p.height*.56+f*(1480+.29*p.height)
      const w=(325+f*(924+665*f))*(.94+.22*p.seed)
      const h=(350+f*772)*(1.1-.19*p.seed)
      volume.center.set(x,y,z);volume.radius=.5*Math.hypot(w,h)
      p.depth=-(m[2]*x+m[6]*y+m[10]*z+m[14])
      if(p.depth<.32*w||!frustum.intersectsSphere(volume))continue
      // A full ray march for every transparent fragment would multiply
      // the cost of the cloud pass. Sample the same field along the column.
      midpoint.lerpVectors(eye,volume.center,.56)
      const cloud=Math.max(inside,weather.sample(midpoint).inside,
         .63*weather.sample(volume.center).inside)
      const fade=(1-.91*cloud)*T.MathUtils.smoothstep(p.depth,.32*w,.86*w)*
        (1-T.MathUtils.smoothstep(p.depth,4200,11000))
      const opacity=T.MathUtils.smoothstep(f,0,.104)*(1-T.MathUtils.smoothstep(f,.26,1))
      if(opacity*fade<.012)continue
      p.matrix.makeScale(w,h,1).setPosition(x,y,z)
      p.color.setRGB(f,p.seed,opacity*fade*(quality?.70:.9))
      sorted.push(p)
    }
    sorted.sort((a,b)=>b.depth-a.depth)
    plume.count=sorted.length
    for(let n=0;n<sorted.length;n++){
      plume.setMatrixAt(n,sorted[n].matrix)
      plume.setColorAt(n,sorted[n].color)
    }
    plume.instanceMatrix.needsUpdate=true
    plume.instanceColor!.needsUpdate=true
  }
}
