import * as T from 'three'
import type {Arena} from './catalog.ts'
import {buildings} from './regions.ts'
import {districtLighting} from './realismCity.ts'
import {crownLights,frontage,sculptTop} from './harbourCrown.ts'
import {sun} from './weather.ts'

// Horizontal wave vectors in radians/metre, followed by angular speed and
// amplitude. The same components position floating markers and the water.
export const waves=[
  [.101,.058,.99,.315],[-.087,.184,1.38,.207],[.301,.172,1.83,.121],[-.228,.437,2.19,.071]
]
export function waveLevel(x:number,z:number,t:number){
  let level=0
  for(const [u,v,w,a] of waves)level+=Math.sin(u*x+v*z-t*w)*a
  return level
}
export function seaGrid(quality:number){
  // Sparse outer rings reach the horizon. Continuous wave coordinates are in
  // world space, so travelling across the mesh never scrolls the ocean.
  const cells=[48,84,120][quality],grid=new T.PlaneGeometry(2,2,cells,cells).rotateX(-Math.PI/2)
  const stretch=(q:number)=>q*(88+290*q*q+1220*q**8+40000*q**24)
  const p=grid.attributes.position
  for(let i=0;i<p.count;i++)p.setXYZ(i,stretch(p.getX(i)),0,stretch(p.getZ(i)))
  return grid
}

