import * as T from 'three'
import {harbourHeight} from './ground.ts'
import {roof} from './blocks.ts'
import {lanes} from './streets.ts'
import {scatter} from '../scatter.ts'
import type {SurfaceUniforms,Select} from '../realismSettlement.ts'

export function roads(draw:(x:number,z:number,u:number,v:number,width:number,index:number)=>void){
  const raw=atob(lanes),v=(i:number)=>raw.charCodeAt(i)
  const signed=(i:number)=>(((v(i)|v(i+1)<<8)<<16)>>16)/4
  for(let j=0;j<raw.length;j+=9)
    draw(signed(j),signed(j+2),signed(j+4),signed(j+6),v(j+8)*.25,j/9)
}

// A small wire of moving lights follows real street segments. Camera and
// replay use the same clock; no traffic particles or per-frame CPU copies.
const lightVS=`
attribute vec4 route;
varying vec4 local;
varying float fade;
void main(){
  local=route;
  vec3 delta=position-cameraPosition;
  fade=1.-smoothstep(1960.,4580.,length(delta));
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`
const lightFS=`
varying vec4 local;
varying float fade;
uniform float tm;
void main(){
  vec2 footprint=clamp(fwidth(local.xy),vec2(.06),vec2(14.));
  float side=sign(local.y),u=abs(local.y),h=local.z,seed=local.w;
  float lane=abs(u-h*.48);
  float strip=1.-smoothstep(.09,.38+footprint.y,abs(u-h*.79));
  float median=1.-smoothstep(.0,.24+.73*footprint.y,u);
  float dashed=1.-smoothstep(3.3,4.2,abs(mod(local.x,11.)-5.5));
  float len=47.+49.*seed;
  float station=local.x*side+87.*seed-tm*(8.2+4.9*seed);
  float path=mod(station,len)-.5*len;
  float shoulder=1.-smoothstep(.43,1.28+footprint.y,lane);
  float bulb=1.-smoothstep(.18,1.19+footprint.x,abs(path));
  float back=1.-smoothstep(.2,1.12+footprint.x,abs(path+4.32));
  float blur=exp(-.081*path*path-.22*lane*lane);
  float amount=min(1.,4.8/(footprint.y*footprint.x));
  vec3 paint=vec3(.062,.054,.039)*strip+vec3(.093,.06,.028)*median*dashed;
  vec3 traffic=vec3(.86,.914,1.14)*bulb+vec3(1.31,.103,.043)*back;
  vec3 col=paint*min(1.,.92/footprint.y)+amount*(.22*blur*vec3(.69,.47,.26)+.74*traffic*shoulder);
  gl_FragColor=vec4(col,fade);
  #include <colorspace_fragment>
}`

const plantVS=`
varying vec3 tint;
uniform float radius;
uniform vec3 sun;
void main(){
  float d=distance(cameraPosition,instanceMatrix[3].xyz);
  float level=1.-smoothstep(.77*radius,radius,d);
  vec3 n=normalize(normal);
  vec3 local=position;
  local*=.88+.13*sin(4.8*local.x+6.2*local.z+instanceColor.r*250.);
  local.y=(local.y+1.26)*level-1.26;
  vec3 p=(instanceMatrix*vec4(local,1.)).xyz;
  tint=instanceColor*(vec3(.28,.46,.75)+vec3(1.01,.61,.37)*max(.0,dot(sun,n)));
  tint=mix(tint,vec3(.068,.102,.172),smoothstep(0.,6430.,d));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const plantFS=`
