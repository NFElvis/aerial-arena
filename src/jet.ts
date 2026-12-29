import {Radiance,reflectionInputs,enamelLight,canopyLight} from './radiance.ts'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {type Plane,clamp} from './core.ts'
import {components} from './damage.ts'
import type {Scars} from './impactResponse.ts'
import {condensation,tailBadges,wingRow,gunPods,storeSize} from './airframe.ts'
import {missiles} from './catalog.ts'
import {hasPod,cardFor,reserved} from './payload.ts'
import {anchors,racks} from './stage.ts'
import {fleet,type Airframe} from './fleet.ts'
import {fins,sectionAt} from './planform.ts'
import {makeVariant} from './variants.ts'
import {metalwork} from './servicePanels.ts'
import {nozzles,rimFactor} from './nozzles.ts'
import {tailStation} from './hulls.ts'
import type {ParkedParts,Slot as MaterialSlot} from './parkedParts.ts'
import {loft,placards,type Builder} from './sculpt.ts'
import {ControlRig,empennage,type Surface,type Deflection} from './surfaces.ts'
import {DistantHull} from './distant.ts'
import {PrimaryWeapon,portSkin} from './primary.ts'
import {pylons} from './pylons.ts'
import {enamel,finish} from './finish.ts'
import {livery} from './livery.ts'
import {imagePaint,ravenPrint} from './paint.ts'
import {exterior} from './outerShape.ts'
import {surfaceWear,wearBounds,wearInputs} from './skinWear.ts'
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
// Reuse the actual wing, trim, control surfaces and tail when looking back.
// Only the index list changes. Omit the exterior pilot, forward fuselage
// and outer canopy which would intersect the detailed interior.
export function outboardSkin(geometry:T.BufferGeometry,id:Airframe){
  const inboard=exterior[id].glass[0]+2.67
  const p=geometry.getAttribute('position'),index=geometry.index!
  const out:number[]=[]
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if(Math.abs(p.getX(a)+p.getX(b)+p.getX(c))>3.18||p.getZ(a)+p.getZ(b)+p.getZ(c)>3*inboard)out.push(a,b,c)
  }
  if(!out.length)return
  if(out.length===index.count)return geometry
  const skin=new T.BufferGeometry()
  for(const key in geometry.attributes)skin.setAttribute(key,geometry.getAttribute(key))
  skin.setIndex(out)
  skin.boundingSphere=geometry.boundingSphere
  return skin
}

// Reserve cases share a muted metal finish. Only the thin collar carries
// the inventory colour, so a full set never turns into four coloured blobs.
function reserveCases(){
  const profile=[
    [0,-.94],[.052,-.93],[.093,-.89],[.133,-.80],[.165,-.66],
    [.178,-.53],[.171,-.52],[.18,-.501],[.18,-.38],[.18,-.29],
    [.18,.32],[.172,.33],[.18,.346],[.18,.43],[.16,.59],
    [.12,.76],[.088,.85],[.077,.86],[.07,.845],[0,.845]
  ]
  const body=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),16)
  const colors=[]
  const panel=new T.Color(0xadb6be),cap=new T.Color(0x586271),seam=new T.Color(0x26323e)
  for(let i=0;i<body.attributes.position.count;i++){
    const row=i%profile.length
    const c=row===6||row===11||row>=18?seam:row===0||row>=16?cap:panel
    colors.push(c.r,c.g,c.b)
  }
  body.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const cases=new T.InstancedMesh(body.rotateX(Math.PI/2),
    new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.46}),4)
  cases.castShadow=cases.receiveShadow=true
  return cases
}

