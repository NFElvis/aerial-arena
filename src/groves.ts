import * as T from 'three'
import {ground,landscapes,noise} from './terrain.ts'
import {creek} from './river.ts'
import {scatter} from './scatter.ts'

function crowns(){
  // Four different branching silhouettes share one cutout atlas. Bake
  // the clumps and the sky-facing leaf colour once, outside the frame loop.
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=192
  const c=canvas.getContext('2d')!
  let seed=3202
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let k=0;k<4;k++){
    const x=k*128+64
    c.strokeStyle='#4b5045';c.lineWidth=3
    c.beginPath();c.moveTo(x,192);c.lineTo(x-3,97);c.lineTo(x,23);c.stroke()
    const cone=k<2
    for(let j=0;j<98;j++){
      const t=j/98,y=153-t*136+rand()*13
      const r=cone?45*(1-t*.94):47*Math.sin(.55+2.4*t)
      const dx=(rand()*2-1)*r
      const hue=79+Math.floor(rand()*36)
      c.lineWidth=1.1;c.beginPath();c.moveTo(x,y-8);c.lineTo(x+dx,y);c.stroke()
      const light=(.48+.5*t)*(.81+.33*rand())*(1+.003*dx)
      for(let n=0;n<26;n++){
        const l=Math.round(44*light+rand()*12)
        c.fillStyle='hsl('+hue+' 23% '+l+'%)'
        c.beginPath()
        c.ellipse(x+dx+(rand()-.5)*17,y+rand()*14-9,1+rand()*5,1.4+rand()*5,rand()*2,0,Math.PI*2)
        c.fill()
      }
    }
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}
export function groves(root:T.Group,material:T.ShaderMaterial){
  const atlas=crowns()
  material.uniforms.leaves={value:atlas}
  const trees=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,42000)
  const pose=new T.Object3D(),color=new T.Color()
  let count=0,seed=35717
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  function plant(x:number,z:number){
    const y=ground(x,z,'pillars')
    if(y<2&&Math.abs(x-creek(z))<87)return
    if(y>2&&Math.abs(ground(x+3,z+3,'pillars')-y)>6)return
    const size=6+7*rnd()+7*noise(.014*x,.014*z)
    pose.position.set(x,y-1,z)
    pose.scale.set(size*(.55+.27*rnd()),size,1);pose.updateMatrix()
    trees.setMatrixAt(count,pose.matrix)
    trees.setColorAt(count++,color.setRGB(.3+rnd()*.34,.54+rnd()*.34,.37+rnd()*.31))
  }
  for(const p of landscapes.pillars){
    if(p[6]!==4||Math.hypot(p[0],p[1])>5000)continue
    for(let i=0;i<690&&count<20500;i++){
      const a=rnd()*6.28,r=i<196?.295*Math.sqrt(rnd()):i<497?.25+.49*rnd():.71+.28*rnd()
      plant(p[0]+Math.cos(a)*r*p[2],p[1]+Math.sin(a)*r*p[3])
    }
  }
  for(let k=0;k<900&&count<41800;k++){
    const z=-4010+8050*rnd(),x=creek(z)+(rnd()-.5)*2510
    for(let i=0;i<49&&count<42000;i++)plant(x+(rnd()-.5)*179,z+(rnd()-.5)*161)
  }
  trees.count=count;root.add(trees)
  const choose=scatter(trees,160,25)
  return {choose,dispose:()=>atlas.dispose()}
}

export const forestVertex=`
varying vec3 v,tint;
varying vec2 leaf;
uniform sampler2D shelf;
uniform vec3 sun;
void main(){
  vec3 base=instanceMatrix[3].xyz;
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec3 high=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 offset=cameraPosition-base;
  float l=length(offset);
  float top=smoothstep(.52,.93,abs(offset.y)/max(1.,l));
  vec3 axis=normalize(mix(vec3(offset.z,.0,-offset.x)/max(.01,length(offset.xz)),right,top));
  float height=instanceMatrix[1][1];
  v=base+axis*instanceMatrix[0][0]*position.x+vec3(0.,height*.48,0.);
  v+=mix(vec3(0.,1.,0.),high,top)*height*position.y;
  float id=fract(dot(base.xz,vec2(.1183,.314)));
  leaf=vec2((uv.x+floor(4.*id))*.25,uv.y);
  float shade=textureLod(shelf,base.xz/24000.+.5,0.).g;
  tint=instanceColor*mix(vec3(.126,.245,.30),vec3(1.09,1.,.65),shade);
  gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
}
`
export const forestPaint=`
uniform sampler2D leaves;
varying vec2 leaf;
varying vec3 tint;
void main(){
  vec4 crown=texture2D(leaves,leaf);
  if(crown.a<.4)discard;
  gl_FragColor=vec4(haze(tint*crown.rgb,v-cameraPosition),1.);
  #include <colorspace_fragment>
}
`