varying vec3 tint;
void main(){
  gl_FragColor=vec4(tint,1.);
  #include <colorspace_fragment>
}`

export function promenade(group:T.Group,u:SurfaceUniforms):Select{
  const vertices:number[]=[],coord:number[]=[],faces:number[]=[]
  const shrubs:number[][]=[]
  let seed=418
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  function canopy(x:number,z:number){
    const y=harbourHeight(x,z)
    if(y<3.9||y>126||roof(x,z,3))return
    shrubs.push([x,y,z,2.3+1.82*r(),1.56+.546*r(),r()])
  }

  roads((x,z,u,v,width,index)=>{
    const length=Math.hypot(u-x,v-z)
    if(length<7||Math.abs(x)>3800||Math.abs(z)>4270)return
    const c=(u-x)/length,s=(v-z)/length,phase=(index*.61803398875)%1
    const h=width*.5
    const mid=harbourHeight((x+u)*.5,(z+v)*.5)
    if(mid<2.8)return
    // Street lamps shrink to the baked ribbon beyond 4.5 km. Keep
    // contour lights coherent by using the projected world coordinate.
    if(width>9||length>95||mid>38){
      const n=Math.max(1,Math.ceil(length/(mid>16?20:47)))
      let prev=-1
      for(let j=0;j<=n;j++){
        const offset=length*j/n
        const ax=x+c*offset,az=z+s*offset
        const height=harbourHeight(ax,az)
        if(height<2.87){prev=-1;continue}
        const start=vertices.length/3
        for(const d of [-h,h]){
          const X=ax-s*d,Z=az+c*d,H=harbourHeight(X,Z)
          vertices.push(X,H+.54,Z)
          coord.push(offset+d*.02,d,h,phase)
        }
        if(prev>=0)faces.push(prev,start,prev+1,prev+1,start,start+1)
        prev=start
      }
    }
    if(r()<.53)return
    for(let at=12;at<length;at+=17+r()*22){
      const edge=(h+6+10*r())*(r()<.5?1:-1)
      const a=x+at*c-edge*s,b=z+at*s+edge*c
      canopy(a,b)
      if(r()<.72)canopy(a+7.2*c,b+7.2*s)
    }
  })
  // Park and waterfront plantings connect the sterile podium aprons
  // to the surrounding streets. All canopies stay under the 5 m margin.
  for(let i=0;i<1370;i++){
    const x=r()*3700-1970,z=r()*4870-2130
    const y=harbourHeight(x,z)
    if(y<3.8||y>136)continue
    for(let j=0;j<4;j++)canopy(x+r()*35,z+r()*35)
  }
  // Reclaimed quays have two planted walks, set back from the
  // illuminated seawall. Keep the immediate foreground of the clock free.
  for(let x=-2145;x<1800;x+=12)for(let z=-2040;z<2460;z+=12){
    const y=harbourHeight(x,z)
    if(y<3.9||y>6.1||r()<.31)continue
    const nearSea=(radius:number)=>harbourHeight(x+radius,z)<0||harbourHeight(x-radius,z)<0||
      harbourHeight(x,z+radius)<0||harbourHeight(x,z-radius)<0
    if(!nearSea(44)||nearSea(12))continue
    canopy(x+r()*2,z+r()*3)
    if(r()<.53)canopy(x+5,z+4)
  }
  for(const x of [-273,-225])for(let z=-172;z<=166;z+=8){
    if(z>48&&z<84||z> -21&&z<4)continue
    canopy(x+r()*.9,z)
  }
  const roadsGeo=new T.BufferGeometry()
  roadsGeo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  roadsGeo.setAttribute('route',new T.Float32BufferAttribute(coord,4))
  roadsGeo.setIndex(faces)
  const light=new T.Mesh(roadsGeo,new T.ShaderMaterial({
    uniforms:{tm:u.tm},vertexShader:lightVS,fragmentShader:lightFS,
    transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,blending:T.AdditiveBlending
  }))
  light.name='维港车流'
  group.add(light)
  const radius={value:0}
  const bushes=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.ShaderMaterial({
    vertexShader:plantVS,fragmentShader:plantFS,uniforms:{sun:u.sun,radius}
  }),shrubs.length)
  bushes.name='维港滨水绿植'
  const matrix=new T.Matrix4(),tint=new T.Color()
  shrubs.forEach(([x,y,z,w,h,k],i)=>{
    bushes.setMatrixAt(i,matrix.makeScale(w,h,w*(.68+.31*k)).setPosition(x,y+h*.67,z))
    bushes.setColorAt(i,tint.setRGB(.024+.035*k,.039+.061*k,.017+.027*k))
  })
  group.add(bushes)
  const select=scatter(bushes,230,7)
  return (eye,frustum,top,quality)=>{
    radius.value=top?0:[780,1340,1980][quality]
    select(eye,frustum,radius.value)
    light.visible=!top&&quality>0&&eye.y<4580
  }
}