// Periodic sum of directional wave slopes. Linear mipmapping attenuates
// unresolved frequencies at grazing incidence instead of sparkling at random.
export function chopField(n=256){
  if(!Number.isInteger(n)||n<16||(n&(n-1)))throw new RangeError('Wave tile size must be a power of two >= 16')
  const pixels=new Uint8Array(n*n*4)
  const slopes=new Float32Array(n*n*3),sine=Float32Array.from({length:n},(_,i)=>Math.sin(i*2*Math.PI/n))
  for(let k=0;k<62;k++){
    const az=.62+Math.sin(k*42.78)*(.56+.012*k),r=3*Math.pow(n/8,k/62)
    const u=Math.round(Math.cos(az)*r),v=Math.round(Math.sin(az)*r)
    const gain=.62/(.9+k*.028)
    for(let j=0,i=0;j<n;j++)for(let x=0;x<n;x++,i+=3){
      const a=(u*x+v*j+k*k*37+k*11)&(n-1)
      const slope=sine[(a+n/4)&(n-1)]*gain
      slopes[i]+=slope*u/r;slopes[i+1]+=slope*v/r;slopes[i+2]+=sine[a]*gain
    }
  }
  for(let i=0;i<n*n;i++){
    for(let k=0;k<3;k++)pixels[i*4+k]=Math.round(127.5+127.5*Math.tanh(.19*slopes[i*3+k]))
    pixels[i*4+3]=255
  }
  const tex=new T.DataTexture(pixels,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}
export const seaVertex=`
uniform float tm,seaScale;
varying vec3 v;
varying vec2 slope;
void main(){
 v=(modelMatrix*vec4(position,1.)).xyz;
 slope=vec2(0.);
 if(seaScale>0.){
   float fade=(1.-smoothstep(115.,460.,length(position.xz)))*seaScale;
   if(fade>0.){
     vec4 kx=vec4(${waves.map(w=>w[0])}),kz=vec4(${waves.map(w=>w[1])});
     vec4 angle=kx*v.x+kz*v.z-tm*vec4(${waves.map(w=>w[2])});
     vec4 amp=vec4(${waves.map(w=>w[3])})*fade;
     vec4 gradient=cos(angle)*amp;
     slope=vec2(dot(gradient,kx),dot(gradient,kz));
     v.y=dot(amp,sin(angle));
   }
 }
 gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
}`

// One cheap, mirrored draw of distant topography supplies moving silhouettes
// even when the hills above the waterline are outside the field of view.
export class CoastReflection {
  private scene=new T.Scene()
  private target=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter})
  private uniform={sun:{value:sun},dark:{value:new T.Color()},bright:{value:new T.Color()},fog:{value:new T.Color()}}
  private mesh=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
    side:T.BackSide,uniforms:this.uniform,
    vertexShader:`
      varying vec3 light;
      uniform vec3 sun,dark,bright,fog;
      void main(){
        vec3 p=position;
        float dist=length(p-cameraPosition);
        float slope=max(.0,dot(normal,sun));
        light=mix(dark,bright,slope*.72+.17*max(normal.y,0.));
        light=mix(light,fog,1.-exp(-dist*.000122));
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,-p.y,p.z,1.);
      }`,
    fragmentShader:`varying vec3 light;
      void main(){gl_FragColor=vec4(light,1.);}`
  }))
  private clear=new T.Color()
  private city?:T.InstancedMesh<T.BoxGeometry,T.ShaderMaterial>
  uniforms={
    mirror:{value:this.target.texture},mirrorWeight:{value:0},viewSize:{value:new T.Vector2()}
  }
  constructor(){
    this.mesh.frustumCulled=false
    this.scene.add(this.mesh)
  }
  change(map:Arena,bases:T.PlaneGeometry[]){
    this.mesh.geometry.dispose()
    const g=this.mesh.geometry=new T.BufferGeometry()
    if(this.city){
      this.scene.remove(this.city);this.city.material.dispose();this.city.geometry.dispose()
      this.city.dispose();this.city=undefined
    }
    if(map==='canyon'||map==='pillars')return
    const pos:number[]=[],norm:number[]=[],ix:number[]=[]
    for(const tile of bases){
      const n=tile.parameters.widthSegments,step=n>=130?6:5
      const count=Math.ceil(n/step)+1
      const p=tile.attributes.position,a=tile.attributes.normal
      for(let y=0;y<count;y++)for(let x=0;x<count;x++){
        const k=Math.min(n,y*step)*(n+1)+Math.min(n,x*step),o=pos.length/3
        pos.push(p.getX(k),p.getY(k),p.getZ(k));norm.push(a.getX(k),a.getY(k),a.getZ(k))
        if(x&&y&&Math.max(pos[3*o+1],pos[3*(o-count)+1],pos[3*(o-1)+1],pos[3*(o-count-1)+1])>=0)
          ix.push(o-count-1,o-1,o-count,o-1,o,o-count)
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setIndex(ix)
    const colors={coast:[0x142a34,0x53724d,0xacc9de],fjord:[0x293c5c,0x91beda,0x87adcd],
      city:[0x080e1c,0x14243f,0x5a6596],pillars:[0x0d2921,0x62755a,0x9cb8b9],caldera:[0x221b25,0x6b4343,0xa86457]}[map]
    this.uniform.dark.value.setHex(colors[0]);this.uniform.bright.value.setHex(colors[1]);this.uniform.fog.value.setHex(colors[2])
    if(map==='city'){
      const box=new T.InstancedMesh(new T.BoxGeometry(),new T.ShaderMaterial({
        side:T.BackSide,
        vertexShader:`varying vec3 p,q;flat varying vec3 tower,span;
        void main(){
          vec3 code=instanceColor,local=position;
          span=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
          ${sculptTop}
          p=(instanceMatrix*vec4(local,1.)).xyz;tower=instanceColor;
          q=local*span;
          gl_Position=projectionMatrix*viewMatrix*vec4(p.x,-p.y,p.z,1.);
        }`,
        fragmentShader:districtLighting+crownLights+`varying vec3 p,q;flat varying vec3 tower,span;
        void main(){
          vec3 lights=mix(vec3(.13,.43,.84),vec3(1.11,.47,.14),step(.47,tower.y));
          float roof=tower.z-p.y;
          vec3 band=districtLight(p.x,tower.x,tower.z)*(1.-smoothstep(1.,13.,abs(roof-4.)));
          if(tower.x==2.||tower.y<=.18)band=vec3(0.);
          float lit=smoothstep(.28,.79,fract(sin(dot(floor(p.xz*.124),vec2(7.1,22.5))+floor(p.y*.116))*55.2));
          bool east=abs(q.x/span.x)>abs(q.z/span.z);
          float side=east?q.z:q.x,width=east?span.z:span.x;
          vec2 footprint=max(vec2(.21),fwidth(vec2(side,p.y)));
          if(tower.x>=7.)band=harbourTrim(tower.x,tower.z,p.y,side,width,footprint);
          gl_FragColor=vec4(vec3(.004,.013,.031)+lights*lit*.44+band*.85,1.);
        }`
      }),buildings.length)
      const matrix=new T.Matrix4(),tint=new T.Color()
      buildings.forEach((b,i)=>{
        box.setMatrixAt(i,matrix.makeScale(b.w,b.h,b.d).setPosition(b.x,b.h/2,b.z))
        box.setColorAt(i,tint.setRGB(frontage(b),((i+1)*.6180339887)%1,b.h))
      })
      this.city=box;box.frustumCulled=false;this.scene.add(box)
    }
  }
  draw(renderer:T.WebGLRenderer,cam:T.Camera,map:Arena,quality:number,top:boolean){
    const {x:w,y:h}=renderer.getDrawingBufferSize(this.uniforms.viewSize.value)
    const weight=top||map==='canyon'||map==='pillars'||quality===0?0:1-T.MathUtils.smoothstep(cam.position.y,195,730)
    this.uniforms.mirrorWeight.value=weight
    if(!weight)return
    const factor=Math.min(.5,Math.sqrt((quality===2?176000:74000)/(w*h)))
    this.target.setSize(Math.max(1,Math.round(w*factor)),Math.max(1,Math.round(h*factor)))
    const alpha=renderer.getClearAlpha(),previous=renderer.getRenderTarget()
    renderer.getClearColor(this.clear);renderer.setClearColor(0x000000,0)
    renderer.setRenderTarget(this.target)
    try{renderer.render(this.scene,cam)}
    finally{renderer.setRenderTarget(previous);renderer.setClearColor(this.clear,alpha)}
  }
}

// Small channel markers provide scale without changing the course's collider.
// Their float and pitch use exactly the same phases as the ocean vertices.
export const channelMarks=[
  [-410,1940,63],[-350,1650,66],[-163,1340,49],[38,1030,61],[206,716,53],
  [277,381,55],[288,41,63],[135,-304,71],[-49,-679,57],[-227,-1003,62],
  [-314,-1350,75],[-333,-1847,76],[-256,-2290,91]
].flatMap(([x,z,half])=>[-1,1].map(side=>[x+half*side,z,side]))

export function channel(scene:T.Object3D){
  const shape=[[0,-.85],[1.1,-.50],[1.36,-.04],[1.25,.58],[.69,.85],
    [.45,1.95],[.47,2.45],[.22,2.48],[.22,3.28],[.33,3.36],[.26,3.73],[0,3.8]]
  const g=new T.LatheGeometry(shape.map(([r,h])=>new T.Vector2(r,h)),10)
  const mat=new T.ShaderMaterial({
    uniforms:{sun:{value:sun},time:{value:0}},
    vertexShader:`
      varying float height,bright,side;
      uniform vec3 sun;
      void main(){
        vec4 p=instanceMatrix*vec4(position,1.);
        bright=max(.0,dot(mat3(instanceMatrix)*normal,sun));
        height=position.y;
        side=instanceColor.r;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying float height,bright,side;
      uniform float time;
      void main(){
        vec3 base=mix(vec3(.008,.33,.17),vec3(.88,.047,.006),side);
        vec3 trim=mix(base,vec3(.86,.84,.76),step(1.18,height)*step(height,1.81));
        vec3 col=trim*(.41+bright*1.41);
        if(height>3.3)col=base+.56*pow(max(.0,cos(time*2.54+side)),9.);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.InstancedMesh(g,mat,channelMarks.length),p=new T.Object3D()
  channelMarks.forEach((mark,i)=>mesh.setColorAt(i,new T.Color().setRGB(mark[2]>0?1:0,0,0)))
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  return (time:number,cam:T.Camera,scale:number)=>{
    mesh.visible=scale>.01
    if(!mesh.visible)return
    mat.uniforms.time.value=time
    let count=0
    for(const [x,z,side] of channelMarks){
      if((x-cam.position.x)**2+(z-cam.position.z)**2>1650**2)continue
      const h=waveLevel(x,z,time)
      p.position.set(x,h*scale,z)
      p.rotation.set((h-waveLevel(x,z+1,time))*scale,0,(waveLevel(x+1,z,time)-h)*scale)
      p.updateMatrix()
      mesh.setMatrixAt(count,p.matrix)
      mesh.instanceColor!.setX(count++,side>0?1:0)
    }
    mesh.count=count
    mesh.visible=!!count
    if(!count)return
    mesh.instanceMatrix.needsUpdate=true
    mesh.instanceColor!.needsUpdate=true
  }
}