export class Jet extends T.Group {
  glows:T.Sprite[]=[]
  plumes:ReturnType<typeof exhaust>[]=[]
  lamps:T.Sprite[]=[]
  pods:T.Group
  readonly primary:PrimaryWeapon
  stores:ReturnType<typeof wingRow>
  private reserves=reserveCases()
  private collars=new T.InstancedMesh(new T.CylinderGeometry(.182,.182,.099,16,1,true)
    .translate(0,-.405,0).rotateX(Math.PI/2),new T.MeshStandardMaterial({roughness:.58,metalness:.24}),4)
  mist:ReturnType<typeof condensation>[]=[]
  private airframe=new T.Group()
  private partial=false
  private panels:{mesh:T.Mesh,full:T.BufferGeometry,outer?:T.BufferGeometry}[]=[]
  private distant:T.Mesh
  readonly controls:ControlRig
  private wear=new T.Vector4(0,0,0,0)
  private shellDamage={value:0}
  private breaches=components.map(()=>new T.Vector4(0,0,0,0))
  hotRing:T.MeshBasicMaterial
  hotCenter:T.MeshBasicMaterial
  readonly model:Airframe
  readonly paintId:number
  constructor(team:number,glow:T.Texture,id:Airframe='falcon',light=new Radiance(),mode:'flight'|'studio'|'parked'='flight',
      prepared?:ParkedParts,capture?:(parts:ParkedParts)=>void){
    super()
    this.model=id
    this.paintId=team
    this.stores=wingRow(id,mode!=='flight')
    const spec=fleet[id]
    this.pods=gunPods(id)
    this.primary=new PrimaryWeapon(id,mode==='studio')
    this.add(this.airframe)
    this.airframe.add(this.stores,this.pods,this.primary)
    this.reserves.count=this.collars.count=0
    this.reserves.visible=this.collars.visible=false
    this.airframe.add(this.reserves,this.collars)
    const controls:Surface[]=[],proxy=new DistantHull()
    const pieces=new Map<T.Material,T.BufferGeometry[]>()
    const mat=(color:T.ColorRepresentation,metalness=.56,roughness=.37)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
    const display=mode!=='flight',parked=mode==='parked'
    const atlas=prepared?.atlas??(parked?enamel(team,id,2):finish(team,id))
    const scheme=livery(id,team)
    const paint=mat(0xffffff,.88,1),lower=scheme.lower?mat(scheme.lower,.28,.96):mat(0xd0d5d4,.71,.99)
    const fittings=mat(0xffffff,1,1)
    fittings.vertexColors=true
    for(const m of [paint,lower]){
      m.map=atlas.map;m.bumpMap=m.roughnessMap=m.metalnessMap=atlas.surface;m.bumpScale=.013
      m.envMapIntensity=.77
      if(display){m.roughness*=.97;m.bumpScale=.018;m.envMapIntensity=.94}
    }
    const silver=mat(0xb4bab9,.81,.33), edge=mat(0x46515b,.5,.53), black=mat(0x181d22,.12,.74),titanium=mat(0x76736f,.78,.405)
    // The mesh is merged in aircraft space, so the stain stays on the
    // corresponding panel during a roll and disappears on replay rewind.
    const accent=mat(scheme.signal,.27,.47)
    const wear=this.wear,bounds=wearBounds(id)
    const print=id==='raven'?imagePaint(team):undefined
    for(const material of [paint,lower,fittings]){
      const ceramic=scheme.lower&&material===paint
      const underwing=material===lower&&print?.underwing
      material.customProgramCacheKey=()=>(material===fittings?'hardware:':ceramic?'ceramic:':underwing?'underwing:':'enamel:')+mode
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
        const coat=parked?enamelLight.replace('#include <opaque_fragment>',`
          // Indirect lighting is occluded under the root of the wing.
          float below=1.-smoothstep(-.48,.22,panelPoint.y);
          float root=1.-smoothstep(1.9,5.8,abs(panelPoint.x));
          outgoingLight*=1.-below*(.28+.28*root);
          #include <opaque_fragment>`):enamelLight
        shader.fragmentShader=reflectionInputs+shader.fragmentShader.replace('#include <opaque_fragment>',coat)
        shader.vertexShader=shader.vertexShader.replace('#include <common>',
          `#include <common>
          varying vec3 panelPoint;
          #ifdef CONTROL_SKIN
            attribute vec3 restPoint;
          #endif`).replace('#include <begin_vertex>',`#include <begin_vertex>
          #ifdef CONTROL_SKIN
            panelPoint=restPoint;
          #else
            panelPoint=position;
          #endif`)
        shader.fragmentShader='varying vec3 panelPoint;\n'+shader.fragmentShader
        // Voyager's white keel shares the painted body. Leave both the
        // graphite wing material and its light, striped elevons as authored.
        if(ceramic){
          shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
            #ifndef CONTROL_SKIN
              vec2 hull=vec2(abs(panelPoint.x),panelPoint.z);
              float underside=1.-smoothstep(-.45,-.08,panelPoint.y);
              float exhaust=smoothstep(4.4,7.17,hull.y)*(1.-smoothstep(.7,1.08,abs(hull.x-1.19)));
              float chine=smoothstep(1.6,2.48,hull.x)*smoothstep(-4.,-.25,hull.y)*(1.-smoothstep(4.,6.,hull.y));
              diffuseColor.rgb*=1.-underside*(.11+.11*chine+.34*exhaust);
              diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.96,.985,1.),underside);
            #endif`)
        }
        if(material!==fittings){
          // Read stamped panel recesses from the same red channel that
          // displaces the normals. It survives a completely custom livery.
          // No extra textures or lookups, including on the moving skins.
          shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n'+metalwork)
          shader.uniforms.portCentre={value:this.primary.centre}
          shader.uniforms.portOpen=this.primary.gate
          shader.fragmentShader='uniform vec4 portCentre; uniform float portOpen;\n'+shader.fragmentShader
            .replace('#include <map_fragment>','#include <map_fragment>\n'+portSkin)
        }
        // The v2 sheet holds a clean copy of the wing beneath the lettering.
        // Sample only the pigment there. Explicit gradients avoid a mip seam
        // at the tile boundary and the physical maps keep their original UVs.
        if(underwing)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          vec2 atlasSize=vec2(1024.,1280.);
          vec2 px=vec2(vMapUv.x,1.-vMapUv.y)*atlasSize;
          vec2 inkUv=vMapUv;
          if(px.x>=166.&&px.x<340.&&px.y>=732.&&px.y<908.)
            inkUv+=vec2(90.,450.)/atlasSize;
          diffuseColor*=textureGrad(map,inkUv,dFdx(vMapUv),dFdy(vMapUv));`)
        // Only painted skins can shed paint. The batched fittings also
        // contain the seat, the helmet and the cockpit interior.
        if(material===fittings||display)return
        shader.uniforms.wear={value:wear}
        shader.uniforms.shellDamage=this.shellDamage
        shader.uniforms.wearBounds={value:bounds}
        shader.uniforms.breaches={value:this.breaches}
        shader.fragmentShader=wearInputs+shader.fragmentShader
          .replace('#include <color_fragment>','#include <color_fragment>\n'+surfaceWear)
          .replace('#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,.91,soot),.46,bare);')
          .replace('#include <metalnessmap_fragment>',
            '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor*(1.-.87*soot),.76,bare);')
      }
    }
    const coal=mat(0x101624,.35,.62)
    const trim=mat(0xa4a49b,.26,.57)
    const film={falcon:0x8d521f,wisp:0x195158,volt:0x634328,orca:0x324b41,raven:0x453b61}
    const glass=new T.MeshPhysicalMaterial({color:film[id],metalness:.09,roughness:.107,
      clearcoat:.78,clearcoatRoughness:.065,transparent:true,opacity:.66,depthWrite:false,envMapIntensity:.87})
    if(display){glass.roughness=.085;glass.clearcoatRoughness=.045;glass.envMapIntensity=1.12}
    glass.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,light.uniforms)
      shader.fragmentShader=reflectionInputs+shader.fragmentShader.replace('#include <opaque_fragment>',canopyLight)
    }
    const core=this.hotCenter=new T.MeshBasicMaterial({color:0xff6822,side:T.DoubleSide})
    const ring=this.hotRing=new T.MeshBasicMaterial({color:0x941c08,side:T.DoubleSide})
    core.vertexColors=ring.vertexColors=true
    let nozzleTransform:T.Matrix4|undefined
    // Rounded rectangular lips on the low-backed hulls; the transform is
    // confined to the visible metal and glow geometry, not the scene graph.
    const tail=nozzles[id]
    let tailX=0
    function project(g:T.BufferGeometry){
      if(g.hasAttribute('uv'))return
      const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(2*p.count),2)
      for(let j=0;j<p.count;j++)
        uv.setXY(j,p.getX(j)/atlas.width+.5,1-(p.getZ(j)-atlas.start-p.getY(j)*.09)/atlas.length)
      g.setAttribute('uv',uv)
    }
    function add(geom:T.BufferGeometry,m:T.Material){
      if(nozzleTransform){
        if(tail.power>2){
          const pos=geom.attributes.position
          for(let i=0;i<pos.count;i++){
            const x=pos.getX(i)-tailX,y=pos.getY(i)-.04
            const t=rimFactor(x,y,tail.power)
            pos.setXY(i,tailX+x*t,.04+y*t)
          }
          if(geom.index)geom.computeVertexNormals()
        }
        geom.applyMatrix4(nozzleTransform)
      }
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
    function shell(sections:number[][],m:T.Material,x=0,n=32) {
      if(display)n*=2
      const body=m===paint||m===edge
      if(m===paint&&sections.length>=3||m===titanium&&sections.length>4)
        proxy.sections(sections,x,m===paint?1:.28,nozzleTransform,tail.power)
      if(body&&sections.length>=3&&!nozzleTransform)sections=loft(sections)
      const vs:number[]=[],ix:number[]=[]
      for(let k=0;k<sections.length;k++){
        const [z,w,h,y]=sections[k]
        for(let j=0;j<n;j++){
          const t=j/n*TAU
          const s=Math.sin(t),c=Math.cos(t)
          vs.push(x+w*s,y+h*c,z)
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
        // Concentric gradients with narrow, alternating vanes. The pattern
        // is baked into the existing colour stream, not another alpha plane.
        for(const [,r] of sections)for(let j=0;j<n;j++){
          const segment=m===core?.963+.037*Math.cos(7*j*TAU/n):j%2?.68:1
          const f=(m===core?1.036-5.71*r*r:1.04-.85*(r-.31)/.14)*segment
          const rim=m===ring&&r===.404?1.72:m===ring&&r===.368?.54:1
          emission.push(f*rim,f*f*rim,.78*f*f*rim)
        }
        g.setAttribute('color',new T.Float32BufferAttribute(emission,3))
      }
      g.setIndex(ix);g.computeVertexNormals();add(g,m)
    }
    const bronze=mat(0x897460,.8,.407),oxide=mat(0x50565e,.77,.52),burnt=mat(0x211e20,.43,.74)
    const heatBlue=mat(0x455168,.84,.38),lipMetal=mat(0x999998,.86,.32)
    // Keep the existing exit plane and perimeter. Only the overlapping
    // metal leaves, their overlap angle and ceramic liner are different.
    const leaves={falcon:18,wisp:22,volt:20,orca:16,raven:18}[id]
    const arc=TAU/leaves
    const nozzle=(side:number)=>{
      const {y,z,width,height,length}=tail,x=side*tail.x
      tailX=x
      nozzleTransform=new T.Matrix4().makeScale(width,height,length).setPosition(x*(1-width),y-.04*height,z-7.27*length)
      // Fit the seat to the last station. A fixed collar would be buried
      // in the single-engine hull but hang clear of the twin-engine saddle.
      const seat=7.27+(tailStation(id)-z)/length,root=seat+.139
      shell([[seat-.14,.942,.942,.04],[root,.912,.912,.04],[6.53,.878,.878,.04],
        [7.27,.76,.76,.04],[7.28,.675,.675,.04],[6.97,.61,.61,.04]],titanium,x)
      shell([[seat-.05,.958,.958,.04],[seat+.017,.958,.958,.04],[seat+.058,.945,.945,.04]],burnt,x)
      shell([[seat+.054,.946,.946,.04],[root-.034,.94,.94,.04],[root+.014,.918,.918,.04]],heatBlue,x)
      shell([[seat+.04,.953,.953,.04],[seat+.056,.949,.949,.04]],lipMetal,x)
      for(let j=0;j<leaves;j++){
        const pt=(t:number,r:number,z:number):Pt=>[x+Math.cos(t)*r,.04+Math.sin(t)*r,z]
        const t=j*arc,t1=t+arc-.011
        const petal=j%5===1?bronze:j%3?oxide:j%4?heatBlue:titanium
        surface([pt(t,.925,root),pt(t1,.925,root),pt(t1,.89,6.59),pt(t,.89,6.59)],oxide)
        surface([pt(t,.89,6.59),pt(t1,.89,6.59),pt(t1,.774,7.3),pt(t,.774,7.3)],petal)
        // Overlapping nozzle leaves, narrow fastener straps and uneven
        // heat tint. The innermost rim stays dark against the plume.
        const lip=7.29+(j%2?.046:0)
        surface([pt(t+.016,.803,7.153),pt(t1-.016,.803,7.153),pt(t1-.041,.78,lip),pt(t+.041,.78,lip)],j%2?oxide:burnt)
        surface([pt(t,.897,6.57),pt(t+.018,.897,6.57),pt(t+.018,.781,7.293),pt(t,.781,7.293)],burnt)
        surface([pt(t+.047,.928,root+.014),pt(t1-.047,.928,root+.014),pt(t1-.047,.924,root+.043),pt(t+.047,.924,root+.043)],lipMetal)
        surface([pt(t+.04,.782,lip),pt(t1-.04,.782,lip),pt(t1-.04,.734,lip-.027),pt(t+.04,.734,lip-.027)],lipMetal)
        surface([pt(t,.774,7.3),pt(t1,.774,7.3),pt(t1,.7,7.265),pt(t,.7,7.265)],j%2?oxide:titanium)
        surface([pt(t+.04,.842,6.991),pt(t1-.04,.842,6.991),pt(t1-.03,.813,7.149),pt(t+.03,.813,7.149)],j%3?heatBlue:oxide)
        surface([pt(t+.087,.872,6.786),pt(t1-.068,.872,6.786),pt(t1-.083,.858,6.893),pt(t+.103,.858,6.893)],j%2?lipMetal:titanium)
        const mid=(t+t1)/2
        surface([pt(t+.05,.935,root),pt(t1-.05,.935,root),pt(t1-.067,.858,6.87),pt(t+.067,.858,6.87)],j%2?titanium:bronze)
        // A raised fold down the centre of the pressure-driven leaf.
        // The two planes pick up separate specular bands in a roll.
        for(const s of [-1,1])surface([pt(mid,.957,root+.07),pt(mid+s*.054,.935,root+.07),
          pt(mid+s*.034,.844,6.954),pt(mid,.859,6.961)],s===1?oxide:lipMetal)
        if(display){
          surface([pt(t+.017,.881,6.782),pt(t+.064,.881,6.782),pt(t+.055,.816,7.123),pt(t+.021,.816,7.123)],heatBlue)
          for(const z of [root+.068,6.65])add(new T.OctahedronGeometry(.022).translate(...pt(mid,z<6.6?.955:.91,z)),lipMetal)
        }
        surface([pt(t,.70,7.265),pt(t1,.70,7.265),pt(t1,.43,7.08),pt(t,.43,7.08)],coal)
      }
      // Recessed throat, with the afterglow deep inside the metal lip.
      shell([[7.095,.447,.447,.04],[6.86,.452,.452,.04],[6.61,.34,.34,.04]],coal,x)
      shell([[6.88,.448,.448,.04],[6.83,.426,.426,.04],[6.79,.404,.404,.04],
        [6.74,.393,.393,.04],[6.681,.368,.368,.04],[6.58,.314,.314,.04]],ring,x,40)
      shell([[6.59,.33,.33,.04],[6.52,.26,.26,.04],[6.49,.16,.16,.04],[6.47,.027,.027,.04]],core,x,28)
      for(let j=0;j<leaves;j++){
        const pt=(t:number,r:number,z:number):Pt=>[x+Math.cos(t)*r,.04+Math.sin(t)*r,z]
        const t=j*arc
        surface([pt(t,.684,7.272),pt(t+arc-.01,.684,7.272),pt(t+arc+.022,.446,7.107),pt(t+.039,.446,7.107)],j%4?burnt:oxide)
        surface([pt(t,.684,7.272),pt(t+.027,.684,7.272),pt(t+.067,.446,7.107),pt(t+.039,.446,7.107)],j%3?oxide:titanium)
        surface([pt(t,.565,7.212),pt(t+arc-.028,.565,7.212),pt(t+arc-.034,.531,7.19),pt(t+.006,.531,7.19)],j%2?heatBlue:bronze)
      }
      nozzleTransform=undefined
      const light=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff6239,blending:T.AdditiveBlending,depthWrite:false}))
      light.position.set(x,y,z+.25*length);this.glows.push(light);this.add(light)
      const flame=exhaust()
      flame.position.set(x,y,z-.05*length);flame.scale.set(width,height,length);this.plumes.push(flame);this.add(flame)
    }
    const build:Builder={display,parked,outline:(rows,rim)=>proxy.outline(rows,rim),paint,lower,cowl:scheme.lower?paint:lower,
      silver,edge,black,titanium,coal,accent,trim,glass,add,shell,surface,nozzle,
      flap:part=>{project(part.geometry);controls.push(part)}}
    if(!prepared)pylons(id,build)
    for(const s of [-1,1]){
      // A rounded navigation-light cover, its collar and fasteners.
      const [,front,rear,level]=sectionAt(id,spec.tip)
      const z=front+.30*(rear-front),x=s*spec.tip
      if(!prepared){
        add(new T.SphereGeometry(1,10,6).scale(.104,.097,.47).translate(x,level+.042,z),titanium)
        add(new T.SphereGeometry(1,12,8).scale(.091,.088,.24).translate(x,level+.074,z-.2),mat(s>0?0x2bbca3:0xd6342a,.28,.23))
        for(const dz of [.08,.22,.34])
          add(new T.OctahedronGeometry(.023).translate(x,level+.126,dz+z),trim)
        const vapour=condensation(s,id);this.mist.push(vapour);this.airframe.add(vapour)
      }
      const lamp=new T.Sprite(new T.SpriteMaterial({map:glow,color:s>0?0x40ffec:0xff4422,blending:T.AdditiveBlending,depthWrite:false}))
      lamp.position.set(x,level+.14,z-.22);this.lamps.push(lamp);this.add(lamp)
    }
    const palette={paint,lower,fittings,glass,core,ring}
    const decal=prepared?placards(id,team,prepared.decals):makeVariant(id,team,build)
    this.airframe.add(decal)
    const printedFins=!!ravenPrint(print?.ravenArtId)
    if(prepared)controls.push(...prepared.flaps)
    else for(const s of [-1,1])empennage(id,s,build,printedFins)
    if(!printedFins)this.airframe.add(tailBadges(team,fins[id],id))
    const panels:ParkedParts['panels']=[]
    const addPanel=(m:T.Material,geometry:T.BufferGeometry)=>{
      const mesh=new T.Mesh(geometry,m)
      if(m===paint||m===lower)this.primary.seat(geometry)
      if(mode==='flight')this.panels.push({mesh,full:geometry,outer:m===glass?undefined:outboardSkin(geometry,id)})
      if(m instanceof T.MeshStandardMaterial){
        mesh.castShadow=m!==glass;mesh.receiveShadow=true
      }
      this.airframe.add(mesh)
    }
    if(prepared){
      for(const [key,geometry] of prepared.panels)addPanel(palette[key],geometry)
    }else{
      for(const [material,parts] of pieces){
        const geometry=mergeGeometries(parts)
        addPanel(material,geometry)
        if(capture){
          const key=(Object.keys(palette) as MaterialSlot[]).find(k=>palette[k]===material)
          if(!key)throw new Error('Unknown parked material')
          panels.push([key,geometry])
        }
      }
      capture?.({atlas,panels,decals:decal.geometry,flaps:controls})
    }
    this.stores.receiveShadow=true
    this.controls=new ControlRig(id,controls,paint)
    this.airframe.add(this.controls)
    this.distant=proxy.build(id,team,atlas.map)
    this.distant.visible=false
    this.add(this.distant)
  }
  // Retire only the private meshes and material instances. The shared
  // paint/relief, store geometry, lights and sprite textures have owners.
  retire(){
    const materials=new Set<T.Material>()
    this.traverse(m=>{
      if(m===this.stores){m.dispose();return}
      if(m instanceof T.InstancedMesh)m.dispose()
      if(m instanceof T.Mesh)m.geometry.dispose()
      if(m instanceof T.Mesh||m instanceof T.Sprite){
        const values=Array.isArray(m.material)?m.material:[m.material]
        for(const material of values)materials.add(material)
      }
    })
    for(const p of this.panels){p.full.dispose();p.outer?.dispose()}
    for(const m of materials)m.dispose()
  }
  // Full-detail panels in aircraft space. Replay sections share the same
  // vertices, including the control surfaces at their recorded deflections.
  get skinPanels():readonly {readonly full:T.BufferGeometry,readonly mesh:T.Mesh}[]{
    return [...this.panels,{mesh:this.controls,full:this.controls.geometry}]
  }
  get mountedStores(){return {rows:[this.stores,this.reserves,this.collars],pods:this.pods,primary:this.primary}}
  fromSeat(active:boolean){
    if(this.partial===active)return
    this.partial=active
    for(const {mesh,full,outer} of this.panels){
      mesh.visible=!active||!!outer
      mesh.geometry=active&&outer?outer:full
    }
  }
  // Apparent size includes camera zoom. Hysteresis prevents model flicker
  // when either plane hovers at the changeover distance.
  detail(pixels:number){
    const near=pixels>(this.airframe.visible?38:46)
    this.airframe.visible=near
    this.distant.visible=!near
  }
  update(a:Plane,t:number,humidity=.65,light?:T.Color,sheetWeight=1,sites?:Scars){
    this.position.set(a.x,a.y,a.z);this.rotation.set(a.pitch,a.yaw,a.bank+a.spin,'YXZ')
    this.wear.set(a.port,a.starboard,a.engine,a.tail)
    this.shellDamage.value=a.realistic?a.hull:a.engine
    for(const [i,part] of components.entries()){
      const mark=sites?.[part],v=this.breaches[i]
      if(mark)v.set(mark.x,mark.y,mark.z,.23+.061*Math.sqrt(mark.power)+.36*a[part])
      else v.w=0
    }
    this.animate(a,t,humidity,a.speed,light,sheetWeight)
    // A damaged nozzle coughs and loses pressure on the affected side.
    // animate() resets all values first, even when jumping back in time.
    if(a.realistic&&a.engine>.08){
      const side=Math.sign(sites?.engine?.x??0)
      const surge=.54+.28*Math.sin(29*t)+.18*Math.sin(47*t+1.7)
      for(const [i,p] of this.plumes.entries()){
        const near=!side||!p.position.x||Math.sign(p.position.x)===side
        const fade=1-a.engine*(near?.43+.53*surge:.09)
        p.material.uniforms.heat.value*=fade
        p.scale.z*=fade
        this.glows[i].material.opacity*=fade
      }
    }
  }
  animate(a:Pick<Plane,'gun'|'rockets'|'missile'|'lift'|'turn'|'load'|'throttle'|'surge'|'engine'|'stock'>&Deflection,t:number,humidity=.65,speed=220,light?:T.Color,sheetWeight=1){
    this.primary.fit(a,t,this.partial)
    this.pods.visible=a.gun==='pod'||hasPod(a.stock)
    if(a.stock){
      if(this.stores.userData.paint!==a.stock){
        this.stores.userData.paint=a.stock
        const mat=new T.Matrix4()
        this.stores.count=this.reserves.count=this.collars.count=0
        for(const [slot,r] of anchors(this.model).entries()){
          const tile=a.stock[slot]
          if(tile==='F'||tile==='B'){
            const i=this.reserves.count++
            this.reserves.setMatrixAt(i,mat.makeScale(1,1,tile==='B'?1.14:.72).setPosition(r.x,r.y,r.z))
            this.collars.setMatrixAt(this.collars.count++,mat)
            this.collars.setColorAt(i,new T.Color(tile==='B'?0xe3b14f:0xc05436))
          }
          const id=cardFor(tile)
          if(!id||tile==='R'&&reserved(slot))continue
          const size=storeSize(id),i=this.stores.count++
          this.stores.setColorAt(i,new T.Color(0xf1f2ed).lerp(new T.Color(missiles[id].tint),.13))
          this.stores.setMatrixAt(i,mat.makeScale(size.x,size.y,size.z).setPosition(r.x,r.y,r.z))
        }
        for(const mesh of [this.reserves,this.collars,this.stores]){
          mesh.visible=mesh.count>0
          mesh.instanceMatrix.needsUpdate=true
          if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
          if(mesh.visible)mesh.computeBoundingSphere()
        }
      }
    }else{
      this.stores.count=a.rockets
      this.reserves.visible=this.collars.visible=false
      this.stores.visible=true
    }
    if(!a.stock&&this.stores.userData.paint!==a.missile){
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
      const {x,y}=this.plumes[i].scale
      s.scale.setScalar((1.53+.43*a.throttle+a.surge*2.34)*pulse*Math.sqrt(x*y))
      s.material.color.setRGB(1,.23+.29*a.surge,.065+.28*a.surge)
      s.material.opacity=(.018+.087*heat+a.surge*.26)*(1-.5*a.engine)
    })
    this.plumes.forEach((p,i)=>{
      const u=p.material.uniforms
      u.heat.value=(a.surge*.82+Math.max(0,a.throttle-.52)*.18)*(1-a.engine*.57)
      p.visible=u.heat.value>.008
      p.scale.z=nozzles[this.model].length*(.68+.93*a.throttle+7.29*a.surge)*(1-.31*a.engine)*pulse
      u.clock.value=t+.72*i
      u.boost.value=a.surge
    })
    this.lamps.forEach(p=>p.scale.setScalar(t%.98<.1?.86:.32))
    return moved
  }
}
