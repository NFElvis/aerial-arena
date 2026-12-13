import {Radiance,reflectionInputs,enamelLight,canopyLight} from './radiance.ts'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {type Plane,clamp} from './core.ts'
import {condensation,tailBadge,wingRow,gunPods,storeSize} from './airframe.ts'
import {missiles} from './catalog.ts'
import {anchors,racks} from './stage.ts'
import {fleet,type Airframe} from './fleet.ts'
import {fins,sectionAt} from './planform.ts'
import {makeVariant} from './variants.ts'
import {canopy,inlet,wingSkin,loft,placards,type Builder} from './sculpt.ts'
import {ControlRig,empennage,type Surface,type Deflection} from './surfaces.ts'
import {DistantHull} from './distant.ts'
import {finish} from './finish.ts'
import {exhaust,vapour} from './airflow.ts'

type Pt=[number,number,number]
const TAU=Math.PI*2
export function haloMap(){
  const c=document.createElement('canvas');c.width=c.height=128
  const g=c.getContext('2d')!,grad=g.createRadialGradient(64,64,0,64,64,64)
  for (const [r,a] of [[0,1],[.1,.93],[.24,.52],[.5,.19],[.7,.06],[1,0]])
    grad.addColorStop(r,'rgba(255,255,255,'+a+')')
  g.fillStyle=grad;g.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}
