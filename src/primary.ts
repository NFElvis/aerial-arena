import * as T from 'three'
import {guns,type Gun} from './catalog.ts'
import {isE5} from './e5/revision.ts'
import {isE8} from './e8/revision.ts'
import {isE6,guns as latest} from './e6/weapons.ts'
import {cadence} from './e5/weapons.ts'
import {rampLength} from './armament.ts'
import type {Plane} from './core.ts'
import type {Airframe} from './fleet.ts'
import {gunPort} from './gunMount.ts'
import {continuous} from './beam.ts'

type Point=[number,number,number]
type Profile=[z:number,r:number]
type FiringState=Pick<Plane,'gun'>&Partial<Pick<Plane,'heat'|'flash'|'spinUp'|'cd'|'shots'|'podShots'|'overheat'|'restTicks'>>
const tau=Math.PI*2,axle=.024
const steel=0x667079,lip=0x999c9c,oxide=0x474745,ceramic=0x24282c,soot=0x090c0e

// Fit the perimeter to the actual loft, including the short intake fillets.
// Index just the triangles under this panel once, outside the frame loop.
// All dimensions below are local to the port, with +Z pointing aft.
function shoulder(g:T.BufferGeometry,at:T.Vector3){
  const pos=g.attributes.position,idx=g.index!,side=Math.sign(at.y)
  const sample:Array<(x:number,z:number)=>number>=[]
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
    const x0=pos.getX(a)-at.x,x1=pos.getX(b)-at.x,x2=pos.getX(c)-at.x
    if(Math.max(x0,x1,x2)<-.18||Math.min(x0,x1,x2)>.18)continue
    const z0=pos.getZ(a)-at.z,z1=pos.getZ(b)-at.z,z2=pos.getZ(c)-at.z
    if(Math.max(z0,z1,z2)<-.43||Math.min(z0,z1,z2)>.38)continue
    const u=x1-x0,v=z1-z0,w=x2-x0,h=z2-z0,area=u*h-w*v
    if(Math.abs(area)<1e-8)continue
    const y=side*(pos.getY(a)-at.y),dy=side*(pos.getY(b)-pos.getY(a)),dh=side*(pos.getY(c)-pos.getY(a))
    sample.push((x,z)=>{
      const s=((x-x0)*h-(z-z0)*w)/area,t=((z-z0)*u-(x-x0)*v)/area
      return s<-.00001||t<-.00001||s+t>1.00001?-1:y+dy*s+dh*t
    })
  }
  return (x:number,z:number)=>{
    let top=-1
    for(const f of sample)top=Math.max(top,f(x,z))
    return top
  }
}

// The closed door is a seam on the airframe itself. Its normals, paint,
// weathering, roughness, shadows and damage are those of the existing skin.
// The chamber is visible only in the clipped opening during a recorded burst.
export const portSkin=`
#ifndef CONTROL_SKIN
  vec3 coaming=panelPoint-portCentre.xyz;
  if(abs(coaming.x)<.172 && abs(coaming.z+.047)<.435 &&
     abs(coaming.y)<.21 && panelPoint.y*portCentre.w>.14){
    vec2 q=abs(vec2(coaming.x,coaming.z+.061));
    float line=max(max(q.x-.112,q.y-.312),q.x+q.y-.386);
    if(portOpen>.5&&line<-.001)discard;
    float aa=max(fwidth(line),.00035);
    float groove=1.-smoothstep(.0007,.0017+aa,abs(line));
    float rim=1.-smoothstep(.0005,.0012+aa,abs(line-.0037));
    float stud=length(q-vec2(.096,.253));
    float lock=1.-smoothstep(.002,.005+aa,stud);
    float hatch=1.-smoothstep(.001,.0027+aa,abs(line-.016));
    float scale=min(1.,.005/aa);
    diffuseColor.rgb*=1.+(.16*rim-.63*groove-.44*lock-.13*hatch)*scale;
  }
#endif`

