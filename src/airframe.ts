import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {Missile} from './catalog.ts'
import {anchors,podMount} from './stage.ts'
import {fleet,type Airframe} from './fleet.ts'
import {sectionAt,wings} from './planform.ts'
import {livery,insignia,serial} from './livery.ts'

// Share one mesh per level of detail. Close-up markings are only visible
// in the hangar and on the few detached pieces, never on all eight in flight.
const props=new Map<boolean,T.Mesh>()
export function gameProp(detail=true){
  const cached=props.get(detail)
  if(cached)return cached
  const parts:T.BufferGeometry[]=[]
  function add(shape:T.BufferGeometry,color:number){
    const g=shape.index?shape.toNonIndexed():shape
    g.deleteAttribute('uv')
    const c=new T.Color(color),colors=[]
    for(let i=0;i<g.attributes.position.count;i++)colors.push(c.r,c.g,c.b)
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    parts.push(g)
  }
  const segment=(front:number,back:number,z:number,l:number,col:number)=>
    add(new T.CylinderGeometry(front,back,l,detail?20:12,1,true).rotateX(-Math.PI/2).translate(0,0,z),col)
  if(detail){
    add(new T.SphereGeometry(.057,16,5,0,Math.PI*2,0,Math.PI/2)
      .rotateX(-Math.PI/2).translate(0,0,-1.563),0x233344)
    segment(.057,.085,-1.494,.138,0x354351)
    segment(.086,.096,-1.412,.026,0xbac0bb)
    segment(.096,.127,-1.313,.172,0xd8d8cf)
    segment(.127,.137,-1.1835,.087,0x57616c)
  }else segment(.01,.137,-1.38,.48,0x536272)
  // Adjacent paint sections share an edge instead of nesting two nearly
  // coplanar tubes. Stripes stay stable as the camera pulls away.
  if(detail){
    let front=-1.14
    for(const [back,col] of [[-1.08,0xc1c6c5],[-1.051,0x313942],[-.982,0xe6e4da],[-.91,0xdea436],
      [-.89,0x835834],[-.33,0xdde1dc],[-.307,0x656d73],[.279,0xf2f1e9],[.303,0x889197],
      [.49,0xd5d9d8],[.56,0x414951],[.774,0xd8dedf],[1.14,0x929fa3],[1.17,0x252e3a],[1.26,0x56616d]]){
      segment(.137,.137,(front+back)*.5,back-front,col);front=back
    }
    for(const side of [-1,1]){
      add(new T.BoxGeometry(.026,.044,1.38).translate(side*.131,-.02,.085),0x7c888e)
      for(let i=0;i<4;i++)add(new T.BoxGeometry(.012,.015,.046).translate(side*.135,.038,-.252+i*.069),0x515960)
    }
  }else{
    segment(.137,.137,.06,2.4,0xd6d9d3)
    segment(.139,.139,-.97,.087,0xb77134)
  }
  segment(.137,.104,1.365,.21,0x434b58)
  segment(.105,.108,1.475,.01,0x99a1a7)
  if(detail){
    add(new T.RingGeometry(.082,.108,20).translate(0,0,1.48),0x808d97)
    segment(.067,.082,1.429,.102,0x2f3136)
  }
  add(new T.CircleGeometry(detail?.09:.108,16).translate(0,0,detail?1.408:1.48),0x141c25)
  // Four swept steering surfaces and four short canards. Keep the outline
  // identical under the wing, on the rack close-up and after separation.
  for(let j=0;j<4;j++){
    const fin=(span:number,root:number,tip:number,z:number,sweep:number,colour:number)=>{
      const g=new T.BoxGeometry(1,1,1),v=g.attributes.position
      for(let i=0;i<v.count;i++){
        const outer=v.getX(i)>0
        v.setXYZ(i,outer?span:.119,v.getY(i)*(outer?.012:.032),
          z+(outer?sweep:0)+v.getZ(i)*(outer?tip:root))
      }
      g.computeVertexNormals()
      // Clock the fins around the rail under the wing and preserve that pose in flight.
      add(g.rotateZ((j+.5)*Math.PI/2),colour)
    }
    fin(.412,.59,.225,.915,.20,0x697684)
    fin(.274,.266,.087,-.632,.104,0x8e9da5)
  }
  const prop=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.47}))
  props.set(detail,prop)
  return prop
}
const shapes:Record<Missile,[number,number]>={
  standard:[1,1],relay:[1.08,1.09],swift:[.86,.76],horizon:[.95,1.35],
  twin:[.85,.85],nova:[1.39,.94],comet:[1.36,1.22],pulse:[1.16,.87]
}
export const storeLength=(id:Missile)=>shapes[id][1]
export function storeSize(id:Missile){
  const [width,length]=shapes[id]
  return new T.Vector3(width,width,length)
}
export function gunPods(id:Airframe){
  const group=new T.Group()
  const parts:T.BufferGeometry[]=[]
  function add(g:T.BufferGeometry,color:number){
    const mesh=g.index?g.toNonIndexed():g
    mesh.deleteAttribute('uv')
    const tint=new T.Color(color),size=mesh.attributes.position.count
    const values=new T.BufferAttribute(new Float32Array(size*3),3)
    for(let j=0;j<size;j++)values.setXYZ(j,tint.r,tint.g,tint.b)
    mesh.setAttribute('color',values)
    parts.push(mesh)
  }
  add(new T.SphereGeometry(1,24,20).scale(.315,.32,1.87).translate(0,0,.24),0x687784)
  add(new T.BoxGeometry(.21,.35,1.4).translate(0,.25,.18),0x394753)
  for(const [z,r,w,c] of [[-.6,.291,.06,0x343f47],[-.53,.293,.05,0xb88242],[.8,.312,.046,0x3e4951],[1.12,.287,.065,0x50585f],[-1.52,.165,.33,0x373f44]]){
    add(new T.CylinderGeometry(r,r,w,24).rotateX(Math.PI/2).translate(0,0,z),c)
  }
  add(new T.CircleGeometry(.133,20).rotateY(Math.PI).translate(0,0,-1.7),0x151a1e)
  const geometry=mergeGeometries(parts),mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.51})
  for(const lane of [-1,-2]){
    const mesh=new T.Mesh(geometry,mat)
    mesh.position.copy(podMount(id,lane));mesh.receiveShadow=mesh.castShadow=true
    group.add(mesh)
  }
  group.visible=false
  return group
}
export function wingRow(id:Airframe='falcon',detail=false){
  const racks=anchors(id)
  const icon=gameProp(detail)
  const mesh=new T.InstancedMesh(icon.geometry,icon.material,racks.length)
  const m=new T.Matrix4()
  for(let i=0;i<racks.length;i++){
    const r=racks[i]
    mesh.setMatrixAt(racks.length-1-i,m.makeTranslation(r.x,r.y,r.z))
  }
  mesh.computeBoundingSphere()
  return mesh
}
export function tailBadges(team:number,fin:[number,number,number][],id:Airframe){
  const c=document.createElement('canvas');c.width=256;c.height=192
  const g=c.getContext('2d')!
  // Common serial on nose and fin. Artwork sits on the fixed fin panel;
  // lettering never reverses when seen from the other side.
  const {ice,signal}=livery(id,team)
  g.save();g.translate(62,36);g.scale(2.4,1.72)
  insignia(g,id,ice,signal,team);g.restore()
  g.fillStyle=ice
  g.font='bold 72px Arial';g.fillText(fleet[id].code,13,128)
  g.fillRect(17,139,176,3);g.font='bold 22px monospace'
  g.fillText((team>=2&&team<32?'AC':team===1?'04':'07')+'  /  '+serial(id,team),18,170)
  g.fillStyle=signal;g.fillRect(208,59,8,69);g.fillRect(222,79,8,49)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const material=new T.MeshStandardMaterial({map,transparent:true,opacity:.92,depthWrite:false,side:T.DoubleSide,roughness:.73})
  // Both sides share a single texture and batch. The opaque fin already
  // hides the opposite badge; a second transparency pass is unnecessary.
  material.forceSinglePass=true
  const geom=new T.BufferGeometry(),pts:number[]=[],uv:number[]=[],faces:number[]=[]
  const [a,b,d,e]=fin.map(p=>new T.Vector3(...p))
  for(const side of [-1,1])for(let i=0;i<=6;i++)for(let j=0;j<=8;j++){
    const k=pts.length/3,h=.326+.538*i/6,t=.074+.632*j/8
    const p=a.clone().lerp(e,t).lerp(b.clone().lerp(d,t),h)
    pts.push(side*(p.x-.048+(.107-h*.051)+.008),p.y,p.z);uv.push(side<0?j/8:1-j/8,i/6)
    if(i&&j)faces.push(k-10,k-9,k-1,k-1,k-9,k)
  }
  geom.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geom.setIndex(faces);geom.computeVertexNormals()
  return new T.Mesh(geom,material)
}

