import * as T from 'three'
import {scatter} from './scatter.ts'
import {distribute,fieldWidth,fieldHeight,limits,stream,valleyAtlas,type RockArena} from './realismRockDistribution.ts'

// Eight original alpha masks with baked crown lighting. Canopies have their
// own major limbs, secondary twigs and clusters; no repeating conical mesh.
// Greyscale stores linear exposure, not an sRGB leaf colour.
function foliage(dry:boolean){
  const w=192,h=240,sheet=document.createElement('canvas')
  sheet.width=w*4;sheet.height=h*2
  const ctx=sheet.getContext('2d')!,rnd=stream(dry?2313:9399)
  function grey(light:number){
    const v=Math.round(Math.min(255,Math.max(7,light)))
    return 'rgb('+v+','+v+','+v+')'
  }
  for(let kind=0;kind<8;kind++){
    ctx.save()
    ctx.translate(w*(kind%4),h*Math.floor(kind/4))
    ctx.beginPath();ctx.rect(4,5,w-8,h-7);ctx.clip()
    const pine=!dry&&(kind===1||kind===4)
    const bent=!dry&&(kind===3||kind===6)
    const lean=(rnd()-.5)*(bent?64:29)
    const mid=(t:number)=>96+lean*t+3.5*Math.sin(8*t+kind)
    if(!dry){
      ctx.strokeStyle='#4e433c';ctx.lineCap='round'
      for(let k=0;k<15;k++){
        const t=k/15
        ctx.lineWidth=5.9-t*5
        ctx.beginPath();ctx.moveTo(mid(t),238-201*t)
        ctx.lineTo(mid(t+.067),238-201*(t+.067));ctx.stroke()
      }
    }
    const amount=dry?74:98
    for(let k=0;k<amount;k++){
      const t=(k+rnd())/amount
      const offset=2*rnd()-1
      const shape=dry?(kind%3===0?.79+.14*Math.sin(t*8):kind%3===1?.58+.41*t:.75+.23*Math.cos(t*7)):1
      const span=(pine?76*(1.-t*.97):67*Math.sin(.35+2.68*t))*shape
      const x=(dry?96+lean*t:mid(t))+offset*span
      const y=dry?190-154*t+35*rnd()+(kind===3?37*offset:0):196-172*t+(bent?19:7)*rnd()
      ctx.strokeStyle=dry?'#513721':'#423a2b'
      ctx.lineWidth=dry?.83+rnd()*2.27:1.02+(1.-t)*.95
      ctx.beginPath()
      if(dry)ctx.moveTo(91+rnd()*11,238)
      else ctx.moveTo(mid(t),y+(pine?-6:15))
      ctx.quadraticCurveTo((x+96)*.5,y+17,x,y)
      ctx.stroke()
      const brightness=(.36+.63*t)*(.74+.42*rnd())*(.95+.17*offset)
      const radius=dry?(kind%2?7:12)+10*rnd():10+8*rnd()
      for(let j=0;j<(dry?(kind%2?12:20):32);j++){
        const angle=6.283*rnd(),size=Math.sqrt(rnd())
        const dx=Math.cos(angle)*size,dy=Math.sin(angle)*size
        const light=brightness*(183-74*dy+46*dx+rnd()*48)
        ctx.fillStyle=grey(light)
        ctx.beginPath()
        const needle=dry&&(kind===3||kind===7)
        ctx.ellipse(x+radius*dx,y+radius*dy*(bent?.57:1),needle?1.5:1.8+4.9*rnd(),
          needle?6+10*rnd():1.15+3.65*rnd(),needle?.78*offset:pine?.71*offset:rnd()*3,0,6.284)
        ctx.fill()
      }
    }
    ctx.restore()
  }
  const tex=new T.CanvasTexture(sheet)
  return tex
}

const treeVertex=`
uniform float rangeLimit;
uniform sampler2D shelf;
varying vec3 v,leafTone;
varying vec2 leafUV;
void main(){
  vec3 base=instanceMatrix[3].xyz;
  vec3 eye=cameraPosition-base;
  float distanceToEye=length(eye);
  // Fade hillside roots before their parent height field changes grid.
  float end=base.y>1.?rangeLimit*.76:rangeLimit;
  float fade=1.-smoothstep(.77*end,end,distanceToEye);
  float tilt=smoothstep(.64,.965,abs(eye.y)/max(distanceToEye,.001));
  vec3 screenUp=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 up=normalize(mix(vec3(0.,1.,0.),screenUp,tilt));
  vec3 right=normalize(cross(up,eye));
  float width=instanceMatrix[0][0];
  float height=instanceMatrix[1][1];
  v=base+fade*(vec3(0.,height*.423,0.)+position.x*width*right+position.y*height*up);
  float kind=floor(instanceMatrix[2][2]);
  leafUV=(uv+vec2(mod(kind,4.),1.-floor(kind*.25)))*vec2(.25,.5);
  float shade=textureLod(shelf,base.xz/24000.+.5,0.).g;
  leafTone=instanceColor*mix(vec3(.49,.67,.82),vec3(1.48,1.19,.82),shade);
  gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
}`
const treePaint=`
uniform sampler2D crown;
varying vec3 leafTone;
varying vec2 leafUV;
void main(){
  vec4 texel=texture2D(crown,leafUV);
  if(texel.a<.28)discard;
  vec3 col=leafTone*texel.rgb;
  gl_FragColor=vec4(haze(col,v-cameraPosition),smoothstep(.25,.66,texel.a));
  #include <colorspace_fragment>
}`