// One indexed mesh for the exposed thermal lining, blast channel and bore.
// The shape and ground clearance come from the merged airframe itself.
function build(gun:Gun,detail:boolean,skin:ReturnType<typeof shoulder>,aligned:boolean){
  const points:number[]=[],indices:number[]=[],colours:number[]=[],tags:number[]=[]
  const n=detail?32:12,small=detail?14:6
  const tint=new T.Color()
  const vert=(p:Point,colour:number,part=0,light=0)=>{
    points.push(...p);tint.setHex(colour)
    colours.push(tint.r,tint.g,tint.b);tags.push(part,light)
  }
  function face(path:Point[],colour:number,part=0,light=0){
    const start=points.length/3
    for(const p of path)vert(p,colour,part,light)
    for(let j=2;j<path.length;j++)indices.push(start,start+j-1,start+j)
  }
  function bridge(start:number,count:number){
    for(let j=0;j<count;j++){
      const a=start+j,b=start+(j+1)%count
      indices.push(a,b,a+count,b,b+count,a+count)
    }
  }
  function tube(rows:Profile[],colour:number,count=n,x=0,y=0,part=0,light=0){
    for(const [k,[z,r]] of rows.entries()){
      const start=points.length/3
      for(let j=0;j<count;j++){
        const a=tau*j/count
        vert([x+Math.cos(a)*r,y+Math.sin(a)*r,z],colour,part,light)
      }
      if(k)bridge(start-count,count)
    }
  }
  function disc(z:number,r:number,colour:number,count=n,x=0,y=0,part=0,light=0){
    face(Array.from({length:count},(_,j)=>[x+r*Math.cos(tau*j/count),y-r*Math.sin(tau*j/count),z]),colour,part,light)
  }

  const rotor=gun==='stream',laser=gun==='laser',heavy=gun==='heavy'
  const port=rotor?.052:heavy?.054:laser?.054:.043
  // A slim, chamfered channel inside the outline used by portSkin. The
  // metal sill overlaps the opening slightly, so it seals on steep chines.
  const offset=rotor?-axle:0
  const rows=[[-.381,.067],[-.337,.116],[-.255,.116],[-.168,.116],[-.087,.116],
    [-.012,.116],[.042,.116],[.094,.116],[.152,.116],[.206,.116],[.258,.066]]
  const mouth=5
  function strip(cross:Point[][],color:number,tag=0){
    for(const [j,row] of cross.entries()){
      const start=points.length/3
      for(const p of row)vert(p,color,tag)
      if(!j)continue
      for(let i=1;i<row.length;i++){
        const a=start+i-1,b=a-row.length
        indices.push(b,a,b+1,a,a+1,b+1)
      }
    }
  }
  const cols=detail?[-1,-.78,-.47,0,.47,.78,1]:[-1,-.5,0,.5,1]
  const channel=rows.slice(0,mouth+1)
  const floor=(x:number,z:number)=>T.MathUtils.lerp(skin(x,z)+.002,-.078,T.MathUtils.smoothstep(z,-.383,-.148))
  const deck=(t:number,z:number,h=0):Point=>{
    const w=z<-.337?.067+.049*T.MathUtils.smoothstep(z,-.381,-.337):
      z>.206?.116-.05*T.MathUtils.smoothstep(z,.206,.258):.116
    const x=w*t
    const rise=(1-T.MathUtils.smoothstep(z,.012,.255))*T.MathUtils.smoothstep(z,-.35,-.01)
    const crown=.069-.027*t*t
    return [x,T.MathUtils.lerp(skin(x,z)+.003,crown,rise)+h,z]
  }
  const throat=(k:number,t:number):Point=>{
    const [z,w]=rows[k],x=t*w
    return [x,floor(x,z),z]
  }
  const plate=0x454b51
  strip(channel.map((_,k)=>cols.map(t=>throat(k,t))),ceramic)
  for(const s of [-1,1]){
    // Two short rails and a dark interior lining. The outer edge follows
    // the contours in both axes, including the underside intake panels.
    strip(channel.map(([z],k)=>[throat(k,s*.82),deck(s*.82,z)]),0x24282a)
    strip(rows.map(([z])=>[deck(s*.82,z),deck(s*.94,z,.002)]),steel)
    strip(rows.map(([z,w])=>[deck(s*.94,z,.002),[s*w,skin(s*w,z)+.003,z]]),oxide)
    strip(rows.map(([z,w])=>[[s*w,skin(s*w,z)+.003,z],[s*w,skin(s*w,z)-.02,z]]),ceramic)
  }
  strip(rows.slice(mouth).map(([z])=>cols.map(t=>deck(.82*t,z))),plate)
  for(const k of [0,rows.length-1]){
    const [z]=rows[k]
    strip([cols.map(t=>deck(t,z)),cols.map(t=>deck(t,z,-.027))],ceramic)
  }
  const front=rows[mouth][0],width=.116*.82
  for(let j=0;j<n;j++){
    const a=tau*j/n,c=Math.cos(a),s=Math.sin(a),r=Math.max(Math.abs(c),Math.abs(s))
    const x=width*c/r
    const y=T.MathUtils.lerp(floor(x,front),deck(x/.116,front)[1],(s/r+1)*.5)
    vert([x,y,front],steel)
  }
  for(let j=0;j<n;j++){
    const a=tau*j/n
    vert([offset+(port+.01)*Math.cos(a),(port+.01)*Math.sin(a),-.021],oxide)
  }
  bridge(points.length/3-2*n,n)
  tube([[-.021,port+.01],[-.026,port+.004],[-.022,port]],lip,n,offset)
  tube([[-.022,port],[.041,port*.98]],ceramic,n,offset)
  disc(.042,port,soot,n,offset)
  if(laser){
    tube([[-.018,.051],[-.014,.043],[-.004,.041]],steel)
    tube([[-.003,.041],[aligned?0:.001,.039]],0x284555)
    disc(aligned?0:.002,.039,0x142f47,n,0,0,4,2)
  }else{
    for(let i=0;i<(rotor?6:1);i++){
      const a=tau*i/6,x=offset*(1-Math.cos(a)),y=axle*Math.sin(a)
      const r=rotor?.0109:heavy?.037:.024,t=rotor?1:heavy?2:0
      const count=rotor?small:n
      // Local z=0 is the launch plane, including the firing bore of
      // the six-barrel rotor. The liner and breech extend aft (+Z).
      const front=aligned?0:-.002
      tube([[.019,r*1.09],[front+.003,r],[front,r*.9]],steel,count,x,y,t)
      tube([[front,r*.9],[front+.001,r*.65]],lip,count,x,y,t)
      tube([[front+.001,r*.65],[.029,r*.65]],soot,count,x,y,t,1)
      disc(.029,r*.65,soot,count,x,y,t,1)
    }
    if(rotor)disc(.009,.010,steel,small,offset,0,1)
    if(detail&&!rotor)for(let i=0;i<10;i++){
      const a=tau*i/10
      disc(.005,.0036,ceramic,6,Math.cos(a)*(port-.009),Math.sin(a)*(port-.009))
    }
  }
  const slots=laser?2:rotor?6:heavy?3:4
  const span=laser?.45:rotor?.65:.54
  for(let j=0;j<slots;j++){
    const z=.033+j*.139/slots
    const line=(a:number,h:number)=>cols.map(t=>deck(t*span,z+a+t*.006,h))
    strip([line(0,.002),line(.011,.003)],soot)
    strip([line(.01,.0045),line(.015,.002)],lip)
  }
  if(detail)for(const s of [-1,1]){
    for(const k of [2,4,6,8]){
      const [z]=rows[k],u=s*.89
      face(Array.from({length:8},(_,j)=>deck(u+.032*Math.cos(j*tau/8),z+.004*Math.sin(j*tau/8),.003)),ceramic)
    }
    for(let j=0;j<(rotor?7:4);j++){
      const z=-.285+j*(rotor?.03:.046)
      const nick=(x:number,t:number):Point=>[s*x,floor(s*x,t)+.002,t]
      face([nick(.024,z),nick(.073,z+.013),nick(.073,z+.021),nick(.024,z+.009)],steel)
    }
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(points,3))
  mesh.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  mesh.setAttribute('uv',new T.Float32BufferAttribute(tags,2))
  mesh.setIndex(indices);mesh.computeVertexNormals()
  return mesh
}