export class Jet extends T.Group {
  glows:T.Sprite[]=[]
  plumes:ReturnType<typeof exhaust>[]=[]
  lamps:T.Sprite[]=[]
  pods:T.Group
  stores:ReturnType<typeof wingRow>
  mist:ReturnType<typeof condensation>[]=[]
  private airframe=new T.Group()
  private distant:T.Mesh
  readonly controls:ControlRig
  private wear=new T.Vector4(0,0,0,0)
  hotRing:T.MeshBasicMaterial
  hotCenter:T.MeshBasicMaterial
  readonly model:Airframe
  constructor(team:number,glow:T.Texture,id:Airframe='falcon',light=new Radiance()){
    super()
    this.model=id
    this.stores=wingRow(id)
    const spec=fleet[id]
    this.pods=gunPods(id)
    this.add(this.airframe)
    this.airframe.add(this.stores,this.pods)
    const controls:Surface[]=[],proxy=new DistantHull()
    const pieces=new Map<T.Material,T.BufferGeometry[]>()
    const mat=(color:number,metalness=.56,roughness=.37)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
    const atlas=finish(team,id)
    const paint=mat(0xffffff,.7,1),lower=mat(0xd3dcdf,.56,1)
    const fittings=mat(0xffffff,1,1)
    fittings.vertexColors=true
    for(const m of [paint,lower]){
      m.map=atlas.map;m.bumpMap=m.roughnessMap=m.metalnessMap=atlas.surface;m.bumpScale=.0165
      m.envMapIntensity=.90
    }
    const silver=mat(0xa4a9ab,.76,.328), edge=mat(0x566169,.48,.52), black=mat(0x222a32,.23,.61),titanium=mat(0x6c7073,.83,.344)
    // The mesh is merged in aircraft space, so the stain stays on the
    // corresponding panel during a roll and disappears on replay rewind.
    const accent=mat(team?0x973944:0xb55e37,.16,.61)
    const wear=this.wear
    for(const material of [paint,lower,fittings]){
      material.customProgramCacheKey=()=>material===fittings?'hardware':'enamel'
      material.onBeforeCompile=shader=>{
        // Batch painted trim, cockpit, small fasteners and heat-treated
        // metal together. Untextured fittings store roughness/metal in uv.
        if(material===fittings){
          shader.vertexShader='varying vec2 finishPair;\n'+shader.vertexShader.replace('#include <uv_vertex>',
            '#include <uv_vertex>\nfinishPair=uv;')
          shader.fragmentShader='varying vec2 finishPair;\n'+shader.fragmentShader
            .replace('#include <roughnessmap_fragment>','float roughnessFactor=finishPair.x;')
            .replace('#include <metalnessmap_fragment>','float metalnessFactor=finishPair.y;')
        }
        Object.assign(shader.uniforms,light.uniforms)
        shader.uniforms.wear={value:wear}
        shader.fragmentShader=reflectionInputs+shader.fragmentShader.replace('#include <opaque_fragment>',enamelLight)
        shader.vertexShader=shader.vertexShader.replace('#include <common>',
          '#include <common>\nvarying vec3 panelPoint;').replace('#include <begin_vertex>',
          '#include <begin_vertex>\npanelPoint=position;')
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
          '#include <common>\nvarying vec3 panelPoint; uniform vec4 wear;').replace('#include <color_fragment>',`
          #include <color_fragment>
          if(dot(wear,vec4(1.))>0.){
            vec3 q=panelPoint;
            float fin=max(smoothstep(4.3,6.7,q.z)*smoothstep(1.7,3.2,abs(q.x)),
              smoothstep(.78,1.72,q.y)*smoothstep(1.,3.,q.z));
            float wing=smoothstep(1.85,3.55,abs(q.x));
            float severity=mix(mix(wear.z,q.x<0.?wear.x:wear.y,wing),wear.w,fin);
            vec3 px=floor(q*vec3(26.,22.,9.));
            float grit=fract(sin(dot(px,vec3(29.41,17.19,7.35)))*2013.71);
            float stain=.12*sin(q.x*7.+q.z*3.)+.15*cos(11.*q.y+q.x*4.)+.19*grit;
            float heat=smoothstep(.18,.92,severity+stain)*min(1.,severity*5.);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.018,.016)+.019*grit,heat*.93);
            diffuseColor.rgb+=vec3(.08,.08,.073)*heat*smoothstep(.97,1.,grit);
          }`)
      }
    }
    const coal=mat(0x101624,.35,.62)
    if(id!=='falcon'){
      accent.color.set(team?'#bb454b':spec.color)
      accent.color.lerp(new T.Color(0x69706b),.72)
    }
    const trim=mat(0xa7acaa,.17,.54)
    const glass=new T.MeshPhysicalMaterial({color:id==='volt'?0x725136:0x314748,metalness:.085,roughness:.125,
      clearcoat:.94,clearcoatRoughness:.092,transparent:true,opacity:.52,depthWrite:false,envMapIntensity:1.13})
    glass.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,light.uniforms)
      shader.fragmentShader=reflectionInputs+shader.fragmentShader.replace('#include <opaque_fragment>',canopyLight)
    }
    const core=this.hotCenter=new T.MeshBasicMaterial({color:0xff6822,side:T.DoubleSide})
    const ring=this.hotRing=new T.MeshBasicMaterial({color:0x941c08,side:T.DoubleSide})
    core.vertexColors=ring.vertexColors=true
    let nozzleTransform:T.Matrix4|undefined
    function project(g:T.BufferGeometry){
      if(g.hasAttribute('uv'))return
      const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(2*p.count),2)
      for(let j=0;j<p.count;j++)
        uv.setXY(j,p.getX(j)/atlas.width+.5,1-(p.getZ(j)-atlas.start-p.getY(j)*.09)/atlas.length)
      g.setAttribute('uv',uv)
    }
    function add(geom:T.BufferGeometry,m:T.Material){
      if(nozzleTransform)geom.applyMatrix4(nozzleTransform)
      const n=geom.attributes.position.count
      if(!geom.index)geom.setIndex(new T.Uint16BufferAttribute(Array.from({length:n},(_,i)=>i),1))
      if(!geom.attributes.normal)geom.computeVertexNormals()
      if(m instanceof T.MeshStandardMaterial&&m!==paint&&m!==lower&&m!==glass){
        const colors=new T.BufferAttribute(new Float32Array(n*3),3)
        const values=new T.BufferAttribute(new Float32Array(n*2),2)
        for(let j=0;j<n;j++){
          colors.setXYZ(j,m.color.r,m.color.g,m.color.b)
          values.setXY(j,m.roughness,m.metalness)
        }
        geom.setAttribute('color',colors);geom.setAttribute('uv',values)
        m=fittings
      }else project(geom)
      if(!pieces.has(m))pieces.set(m,[])
      pieces.get(m)!.push(geom)
    }
    function surface(points:Pt[],m:T.Material,uv?:[number,number][]) {
      const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points.flat(),3))
      if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv.flat(),2))
      const indices=[]
      for(let j=2;j<points.length;j++)indices.push(0,j-1,j)
      g.setIndex(indices);add(g,m)
    }
    // Cross sections are [z, radius X, radius Y, center Y].
    const cone=mat(id==='volt'?0x31383d:0x57636b,.065,.728)
    const jet=this
    function shell(sections:number[][],m:T.Material,x=0,n=32) {
      const body=m===paint||m===edge||m===cone
      if((m===paint||m===cone)&&sections.length>=3||m===titanium&&sections.length>4)
        proxy.sections(sections,x,m===cone?.56:m===paint?1:.28,nozzleTransform)
      if(body&&sections.length>=3&&!nozzleTransform)sections=loft(sections)
      if(m===paint&&!x&&sections[0][0]<-5)jet.airframe.add(placards(id,team,sections))
      const vs:number[]=[],ix:number[]=[]
      for(let k=0;k<sections.length;k++){
        const [z,w,h,y]=sections[k]
        for(let j=0;j<n;j++){
          const t=j/n*TAU
          const s=Math.sin(t),c=Math.cos(t),corner=body&&!x&&w>1?Math.min(.18,(w-1)*.16):0
          vs.push(x+w*s*(1+corner*c*c),y+h*c*(1+corner*s*s),z)
          if(k>0){
            const a=(k-1)*n+j,b=(k-1)*n+(j+1)%n
            ix.push(a,a+n,b,b,a+n,b+n)
          }
        }
      }
      if(m===core){
        const last=(sections.length-1)*n
        for(let i=2;i<n;i++)ix.push(last,last+i-1,last+i)
      }
      const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vs,3))
      if(m===core||m===ring){
        const emission:number[]=[]
        for(const [,r] of sections)for(let j=0;j<n;j++){
          const f=(m===core?1.04-5.9*r*r:1.15-.94*(r-.31)/.14)*(j%2?.84:1)
          emission.push(f,f*f,.74*f*f)
        }
        g.setAttribute('color',new T.Float32BufferAttribute(emission,3))
      }
      g.setIndex(ix);g.computeVertexNormals();add(g,m)
    }
    const bronze=mat(0x675e57,.8,.437),oxide=mat(0x48505a,.74,.438),burnt=mat(0x373537,.63,.56)
    const nozzle=(x:number,y:number,z:number,k:number)=>{
      nozzleTransform=new T.Matrix4().makeScale(k,k,k).setPosition(x*(1-k),y-.04*k,z-7.27*k)
      shell([[5.8,.9,.9,.04],[6.16,.93,.93,.04],[6.38,.88,.88,.04],[7.27,.76,.76,.04],[7.28,.675,.675,.04],[6.97,.61,.61,.04]],titanium,x)
      shell([[5.92,.944,.944,.04],[6.03,.957,.957,.04],[6.08,.95,.95,.04]],oxide,x,28)
      shell([[6.1,.948,.948,.04],[6.125,.948,.948,.04]],silver,x)
      for(let j=0;j<24;j++){
        const pt=(t:number,r:number,z:number):Pt=>[x+Math.cos(t)*r,.04+Math.sin(t)*r,z]
        const t=j/24*TAU,t1=t+.247
        const petal=j%3===1?bronze:j%3?oxide:titanium
        surface([pt(t,.942,6.18),pt(t1,.942,6.18),pt(t1,.89,6.59),pt(t,.89,6.59)],oxide)
        surface([pt(t,.89,6.59),pt(t1,.89,6.59),pt(t1,.774,7.3),pt(t,.774,7.3)],petal)
        // Overlapping nozzle leaves, narrow fastener straps and uneven
        // heat tint. The innermost rim stays dark against the plume.
        const lip=7.29+(j%2?.046:0)
        surface([pt(t+.016,.803,7.153),pt(t1-.016,.803,7.153),pt(t1-.041,.78,lip),pt(t+.041,.78,lip)],j%2?oxide:burnt)
        surface([pt(t,.897,6.57),pt(t+.018,.897,6.57),pt(t+.018,.781,7.293),pt(t,.781,7.293)],burnt)
        surface([pt(t+.047,.941,6.285),pt(t1-.047,.941,6.285),pt(t1-.047,.936,6.324),pt(t+.047,.936,6.324)],silver)
        surface([pt(t+.04,.782,lip),pt(t1-.04,.782,lip),pt(t1-.04,.734,lip-.027),pt(t+.04,.734,lip-.027)],titanium)
        surface([pt(t,.774,7.3),pt(t1,.774,7.3),pt(t1,.7,7.265),pt(t,.7,7.265)],titanium)
        surface([pt(t+.065,.953,6.203),pt(t1-.056,.953,6.203),pt(t1-.075,.858,6.87),pt(t+.086,.858,6.87)],j%2?titanium:bronze)
        surface([pt(t,.70,7.265),pt(t1,.70,7.265),pt(t1,.43,7.08),pt(t,.43,7.08)],coal)
      }
      // Recessed throat, with the afterglow deep inside the metal lip.
      shell([[7.095,.447,.447,.04],[6.86,.452,.452,.04],[6.61,.34,.34,.04]],coal,x)
      shell([[6.88,.448,.448,.04],[6.83,.426,.426,.04],[6.58,.314,.314,.04]],ring,x)
      shell([[6.59,.33,.33,.04],[6.52,.26,.26,.04],[6.49,.16,.16,.04],[6.47,.027,.027,.04]],core,x,28)
      for(let j=0;j<18;j++){
        const pt=(t:number,r:number,z:number):Pt=>[x+Math.cos(t)*r,.04+Math.sin(t)*r,z]
        const t=j/18*TAU
        surface([pt(t,.687,7.254),pt(t+.26,.687,7.254),pt(t+.28,.448,7.094),pt(t,.448,7.094)],j%3?burnt:oxide)
      }
      nozzleTransform=undefined
      const light=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff6239,blending:T.AdditiveBlending,depthWrite:false}))
      light.position.set(x,y,z+.25*k);this.glows.push(light);this.add(light)
      const flame=exhaust()
      flame.position.set(x,y,z-.05*k);flame.scale.set(k,k,k);this.plumes.push(flame);this.add(flame)
    }
    const build:Builder={cone,paint,lower,silver,edge,black,titanium,coal,accent,trim,glass,add,shell,surface,nozzle,
      flap:part=>{project(part.geometry);controls.push(part)}}
    for(const r of anchors(id)){
      const h=id==='falcon'?-r.y-.04:sectionAt(id,Math.abs(r.x))[3]-r.y-.08
      add(new T.BoxGeometry(.105,h,1.31).translate(r.x,r.y+.125+h*.5,r.z+.14),edge)
      add(new T.BoxGeometry(.164,.089,1.46).translate(r.x,r.y+.164,r.z+.1),coal)
    }
    for(const s of [-1,1]){
      // A rounded navigation-light cover, its collar and fasteners.
      const [,front,rear,level]=sectionAt(id,spec.tip)
      const z=front+.30*(rear-front),x=s*spec.tip
      add(new T.SphereGeometry(1,10,6).scale(.104,.097,.47).translate(x,level+.042,z),titanium)
      add(new T.SphereGeometry(1,12,8).scale(.091,.088,.24).translate(x,level+.074,z-.2),mat(s>0?0x2bbca3:0xd6342a,.28,.23))
      for(const dz of [.08,.22,.34])
        add(new T.OctahedronGeometry(.023).translate(x,level+.126,dz+z),trim)
      const vapour=condensation(s,id);this.mist.push(vapour);this.airframe.add(vapour)
      const lamp=new T.Sprite(new T.SpriteMaterial({map:glow,color:s>0?0x40ffec:0xff4422,blending:T.AdditiveBlending,depthWrite:false}))
      lamp.position.set(x,level+.14,z-.22);this.lamps.push(lamp);this.add(lamp)
    }
    if(id==='falcon'){
      shell([[-10,.012,.012,-.18],[-9.4,.23,.20,-.12],[-8.4,.48,.38,-.09],[-7.5,.69,.54,-.03]],cone)
      shell([[-7.519,.693,.543,-.03],[-7.483,.7,.55,-.03]],black)
      shell([[-7.5,.69,.54,-.03],[-6.2,.89,.7,0],[-4.6,1.07,.81,.03],[-3.5,1.38,.9,.03],[-1.7,2.16,.95,0],[1,2.54,.91,0],[3.8,2.37,.83,-.01],[5.15,1.99,.63,0],[6.45,.59,.36,.01],[7.56,.08,.12,.04],[7.72,.005,.01,.05]],paint)
      canopy(id,build)
      shell([[-1.8,.63,.44,.88],[-.6,.62,.36,.89],[1,.55,.22,.88],[4.5,.23,.17,.75],[6.55,.09,.09,.29]],paint)
      for(const s of [-1,1]){
        wingSkin(id,s,build)
        inlet(id,s,build)
        const x=s*1.35
        // Recessed cooling grilles along each shoulder.
        for(let j=0;j<7;j++){
          const z=1.12+j*.155
          const y=.955+(z-1.12)*.022
          const vent=(dz:number,h:number):Pt[]=>[
            [x-.229,y+h-.017,z+dz],[x,y+h+.009,z+dz],[x+.229,y+h-.017,z+dz]]
          const lip=vent(-.054,.016),slit=vent(-.011,.012),end=vent(.042,.011)
          for(const i of [0,1]){
            surface([lip[i],lip[i+1],slit[i+1],slit[i]],titanium)
            surface([slit[i],slit[i+1],end[i+1],end[i]],black)
          }
        }
        for(const z of [3.31,4.18,4.91])
          shell([[z,.996,.987,.02],[z+.038,.996,.989,.02]],edge,x)
        shell([[-3.55,.03,.04,-.17],[-3.17,.61,.56,-.12],[-2.6,.91,.74,-.08],[-.6,1.14,.9,-.05],[1.55,1.11,.97,0],[4.68,1.04,.98,.02],[5.66,.92,.89,.04],[6.1,.85,.85,.04]],paint,x)
        nozzle(x,.04,7.27,1)
      }
    }else{
      makeVariant(id,build)
    }
    for(const s of [-1,1]){
      empennage(id,s,build)
      this.airframe.add(tailBadge(team,s,fins[id],id))
    }
    const top=id==='orca'?1.591:id==='wisp'?1.219:id==='falcon'?1.094:1.211
    const blade=new T.BoxGeometry(.044,.378,.221).rotateX(.314).translate(0,top+.091,.23)
    add(blade,titanium)
    add(new T.SphereGeometry(1,16,10).scale(.12,.119,.413).translate(0,top-.057,.168),edge)
    for(const [m,parts] of pieces){
      const mesh=new T.Mesh(mergeGeometries(parts),m)
      if(m instanceof T.MeshStandardMaterial){
        mesh.castShadow=m!==glass;mesh.receiveShadow=true
      }
      this.airframe.add(mesh)
    }
    this.stores.receiveShadow=true
    this.controls=new ControlRig(id,controls,paint)
    this.airframe.add(this.controls)
    this.distant=proxy.build(id,atlas.base)
    this.distant.visible=false
    this.add(this.distant)
  }
  // Apparent size includes camera zoom. Hysteresis prevents model flicker
  // when either plane hovers at the changeover distance.
  detail(pixels:number){
    const near=pixels>(this.airframe.visible?38:46)
    this.airframe.visible=near
    this.distant.visible=!near
  }
  update(a:Plane,t:number,humidity=.65,light?:T.Color,sheetWeight=1){
    this.position.set(a.x,a.y,a.z);this.rotation.set(a.pitch,a.yaw,a.bank+a.spin,'YXZ')
    this.wear.set(a.port,a.starboard,a.engine,a.tail)
    this.animate(a,t,humidity,a.speed,light,sheetWeight)
  }
  animate(a:Pick<Plane,'gun'|'rockets'|'missile'|'lift'|'turn'|'load'|'throttle'|'surge'|'engine'>&Deflection,t:number,humidity=.65,speed=220,light?:T.Color,sheetWeight=1){
    this.pods.visible=a.gun==='pod'
    this.stores.count=a.rockets
    if(this.stores.userData.paint!==a.missile){
      this.stores.userData.paint=a.missile
      const tint=new T.Color(0xffffff).lerp(new T.Color(missiles[a.missile].tint),a.missile==='standard'?0:.29)
      const size=storeSize(a.missile),m=new T.Matrix4()
      for(const [i,r] of anchors(this.model).entries()){
        this.stores.setColorAt(i,tint)
        this.stores.setMatrixAt(racks.length-1-i,m.makeScale(size.x,size.y,size.z).setPosition(r.x,r.y,r.z))
      }
      this.stores.instanceMatrix.needsUpdate=true
      this.stores.computeBoundingSphere()
      this.stores.instanceColor!.needsUpdate=true
    }
    const moved=this.airframe.visible&&this.controls.pose(a,speed,this.wear,t)
    this.mist.forEach((m,i)=>{
      const amount=sheetWeight&&vapour(a.load,speed,humidity,i?this.wear.y:this.wear.x).sheet*sheetWeight
      m.visible=amount>.005
      m.material.uniforms.time.value=t+i*3.41
      m.material.uniforms.intensity.value=amount
      if(light)m.material.uniforms.tint.value.copy(light)
    })
    const pulse=1+.028*Math.sin(61*t)+.019*Math.cos(83*t)
    const heat=clamp(.245+.237*a.throttle+.64*a.surge,0,1)*(1-a.engine*.49)*pulse
    this.hotCenter.color.setRGB(.013+heat**4*2.82,.008+heat**4*1.65,.005+heat**4*.88)
    this.hotRing.color.setRGB(.018+heat**3*1.21,.01+heat**3*.31,.007+heat**3*.067)
    this.glows.forEach((s,i)=>{
      s.scale.setScalar((1.53+.43*a.throttle+a.surge*2.34)*pulse*this.plumes[i].scale.x)
      s.material.color.setRGB(1,.23+.29*a.surge,.065+.28*a.surge)
      s.material.opacity=(.018+.087*heat+a.surge*.26)*(1-.5*a.engine)
    })
    this.plumes.forEach((p,i)=>{
      const u=p.material.uniforms
      u.heat.value=(a.surge*.82+Math.max(0,a.throttle-.52)*.18)*(1-a.engine*.57)
      p.visible=u.heat.value>.008
      p.scale.z=p.scale.x*(.68+.93*a.throttle+7.29*a.surge)*(1-.31*a.engine)*pulse
      u.clock.value=t+.72*i
      u.boost.value=a.surge
    })
    this.lamps.forEach(p=>p.scale.setScalar(t%.98<.1?.86:.32))
    return moved
  }
}