// Eroded cap and slanted shoulders. Each instance varies in width, depth,
// rise, weathering, roll and yaw; vertical faces are deliberately faceted.
function fragments(){
  const sides=7,coords:number[]=[],triangles:number[]=[]
  const rnd=stream(146),polar=Array.from({length:sides},(_,i)=>
    ({angle:(i+.07+.31*rnd())*Math.PI*2/sides,radius:.77+.33*rnd()}))
  for(let ring=0;ring<3;ring++){
    for(const {angle,radius} of polar){
      const r=radius*([1,.87,.56][ring]+.19*rnd())
      const x=r*Math.cos(angle)+ring*.078,z=r*Math.sin(angle)-ring*.052
      coords.push(x,[-.48,.55,.894][ring]+.17*rnd()+x*.092,z)
    }
  }
  coords.push(.18,.995,-.1)
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides
    for(let t=0;t<2;t++){
      const a=i+t*sides,b=j+t*sides
      triangles.push(a,a+sides,b,b,a+sides,b+sides)
    }
    triangles.push(i+2*sides,3*sides,j+2*sides)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  g.setIndex(triangles)
  const faceted=g.toNonIndexed()
  g.dispose();faceted.computeVertexNormals()
  return faceted
}
const fragmentVertex=`
uniform float rangeLimit;
varying vec3 v,tone,norm;
varying float rise;
void main(){
  vec3 base=instanceMatrix[3].xyz;
  float fade=1.-smoothstep(.74*rangeLimit,rangeLimit,length(cameraPosition-base));
  mat3 R=mat3(instanceMatrix);
  vec3 scale2=vec3(dot(R[0],R[0]),dot(R[1],R[1]),dot(R[2],R[2]));
  norm=normalize(R*(normal/max(scale2,vec3(.001))));
  // Preserve matching vertices on adjacent faces while breaking up the cap
  // and the apparent silhouette independently for each fragment.
  float k=fract(dot(base.xz,vec2(.4159,.1327)));
  vec3 chip=position;
  chip.x+=.53*position.y*(k-.54);
  chip.z+=.32*position.x*(k-.49);
  chip.y*=.8+.39*k+.17*sin(2.4*position.z+11.*k);
  v=base+R*chip*fade;
  tone=instanceColor;
  rise=position.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
}`
const fragmentPaint=`
uniform sampler2D screeTex;
varying vec3 tone,norm;
varying float rise;
void main(){
  vec3 N=normalize(norm*.45+normalize(cross(dFdx(v),dFdy(v))));
  vec2 p=(v.xz+v.y*vec2(.54,.93))/4.7;
  float tint=dot(texture2D(screeTex,p).rgb,vec3(.23,.65,.12));
  float vis=texture2D(shelf,v.xz/24000.+.5).g;
  vec3 light=vec3(.36,.406,.53)+vec3(1.77,1.5,1.03)*max(0.,dot(N,sun))*vis;
  vec3 col=tone*light*(.56+.44*smoothstep(.03,.84,rise))*clamp(.33+4.86*tint,.34,1.82);
  gl_FragColor=vec4(haze(col*shadows(),v-cameraPosition),1.);
  #include <colorspace_fragment>
}`

// An atlas texel is larger than a nearby tuft. Add one cheap, soft
// directional footprint for objects on the flat channel bed only. No blend
// at distance and no z-fighting decals laid over the steep walls.
const printVertex=`
uniform vec3 sun;
uniform sampler2D shelf;
varying vec2 pos;
varying float reach,opacity;
void main(){
  vec3 base=instanceMatrix[3].xyz;
  vec2 axis=-normalize(sun.xz);
  vec2 radial=vec2(axis.y,-axis.x);
  float width=instanceMatrix[0][0];
  float height=instanceMatrix[1][1];
  reach=height*length(sun.xz)/max(sun.y,.01)/width;
  pos=vec2(position.x*1.28,(position.y+.5)*(1.28+reach)-.64);
  vec2 point=base.xz+(radial*pos.x+axis*pos.y)*width;
  float vis=textureLod(shelf,base.xz/24000.+.5,0.).g;
  opacity=(.24+.48*vis)*(1.-smoothstep(137.,491.,length(base-cameraPosition)));
  gl_Position=projectionMatrix*viewMatrix*vec4(point.x,.045,point.y,1.);
}`
const printPaint=`
varying vec2 pos;
varying float reach,opacity;
void main(){
  vec2 d=vec2(pos.x,pos.y-clamp(pos.y,0.,reach*.9));
  float shade=1.-smoothstep(.14,.52,length(d));
  float root=1.-smoothstep(.076,.615,length(pos));
  gl_FragColor=vec4(.024,.013,.01,opacity*max(root,shade*.77));
  #include <colorspace_fragment>
}`

