import * as T from 'three'
import {talus} from './talus.ts'
import {groves} from './groves.ts'
import {scatter} from './scatter.ts'
import {buildings,districts} from './regions.ts'
import {landscapes,hill,noise} from './terrain.ts'
import type {Arena} from './catalog.ts'

type Clock={value:number}
const blockVS=`
varying vec3 p,n,q;
varying float code;
void main(){
  p=(instanceMatrix*vec4(position,1.)).xyz;
  q=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  code=instanceColor.r;
  n=normal;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const towerFS=`
varying vec3 p,n,q;
varying float code;
uniform float tm;
uniform float overhead;
float rand(vec2 u){
 vec3 v=fract(u.xyx*vec3(.1031,.1030,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
void main(){
  float distanceToEye=overhead>.5?1670.:length(cameraPosition-p);
  float side=abs(n.x)>.5?q.z:q.x;
  float crown=2.*(p.y-q.y);
  float level=p.y/(4.+mod(code,3.));
  vec2 grid=vec2(side/3.8,level);
  float seed=rand(floor(grid)+floor((p.xz-q.xz)/8.));
  float band=rand(vec2(floor(level),crown));
  float fade=1.-smoothstep(.42,1.83,max(fwidth(grid.x),fwidth(grid.y)));
  vec3 neon=code<2.?vec3(.07,.78,1.5):code<4.?vec3(1.,.39,.08):code<6.?vec3(.3,.54,1.7):vec3(1.4,.14,.37);
  vec3 glass=mix(vec3(.004,.008,.022),vec3(.033,.07,.13),.5+.5*n.z);
  glass*=.47+.51*abs(n.x)+.62*smoothstep(0.,350.,p.y);
  vec3 col=glass;
  if(n.y>.8){
    vec2 r=abs(q.xz);
    col=glass*1.4+vec3(.007,.015,.024);
    float roof=step(max(r.x,r.y),17.)*step(1.,abs(mod(q.x,6.)-3.));
    col*=1.-roof*.51;
    if(length(q.xz)<1.9&&p.y>205.)col=vec3(1.9,.018,.007)*(.55+.45*sin(tm*5.+code));
  }else{
    vec2 uv=abs(fract(grid)-.5);
    float pane=(1.-smoothstep(.24,.34,uv.y))*(1.-smoothstep(.31,.47,uv.x));
    float activePane=step(.70,seed*.72+band*.43);
    vec3 interior=mix(vec3(.47,.8,1.3),vec3(1.55,.85,.33),step(.56,band*.33+seed*.41+code*.046));
    col+=interior*(.13+.57*band)*mix(.068,pane*activePane,fade);
    col*=.6+.4*smoothstep(.05,.12,abs(fract(level*.125)-.5));
    col+=neon*.14*exp(-abs(crown-p.y)*.22);
    col+=neon*.82*(1.-smoothstep(1.4,3.1,crown-p.y))*step(60.,crown);
    if(code==3.||code==6.)col+=neon*.65*(1.-smoothstep(1.,2.7,abs(side)));
    if(code==2.||code==5.)col+=vec3(.91,.39,.065)*.45*(1.-smoothstep(.2,.53,abs(mod(side+1.,18.)-9.)));
  }
  col=mix(col,vec3(.069,.094,.191),1.-exp(-distanceToEye*.000116));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`

const quayFS=`
varying vec3 p,n,q;
void main(){
 vec2 road=abs(mod(p.xz,148.)-74.);
 float dist=min(road.x,road.y);
 float grain=fract(sin(dot(floor(p.xz/8.),vec2(11.1,71.21)))*1248.13);
 vec3 col=mix(vec3(.013,.03,.051),vec3(.081,.095,.118),grain*.83);
 col=mix(vec3(.012,.018,.031),col,smoothstep(7.,11.,dist));
 float lights=step(.56,fract((road.x+road.y)*.043));
 col+=vec3(1.,.35,.068)*(.17+.68*lights)*exp(-.53*abs(dist-8.));
 col+=vec3(.066,.12,.21)*(1.-exp(-length(p-cameraPosition)*.000089));
 if(n.y<.5)col=vec3(.19,.17,.135);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
}`
function skyline(group:T.Group,clock:Clock,overhead:Clock){
  const cube=new T.BoxGeometry()
  const box=(shader:string,count:number)=>{
    const material=new T.ShaderMaterial({uniforms:{tm:clock,overhead},vertexShader:blockVS,fragmentShader:shader})
    const mesh=new T.InstancedMesh(cube,material,count)
    group.add(mesh)
    return mesh
  }
  const blocks=box(towerFS,buildings.length),piers=box(quayFS,districts.length)
  const matrix=new T.Matrix4(),color=new T.Color()
  function place(mesh:T.InstancedMesh,id:number,x:number,z:number,w:number,d:number,h:number,k:number){
    mesh.setMatrixAt(id,matrix.makeScale(w,h,d).setPosition(x,h/2,z))
    mesh.setColorAt(id,color.setRGB(k,0,0))
  }
  buildings.forEach((b,i)=>place(blocks,i,b.x,b.z,b.w,b.d,b.h,b.kind))
  districts.forEach((b,i)=>place(piers,i,b.x,b.z,b.w,b.d,8,0))
}

// A single scene group per course. Remove its instances and buffers on a
// switch, retaining the aircraft, renderer, sky and shared cloud texture.
export function scenery(map:Arena,scene:T.Scene,clock:Clock,overhead:Clock,texture:T.Texture,stones:()=>T.ShaderMaterial,forest:()=>T.ShaderMaterial){
  const root=new T.Group()
  scene.add(root)
  if(map==='city')skyline(root,clock,overhead)
  const smoke:T.Sprite[]=[]
  const trees=map==='pillars'?groves(root,forest()):undefined
  if(map==='caldera'){
    for(const island of landscapes[map].filter(i=>i[6]===3)){
      for(let j=0;j<15;j++){
        const mat=new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,color:j<3?0xff7c36:0x4b3840})
        const s=new T.Sprite(mat)
        s.position.set(island[0],island[4]*.84,island[1])
        s.userData.x=island[0];s.userData.y=s.position.y
        smoke.push(s);root.add(s)
      }
    }
  }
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
      for(let i=0;i<smoke.length;i++){
        const s=smoke[i],f=(i%15/15+t*.053)%1
        s.visible=!top
        s.position.x=s.userData.x+f*f*670+53*Math.sin(i*4.12+t*.25)
        s.position.y=s.userData.y+f*1310-125
        s.scale.set(350+f*1480,370+f*750,1)
        s.material.opacity=.71*(1-f)*Math.min(1,f*12)
        s.material.color.setHex(f<.135?0xc86037:0x4d4146)
      }
    },
    dispose(){
      trees?.dispose()
      scene.remove(root)
      root.traverse(o=>{
        if(o instanceof T.InstancedMesh){o.geometry.dispose();o.dispose();o.material.dispose()}
        if(o instanceof T.Sprite)o.material.dispose()
      })
    }
  }
}