// Translucent wing vapour grows under load. Noise scrolls in local space,
// avoiding the billboard look when the pilot rolls or orbits the aircraft.
export function condensation(side:number,id:Airframe='falcon'){
  const g=new T.BufferGeometry()
  const points:number[]=[],uv:number[]=[],idx:number[]=[]
  for(let i=0;i<=12;i++)for(let j=0;j<=12;j++){
    const x=i/12,y=j/12
    const reach=wings[id].at(-1)![0]
    const [u,l,r,h]=sectionAt(id,1.61+x*(reach-1.74))
    const loft=(.27+.47*Math.sin(y*Math.PI))*(1.-.42*x)
    points.push(side*(u+y*.21),h+loft+y*.27,l-.26+y*(r-l+1.92))
    uv.push(x,y)
    const p=i*13+j
    if(i*j)idx.push(p,p-1,p-14,p,p-14,p-13)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(idx)
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const material=new T.ShaderMaterial({
    uniforms:{time:{value:0},intensity:{value:0},tint:{value:new T.Color(0xe0f1ff)}},transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:`varying vec2 v;uniform float time,intensity;
      void main(){
        v=uv;
        vec3 p=position;
        p.y+=intensity*(.31+.16*sin(uv.x*16.+uv.y*3.-time*7.))*sin(uv.y*3.14159);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float time,intensity;
      uniform vec3 tint;
      varying vec2 v;
      float hash(vec2 p){return fract(sin(dot(p,vec2(76.99,52.7)))*332.5);}
      float mist(vec2 v){
        vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
      void main(){
        vec2 p=vec2(v.x*8.+.37*sin(v.y*8.+time*4.),v.y*3.-time*4.8);
        float d=.62*mist(p)+.26*mist(p*2.6)+.12*mist(p*7.4);
        float e=smoothstep(0.,.21,v.x)*(1.-smoothstep(.55,1.,v.x));
        float f=smoothstep(.02,.26,v.y)*(1.-smoothstep(.27,1.,v.y));
        float alpha=smoothstep(.21,.87,d+f*e*.46+.18*intensity-.39)*e*f;
        gl_FragColor=vec4(tint,intensity*alpha*.75);
      }`
  })
  material.forceSinglePass=true
  return new T.Mesh(g,material)
}