export function rockScatter(map:RockArena,scene:T.Scene,common:string,uniforms:Record<string,T.IUniform>){
  const dry=map==='canyon',max=limits[map]
  const {pixels,stamp}=valleyAtlas(map)
  const field=new T.DataTexture(pixels,fieldWidth,fieldHeight,dry?T.RedFormat:T.RGFormat)
  field.generateMipmaps=true;field.minFilter=T.LinearMipmapLinearFilter;field.magFilter=T.LinearFilter
  field.needsUpdate=true
  const crown=foliage(dry)
  const forestRange={value:1650},gritRange={value:1050}
  const forest=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    uniforms:{...uniforms,crown:{value:crown},rangeLimit:forestRange},
    vertexShader:treeVertex,fragmentShader:common+treePaint,side:T.DoubleSide,alphaToCoverage:true
  }),max.plants)
  const debris=new T.InstancedMesh(fragments(),new T.ShaderMaterial({
    uniforms:{...uniforms,rangeLimit:gritRange},vertexShader:fragmentVertex,fragmentShader:common+fragmentPaint
  }),max.rocks)
  const prints=dry?new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    uniforms,vertexShader:printVertex,fragmentShader:printPaint,
    side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    forceSinglePass:true
  }),max.rocks+max.plants):undefined
  const pose=new T.Object3D(),matrix=new T.Matrix4(),tint=new T.Color(),rnd=stream(dry?632:680)
  let rocks=0,plants=0,shadows=0
  const ochre=new T.Color(dry?0xa86c42:0x978264)
  const dark=new T.Color(dry?0x724231:0x514d41)
  const olive=new T.Color(dry?0x56522c:0x355035)
  const honey=new T.Color(dry?0xcbad62:0x819755)
  distribute(map,(x,y,z,width,height,style,t)=>{
    pose.position.set(x,y-height*.061,z)
    pose.scale.set(width,height,width*(.47+.54*rnd()))
    pose.rotation.set(.118*(rnd()-.5),style*6.28,.13*(rnd()-.5));pose.updateMatrix()
    debris.setMatrixAt(rocks,pose.matrix)
    debris.setColorAt(rocks++,tint.copy(dark).lerp(ochre,t).multiplyScalar(.82+.39*rnd()))
    stamp(x,z,2*width,height,.86)
    if(prints&&y<.1&&height>.29)prints.setMatrixAt(shadows++,matrix.makeScale(1.81*width,height,1).setPosition(x,0,z))
  },(x,y,z,width,height,style,t)=>{
    matrix.makeScale(width,height,style+.5).setPosition(x,y,z)
    forest.setMatrixAt(plants,matrix)
    forest.setColorAt(plants++,tint.copy(olive).lerp(honey,t*t).multiplyScalar(.88+.36*rnd()))
    if(y<185)stamp(x,z,width,height,dry?.55:.79)
    if(prints&&y<.1)prints.setMatrixAt(shadows++,matrix)
  })
  forest.count=plants;debris.count=rocks
  const chooseForest=scatter(forest,142,25),chooseGrit=scatter(debris,94,18)
  scene.add(forest,debris)
  if(prints){prints.count=shadows;scene.add(prints)}
  const choosePrints=prints&&scatter(prints,109,12)
  // Beyond these distances fragments are smaller than a pixel. The baked
  // footprint and mineral textures continue instead of submitting a full fan.
  const forestLOD=dry?[485,784,1080]:[658,1080,1790]
  const gritLOD=dry?[353,620,872]:[228,366,511]
  return {
    field,
    update(top:boolean,cam:T.Camera,quality:number,frustum:T.Frustum){
      forestRange.value=forestLOD[quality]
      gritRange.value=gritLOD[quality]
      chooseForest(cam.position,frustum,top?0:forestRange.value)
      chooseGrit(cam.position,frustum,top?0:gritRange.value)
      choosePrints?.(cam.position,frustum,top||quality===0?0:495)
    },
    dispose(){
      scene.remove(forest,debris)
      forest.geometry.dispose();forest.material.dispose();forest.dispose()
      debris.geometry.dispose();debris.material.dispose();debris.dispose()
      if(prints){scene.remove(prints);prints.geometry.dispose();prints.material.dispose();prints.dispose()}
      field.dispose();crown.dispose()
    }
  }
}