export class PrimaryWeapon extends T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>{
  readonly centre:T.Vector4
  readonly gate={value:0}
  private detailed:boolean
  private equipped?:Gun
  private aligned=false
  private surface!:ReturnType<typeof shoulder>
  private motion=new T.Vector3(1,0,0)
  private glow=new T.Vector2()
  inspect=false

  constructor(id:Airframe,detail:boolean){
    const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.62,roughness:.47,side:T.DoubleSide})
    super(new T.BufferGeometry(),mat)
    this.detailed=detail
    this.position.copy(gunPort(id))
    const p=this.position
    this.scale.y=Math.sign(p.y)
    this.centre=new T.Vector4(p.x,p.y,p.z,this.scale.y)
    this.visible=false
    this.castShadow=this.receiveShadow=true
    mat.customProgramCacheKey=()=>'primary-weapon'
    mat.onBeforeCompile=shader=>{
      shader.uniforms.motion={value:this.motion}
      shader.uniforms.emitter={value:this.glow}
      shader.vertexShader='uniform vec3 motion; varying vec4 vPort;\n'+shader.vertexShader
        .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
          mat2 rotor=mat2(motion.x,motion.y,-motion.y,motion.x);
          if(uv.x==1.)objectNormal.xy=rotor*objectNormal.xy;`)
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          vec2 pivot=vec2(-${axle},0.);
          if(uv.x==1.)transformed.xy=rotor*(transformed.xy-pivot)+pivot;
          if(uv.x==2.)transformed.z+=motion.z;
          vPort=vec4(transformed.xy,uv);`)
      shader.fragmentShader='uniform vec2 emitter; varying vec4 vPort;\n'+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          if(vPort.z>3.5)roughnessFactor=.115;
          else if(vPort.z>2.5)roughnessFactor=.71;`)
        .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          if(vPort.z>2.5)metalnessFactor=.27;`)
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          if(vPort.w>1.5){
            vec2 p=vPort.xy/.039;
            float r=length(p),rim=1.-smoothstep(.0,.075,abs(r-.84));
            float focus=exp(-5.*r*r);
            float glint=exp(-85.*dot(p-vec2(-.31,.43),p-vec2(-.31,.43)));
            totalEmissiveRadiance+=(vec3(.02,.58,.87)*(.09+.72*focus+.48*rim)
              +vec3(1.,1.58,1.74)*glint+vec3(.72,1.,1.)*focus)*emitter.y;
          }else if(vPort.w>.5){
            float strand=1.-smoothstep(.013,.032,length(vPort.xy));
            totalEmissiveRadiance+=vec3(1.,.245,.043)*emitter.x*(.12+.88*strand);
          }`)
    }
  }
  seat(geometry:T.BufferGeometry){
    const first=this.surface,next=shoulder(geometry,this.position)
    this.surface=first?(x,z)=>Math.max(first(x,z),next(x,z)):next
  }

  // Sample recorded state, so a seek never leaves moving parts in the future.
  fit(a:FiringState,t:number,inside:boolean){
    const cd=a.cd??0,flash=(a.flash??0)/3,heat=(a.heat??0)/100
    this.visible=a.gun!=='pod'&&!inside&&(this.inspect||cd>0||flash>0||
      a.gun==='stream'&&!!a.spinUp||a.gun==='laser'&&(a.restTicks??120)<8&&!!a.shots)
    this.gate.value=this.visible?1:0
    if(!this.visible)return
    const aligned=isE8(a)
    if(this.equipped!==a.gun||this.aligned!==aligned){
      this.geometry.dispose()
      this.geometry=build(a.gun,this.detailed,this.surface,aligned)
      this.equipped=a.gun;this.aligned=aligned
    }
    const fraction=(t*60+1e-6)%1
    // Each integer sector puts one tube exactly on the fixed firing
    // station. Hold the indexed sector throughout the firing sample;
    // rotate over the remaining interval. Pod shots never turn the drum.
    const beat=guns.stream.beat+((a.spinUp??0)<rampLength&&!(aligned&&a.overheat)?1:0)
    const phase=!cd?0:aligned?Math.max(0,1-(cd-fraction)/(beat-1)):1-Math.min(1,(cd-fraction)/beat)
    const turn=((a.shots??0)-(a.podShots??0)+phase)*tau/6
    const interval=isE6(a)?latest.heavy.beat:isE5(a)?cadence.heavy:guns.heavy.beat
    const kick=aligned&&cd===interval?0:Math.max(0,1-Math.abs(interval-1-cd-fraction)/4)
    this.motion.set(Math.cos(turn),Math.sin(turn),.010*kick)
    this.glow.set(.16*heat**3+.61*flash,a.overheat?.03:continuous(a)&&flash?1:.2+.8*flash)
  }
}
