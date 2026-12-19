import * as T from 'three'
import {guns,type Gun} from './catalog.ts'
import {rampLength} from './armament.ts'
import type {Plane} from './core.ts'
import type {Airframe} from './fleet.ts'
import {gunPort} from './gunMount.ts'
import {paintExtent} from './outerShape.ts'

type Point=[number,number,number]
type Profile=[z:number,r:number]
type FiringState=Pick<Plane,'gun'>&Partial<Pick<Plane,'heat'|'flash'|'spinUp'|'cd'|'shots'|'podShots'|'overheat'|'restTicks'>>
const tau=Math.PI*2,axle=.024
const steel=0x667079,lip=0x999c9c,oxide=0x474745,ceramic=0x24282c,soot=0x090c0e

// Fit the perimeter to the actual loft, including the short intake fillets.
// Index just the triangles under this panel once, outside the frame loop.
// All dimensions below are local to the port, with +Z pointing aft.
function shoulder(g:T.BufferGeometry,at:T.Vector3){
  const pos=g.attributes.position,idx=g.index!
  const sample:Array<(x:number,z:number)=>number>=[]
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
    const x0=pos.getX(a)-at.x,x1=pos.getX(b)-at.x,x2=pos.getX(c)-at.x
    if(Math.max(x0,x1,x2)<-.42||Math.min(x0,x1,x2)>.42)continue
    const z0=pos.getZ(a)-at.z,z1=pos.getZ(b)-at.z,z2=pos.getZ(c)-at.z
    if(Math.max(z0,z1,z2)<-.68||Math.min(z0,z1,z2)>1.36)continue
    const u=x1-x0,v=z1-z0,w=x2-x0,h=z2-z0,area=u*h-w*v
    if(Math.abs(area)<1e-8)continue
    const y=pos.getY(a)-at.y,dy=pos.getY(b)-at.y-y,dh=pos.getY(c)-at.y-y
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

// One indexed mesh for the whole installation. The two values in uv
// select a moving part and a luminous surface. Only the outer panels use
// the aircraft's paint atlas, in the same projection as the shoulder.
function build(id:Airframe,gun:Gun,detail:boolean,skin:ReturnType<typeof shoulder>){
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
  const paint=0xf4f5f6,offset=rotor?-axle:0
  const taper=id==='wisp'?.85:id==='raven'?.94:1.08
  // The floor of the blast trough rests on the skin. The shoulders rise
  // over the aperture, then flatten into a removable access panel.
  const rows=[
    [-.556,.039,.012,0],[-.47,.139,.046,.056],[-.32,.224,.062,.238],
    [-.18,.238,.084,.54],[-.082,.265,.091,.82],[-.012,.274,.093,1],
    [.074,.28,.093,1],[.196,.289,.099,.91],[.35,.298,.105,.69],
    [.53,.292,.104,.45],[.74,.266,.099,.23],[.94,.207,.090,.07],
    [1.088,.141,.072,.022],[1.16,.078,.032,0]
  ]
  const mouth=5
  const ridge=(x:number,z:number,rise:number)=>{
    const y=skin(x,z)
    return T.MathUtils.lerp(y+.012,Math.max(.068+x*.04,y+.018),rise)
  }
  const grain=(x:number,z:number,k:number)=>{
    const [,,w,rise]=rows[k],q=Math.min(1,Math.abs(x)/w)
    return ridge(x,z,rise)+(.003+.009*rise)*(1-q*q)
  }
  const floor=(x:number,z:number,rise:number)=>Math.max(skin(x,z)+(z<-.55?-.003:.013),-.064-.21*(1-rise))
  const edge=(s:number,k:number,t:number,alt=0):Point=>{
    const [d,b,w]=rows[k],x=s*T.MathUtils.lerp(w,b*taper,t)
    const z=d+t*(s<0?.075:-.049)*Math.sin(Math.PI*k/(rows.length-1))
    const y=skin(x,z),top=grain(s*w,d,k)
    // Blend outward, following the cross-slope without cutting below it.
    const a=T.MathUtils.smoothstep(t,0,.93)
    const h=Math.max(y+.009,T.MathUtils.lerp(top,y+.009,a))
    return [x,h+(t===1||k===rows.length-1||k===0?-.014:0)+alt,z]
  }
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
  for(const s of [-1,1]){
    const profile=detail?[0,.09,.26,.51,.76,.9,.972,1]:[0,.25,.63,.92,1]
    if(s<0)profile.reverse()
    strip(rows.map((_,k)=>profile.map(t=>edge(s,k,t))),paint,3)
    if(detail){
      strip(rows.slice(1,-1).map((_,k)=>[edge(s,k+1,.90,.002),edge(s,k+1,.923,.002)]),oxide)
      for(const k of [2,4,7,9,11]){
        const [x,y,z]=edge(s,k,.767,.004)
        const slope=(edge(s,k,.81)[1]-edge(s,k,.72)[1])/(edge(s,k,.81)[0]-edge(s,k,.72)[0])
        for(const [r,h,color] of [[.011,.001,oxide],[.0075,.003,lip]]){
          face(Array.from({length:8},(_,j)=>{
            const a=j*tau/8,dx=r*Math.cos(a)
            return [x+dx,y+slope*dx+h,z-r*Math.sin(a)]
          }),color)
        }
        face([[x-.002,y+.005,z-.005],[x-.002,y+.005,z+.005],[x+.002,y+.005,z+.005],[x+.002,y+.005,z-.005]],oxide)
      }
    }
  }

  const channel=rows.slice(0,mouth+1)
  const roof=(k:number,t:number,lift=0):Point=>{
    const [z,,w]=rows[k],x=t*w
    return [x,grain(x,z,k)+lift,z]
  }
  const cols=detail?[-1,-.72,-.39,0,.39,.72,1]:[-1,-.5,0,.5,1]
  strip(channel.map(([z,,w,rise])=>cols.map((t):Point=>{
    const x=t*w
    return [x,floor(x,z,rise),z]
  })),laser?steel:oxide)
  for(const s of [-1,1]){
    strip(channel.map(([z,,w,rise],k)=>[[s*w,floor(s*w,z,rise),z],edge(s,k,0)]),ceramic)
    strip(channel.map((_,k)=>[edge(s,k,s<0?.083:0,.001),edge(s,k,s<0?0:.083,.001)]),steel)
  }
  strip(rows.slice(mouth).map((_,i)=>cols.map(t=>roof(i+mouth,t))),paint,3)
  // Cut a real opening in the forward bulkhead. The rear wall, bore and
  // heat shield are separate depth layers even at a grazing angle.
  const [front,,width]=rows[mouth]
  for(let j=0;j<n;j++){
    const a=tau*j/n,c=Math.cos(a),s=Math.sin(a),r=Math.max(Math.abs(c),Math.abs(s))
    const x=width*c/r
    const y=T.MathUtils.lerp(floor(x,front,1),grain(x,front,mouth),(s/r+1)*.5)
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
    tube([[-.003,.041],[.001,.039]],0x284555)
    disc(.002,.039,0x142f47,n,0,0,4,2)
  }else{
    for(let i=0;i<(rotor?6:1);i++){
      const a=tau*i/6,x=offset*(1-Math.cos(a)),y=axle*Math.sin(a)
      const r=rotor?.0109:heavy?.037:.024,t=rotor?1:heavy?2:0
      const count=rotor?small:n
      tube([[.019,r*1.09],[.001,r],[-.002,r*.9]],steel,count,x,y,t)
      tube([[-.002,r*.9],[-.001,r*.65]],lip,count,x,y,t)
      tube([[-.001,r*.65],[.029,r*.65]],soot,count,x,y,t,1)
      disc(.029,r*.65,soot,count,x,y,t,1)
    }
    if(rotor)disc(.009,.010,steel,small,offset,0,1)
    if(detail&&!rotor)for(let i=0;i<10;i++){
      const a=tau*i/10
      disc(.005,.0036,ceramic,6,Math.cos(a)*(port-.009),Math.sin(a)*(port-.009))
    }
  }
  // Slotted cooling louvers have a raised trailing lip. Their locations
  // follow the curved crown, including the narrower light fighter.
  function deck(t:number,z:number,h:number):Point{
    const i=rows.findIndex(v=>v[0]>=z),lo=roof(i-1,t),hi=roof(i,t)
    const k=(z-lo[2])/(hi[2]-lo[2])
    return [T.MathUtils.lerp(lo[0],hi[0],k),T.MathUtils.lerp(lo[1],hi[1],k)+h,z]
  }
  const banks=laser?[[.13,3,.044,.74]]:rotor?[[.113,7,.038,.74],[.54,4,.049,.62]]:
    heavy?[[.12,4,.069,.78]]:[[.115,5,.052,.66]]
  for(const [from,count,gap,span] of banks)for(let i=0;i<count;i++){
    const fore=from+i*gap,rear=fore+gap*.47
    const ts=detail?[-span,-span*.5,0,span*.5,span]:[-span,0,span]
    if(detail&&!i){
      const cover=[from-.029,...Array.from({length:count},(_,k)=>from+k*gap),from+gap*count+.005]
      strip(cover.map(z=>cols.map(t=>deck(t*.926,z+t*.016,.003))),laser?0x606d78:0x686765)
      for(const sign of [-1,1]){
        const x=sign*.903
        strip(cover.map(z=>[deck(x-.009,z+x*.016,.004),deck(x+.009,z+x*.016,.004)]),ceramic)
      }
    }
    for(const [a,b,y,h,c] of [[fore,rear,.008,.009,soot],[rear,rear+gap*.2,.014,.006,lip]]){
      strip([ts.map(t=>deck(t,a+t*.016,y)),ts.map(t=>deck(t,b+t*.016,h))],c)
    }
  }
  if(detail){
    for(const k of [6,11]){
      strip([-.003,.003].map(dz=>cols.map(t=>deck(t,rows[k][0]+dz,.002))),oxide)
    }
    // A thin gunmetal rub plate runs down each edge of the blast channel.
    for(const side of [-1,1]){
      strip(channel.slice(1).map(([z,,w,rise])=>[.73,.97].map((t):Point=>{
        const x=side*w*t
        return [x,floor(x,z,rise)+.003,z]
      })),steel)
    }
  }
  if(detail&&!laser){
    // The recessed baffle breaks the long, otherwise blank blast trough.
    // All slot bottoms follow the sill, even on the highly cambered X-09.
    const sill=(x:number,z:number,h:number):Point=>{
      const k=rows.findIndex(v=>v[0]>=z),l=rows[k-1],r=rows[k]
      const rise=T.MathUtils.lerp(l[3],r[3],(z-l[0])/(r[0]-l[0]))
      return [x,floor(x,z,rise)+h,z]
    }
    for(const s of [-1,1])for(let i=0;i<(rotor?9:6);i++){
      const z=-.357+i*(rotor?.028:.044)
      const x=.014*s,w=(.042+.0026*i)*s
      face([sill(x,z,.006),sill(w,z+.007,.006),sill(w,z+.02,.006),sill(x,z+.013,.006)],soot)
    }
  }
  const openCount=indices.length
  if(id==='falcon'){
    // The low-observable airframe shutters the trough between bursts.
    // Store the cover last so that a replay seek only changes drawRange.
    strip(channel.map((_,k)=>cols.map(t=>roof(k,t,.003))),paint,3)
    for(const t of [-.98,.98])
      strip(channel.map((_,k)=>[roof(k,t,.005),roof(k,t*.935,.005)]),oxide)
    const cap=cols.map(t=>roof(0,t,.003))
    strip([cap,cap.map(([x,y,z])=>[x,y-.03,z])],oxide)
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(points,3))
  mesh.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  mesh.setAttribute('uv',new T.Float32BufferAttribute(tags,2))
  mesh.setIndex(indices);mesh.computeVertexNormals()
  return {mesh,openCount}
}

export class PrimaryWeapon extends T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>{
  private frame:Airframe
  private detailed:boolean
  private equipped?:Gun
  private surface!:ReturnType<typeof shoulder>
  private motion=new T.Vector3(1,0,0)
  private glow=new T.Vector2()
  private openCount=0
  inspect=false

  constructor(id:Airframe,detail:boolean){
    const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.62,roughness:.47,side:T.DoubleSide})
    super(new T.BufferGeometry(),mat)
    this.frame=id;this.detailed=detail
    this.position.copy(gunPort(id))
    this.visible=false
    this.castShadow=this.receiveShadow=true
    const {width,length,start}=paintExtent(id),p=this.position
    const uv=new T.Vector4(.5+p.x/width,1-(p.z-start-p.y*.09)/length,1/width,-1/length)
    mat.customProgramCacheKey=()=>'primary-weapon'
    mat.onBeforeCompile=shader=>{
      shader.uniforms.portUV={value:uv}
      shader.uniforms.motion={value:this.motion}
      shader.uniforms.emitter={value:this.glow}
      shader.vertexShader='uniform vec4 portUV; uniform vec3 motion; varying vec4 vPort;\n'+shader.vertexShader
        .replace('#include <uv_vertex>',`#include <uv_vertex>
          vMapUv=portUV.xy+portUV.zw*vec2(position.x,position.z-.09*position.y);`)
        .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
          mat2 rotor=mat2(motion.x,motion.y,-motion.y,motion.x);
          if(uv.x==1.)objectNormal.xy=rotor*objectNormal.xy;`)
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          vec2 pivot=vec2(-${axle},0.);
          if(uv.x==1.)transformed.xy=rotor*(transformed.xy-pivot)+pivot;
          if(uv.x==2.)transformed.z+=motion.z;
          vPort=vec4(transformed.xy,uv);`)
      shader.fragmentShader='uniform vec2 emitter; varying vec4 vPort;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          if(vPort.z>2.5&&vPort.z<3.5)diffuseColor*=texture2D(map,vMapUv);`)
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
  seat(geometry:T.BufferGeometry,map:T.Texture){
    this.material.map=map
    this.surface=shoulder(geometry,this.position)
  }

  // Sample recorded state, so a seek never leaves moving parts in the future.
  fit(a:FiringState,t:number,inside:boolean){
    this.visible=a.gun!=='pod'&&!inside
    if(a.gun==='pod')return
    if(this.equipped!==a.gun){
      const {mesh,openCount}=build(this.frame,a.gun,this.detailed,this.surface)
      this.geometry.dispose()
      this.geometry=mesh;this.openCount=openCount
      this.equipped=a.gun
    }
    const cd=a.cd??0,flash=(a.flash??0)/3,heat=(a.heat??0)/100
    const fraction=(t*60+1e-6)%1
    const beat=guns.stream.beat+((a.spinUp??0)<rampLength?1:0)
    const phase=cd?1-Math.min(1,(cd-fraction)/beat):0
    const turn=((a.shots??0)-(a.podShots??0)+phase)*tau/6
    const kick=Math.max(0,1-Math.abs(guns.heavy.beat-1-cd-fraction)/4)
    this.motion.set(Math.cos(turn),Math.sin(turn),.010*kick)
    this.glow.set(.16*heat**3+.61*flash,a.overheat?.03:.2+.8*flash)
    if(this.frame==='falcon'){
      const open=this.inspect||cd>0||flash>0||a.gun==='stream'&&!!a.spinUp||
        a.gun==='laser'&&(a.restTicks??120)<8&&!!a.shots
      this.geometry.setDrawRange(0,open?this.openCount:Infinity)
    }
  }
}
