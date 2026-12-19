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
import type {ParkedParts,Slot as MaterialSlot} from './parkedParts.ts'
import {loft,placards,type Builder} from './sculpt.ts'
import {ControlRig,empennage,type Surface,type Deflection} from './surfaces.ts'
import {DistantHull} from './distant.ts'
import {enamel,finish} from './finish.ts'
import {livery} from './livery.ts'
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
    this.add(this.airframe)
    this.airframe.add(this.stores,this.pods)
    this.reserves.count=this.collars.count=0
    this.reserves.visible=this.collars.visible=false
    this.airframe.add(this.reserves,this.collars)
    const controls:Surface[]=[],proxy=new DistantHull()
    const pieces=new Map<T.Material,T.BufferGeometry[]>()
    const mat=(color:T.ColorRepresentation,metalness=.56,roughness=.37)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
    const display=mode!=='flight',parked=mode==='parked'
    const atlas=prepared?.atlas??(parked?enamel(team,id,2):finish(team,id))
    const scheme=livery(id,team)
    const paint=mat(0xffffff,.85,.969),lower=scheme.lower?mat(scheme.lower,.28,.96):mat(0xd0d5d4,.71,.99)
    // The fuselage and moving skins share the top atlas. Bake the lower
    // mask in the neutral aircraft frame, so it never rolls across a hinge.
    const tiles=scheme.lower?new T.Color(scheme.lower):null
    function coatSide(g:T.BufferGeometry,entire=false){
      if(!tiles||g.getAttribute('tileSide'))return
      const normal=g.getAttribute('normal'),position=g.getAttribute('position')
      const side=new Uint8Array(normal.count)
      for(let i=0;i<normal.count;i++){
        const y=position.getY(i)
        const under=T.MathUtils.smoothstep(-normal.getY(i),.015,.215)
        const wrap=1-T.MathUtils.smoothstep(y,-.31,-.09)
        side[i]=entire?255:Math.round(255*Math.max(wrap,under*(1-T.MathUtils.smoothstep(y,.14,.44))))
      }
      g.setAttribute('tileSide',new T.Uint8BufferAttribute(side,1,true))
    }
    const fittings=mat(0xffffff,1,1)
    fittings.vertexColors=true
    for(const m of [paint,lower]){
      m.map=atlas.map;m.bumpMap=m.roughnessMap=m.metalnessMap=atlas.surface;m.bumpScale=.0096
      m.envMapIntensity=.87
      if(display){m.roughness*=.79;m.bumpScale=.016;m.envMapIntensity=1.13}
    }
    const silver=mat(0xacaea6,.7,.42), edge=mat(0x50585d,.45,.58), black=mat(0x20252b,.18,.67),titanium=mat(0x63605d,.65,.473)
    // The mesh is merged in aircraft space, so the stain stays on the
    // corresponding panel during a roll and disappears on replay rewind.
    const accent=mat(scheme.signal,.27,.47)
    const wear=this.wear,bounds=wearBounds(id)
    for(const material of [paint,lower,fittings]){
      const heatShield=tiles&&material!==fittings
      material.customProgramCacheKey=()=>(material===fittings?'hardware:':heatShield?'heat-shield:':'enamel:')+mode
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
        if(heatShield&&tiles){
          shader.uniforms.tileColour={value:tiles}
          shader.vertexShader='attribute float tileSide; varying float vTileSide;\n'+shader.vertexShader
            .replace('#include <begin_vertex>','#include <begin_vertex>\nvTileSide=tileSide;')
          shader.fragmentShader='uniform vec3 tileColour; varying float vTileSide;\n'+shader.fragmentShader
            .replace('#include <map_fragment>',`#include <map_fragment>
              float tileMask=smoothstep(.34,.68,vTileSide);
              vec2 pTile=panelPoint.xz*vec2(4.8,5.6);
              vec2 tileWidth=max(fwidth(pTile),vec2(.0001));
              pTile.x+=.5*mod(floor(pTile.y),2.);
              vec2 seamGap=(.5-abs(fract(pTile)-.5))/tileWidth;
              float seam=(1.-smoothstep(.12,.78,min(seamGap.x,seamGap.y)))*
                (1.-smoothstep(.21,.68,max(tileWidth.x,tileWidth.y)));
              vec3 tileCell=fract(vec3(floor(pTile).xyx)*vec3(.1031,.11369,.13787));
              tileCell+=dot(tileCell,tileCell.yzx+19.19);
              float tone=fract((tileCell.x+tileCell.y)*tileCell.z)-.5;
              float detail=1.-smoothstep(.2,.65,max(tileWidth.x,tileWidth.y));
              diffuseColor.rgb=mix(diffuseColor.rgb,tileColour*(1.+tone*.22*detail-.35*seam),tileMask);`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.87,tileMask);')
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.19,tileMask);')
        }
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
    const glass=new T.MeshPhysicalMaterial({color:film[id],metalness:.24,roughness:.128,
      clearcoat:.98,clearcoatRoughness:.068,transparent:true,opacity:.66,depthWrite:false,envMapIntensity:.87})
    if(display){glass.roughness=.075;glass.clearcoatRoughness=.042;glass.envMapIntensity=1.36}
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
    const tailShape={falcon:[.62,5.45],wisp:[1,2],volt:[.868,2.73],orca:[1,2],raven:[.916,3.12]}[id]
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
        const [,power]=tailShape
        if(power>2){
          const pos=geom.attributes.position
          for(let i=0;i<pos.count;i++){
            const x=pos.getX(i)-tailX,y=pos.getY(i)-.04
            const d=Math.pow(Math.abs(x)**power+Math.abs(y)**power,1/power)
            const t=d>1e-7?Math.hypot(x,y)/d:1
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
        proxy.sections(sections,x,m===paint?1:.28,nozzleTransform)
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
    const bronze=mat(0x786452,.74,.411),oxide=mat(0x51545f,.71,.49),burnt=mat(0x383439,.56,.58)
    const heatBlue=mat(0x495668,.74,.335),lipMetal=mat(0x898b8e,.79,.36)
    const nozzle=(x:number,y:number,z:number,k:number)=>{
      tailX=x
      const scaleY=k*tailShape[0]
      nozzleTransform=new T.Matrix4().makeScale(k,scaleY,k).setPosition(x*(1-k),y-.04*scaleY,z-7.27*k)
      shell([[5.8,.9,.9,.04],[6.16,.93,.93,.04],[6.38,.88,.88,.04],[7.27,.76,.76,.04],[7.28,.675,.675,.04],[6.97,.61,.61,.04]],titanium,x)
      shell([[5.92,.944,.944,.04],[6.03,.957,.957,.04],[6.08,.95,.95,.04]],oxide,x,28)
      shell([[6.076,.951,.951,.04],[6.129,.956,.956,.04],[6.183,.948,.948,.04]],heatBlue,x)
      shell([[6.1,.959,.959,.04],[6.121,.959,.959,.04]],silver,x)
      for(let j=0;j<24;j++){
        const pt=(t:number,r:number,z:number):Pt=>[x+Math.cos(t)*r,.04+Math.sin(t)*r,z]
        const t=j/24*TAU,t1=t+.247
        const petal=j%5===1?bronze:j%3?oxide:j%4?burnt:titanium
        surface([pt(t,.942,6.18),pt(t1,.942,6.18),pt(t1,.89,6.59),pt(t,.89,6.59)],oxide)
        surface([pt(t,.89,6.59),pt(t1,.89,6.59),pt(t1,.774,7.3),pt(t,.774,7.3)],petal)
        // Overlapping nozzle leaves, narrow fastener straps and uneven
        // heat tint. The innermost rim stays dark against the plume.
        const lip=7.29+(j%2?.046:0)
        surface([pt(t+.016,.803,7.153),pt(t1-.016,.803,7.153),pt(t1-.041,.78,lip),pt(t+.041,.78,lip)],j%2?oxide:burnt)
        surface([pt(t,.897,6.57),pt(t+.018,.897,6.57),pt(t+.018,.781,7.293),pt(t,.781,7.293)],burnt)
        surface([pt(t+.047,.941,6.285),pt(t1-.047,.941,6.285),pt(t1-.047,.936,6.324),pt(t+.047,.936,6.324)],silver)
        surface([pt(t+.04,.782,lip),pt(t1-.04,.782,lip),pt(t1-.04,.734,lip-.027),pt(t+.04,.734,lip-.027)],lipMetal)
        surface([pt(t,.774,7.3),pt(t1,.774,7.3),pt(t1,.7,7.265),pt(t,.7,7.265)],j%2?oxide:titanium)
        surface([pt(t+.04,.842,6.991),pt(t1-.04,.842,6.991),pt(t1-.03,.813,7.149),pt(t+.03,.813,7.149)],j%3?heatBlue:oxide)
        surface([pt(t+.087,.872,6.786),pt(t1-.068,.872,6.786),pt(t1-.083,.858,6.893),pt(t+.103,.858,6.893)],j%2?lipMetal:titanium)
        surface([pt(t+.065,.953,6.203),pt(t1-.056,.953,6.203),pt(t1-.075,.858,6.87),pt(t+.086,.858,6.87)],j%2?titanium:bronze)
        surface([pt(t,.70,7.265),pt(t1,.70,7.265),pt(t1,.43,7.08),pt(t,.43,7.08)],coal)
      }
      // Recessed throat, with the afterglow deep inside the metal lip.
      shell([[7.095,.447,.447,.04],[6.86,.452,.452,.04],[6.61,.34,.34,.04]],coal,x)
      shell([[6.88,.448,.448,.04],[6.83,.426,.426,.04],[6.79,.404,.404,.04],
        [6.74,.393,.393,.04],[6.681,.368,.368,.04],[6.58,.314,.314,.04]],ring,x,40)
      shell([[6.59,.33,.33,.04],[6.52,.26,.26,.04],[6.49,.16,.16,.04],[6.47,.027,.027,.04]],core,x,28)
      for(let j=0;j<24;j++){
        const pt=(t:number,r:number,z:number):Pt=>[x+Math.cos(t)*r,.04+Math.sin(t)*r,z]
        const t=j/24*TAU
        surface([pt(t,.684,7.272),pt(t+.239,.684,7.272),pt(t+.251,.446,7.107),pt(t+.039,.446,7.107)],j%3?burnt:oxide)
        surface([pt(t,.684,7.272),pt(t+.023,.684,7.272),pt(t+.058,.446,7.107),pt(t+.039,.446,7.107)],j%3?oxide:titanium)
      }
      nozzleTransform=undefined
      const light=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff6239,blending:T.AdditiveBlending,depthWrite:false}))
      light.position.set(x,y,z+.25*k);this.glows.push(light);this.add(light)
      const flame=exhaust()
      flame.position.set(x,y,z-.05*k);flame.scale.set(k,k,k);this.plumes.push(flame);this.add(flame)
    }
    const build:Builder={display,parked,outline:rows=>proxy.sections(rows,0,1),paint,lower,silver,edge,black,titanium,coal,accent,trim,glass,add,shell,surface,nozzle,
      flap:part=>{project(part.geometry);controls.push(part)}}
    if(!prepared)for(const r of anchors(id)){
      const h=id==='falcon'?-r.y-.04:sectionAt(id,Math.abs(r.x))[3]-r.y-.08
      add(new T.BoxGeometry(.105,h,1.31).translate(r.x,r.y+.125+h*.5,r.z+.14),edge)
      add(new T.BoxGeometry(.164,.089,1.46).translate(r.x,r.y+.164,r.z+.1),coal)
    }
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
    if(prepared)controls.push(...prepared.flaps)
    else for(const s of [-1,1])empennage(id,s,build)
    this.airframe.add(tailBadges(team,fins[id],id))
    const panels:ParkedParts['panels']=[]
    const addPanel=(m:T.Material,geometry:T.BufferGeometry)=>{
      if(m===paint||m===lower)coatSide(geometry,m===lower)
      const mesh=new T.Mesh(geometry,m)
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
    coatSide(this.controls.geometry)
    this.airframe.add(this.controls)
    this.distant=proxy.build(id,team)
    this.distant.visible=false
    this.add(this.distant)
  }
  // Full-detail panels in aircraft space. Replay sections share the same
  // vertices, including the control surfaces at their recorded deflections.
  get skinPanels():readonly {readonly full:T.BufferGeometry,readonly mesh:T.Mesh}[]{
    return [...this.panels,{mesh:this.controls,full:this.controls.geometry}]
  }
  get mountedStores(){return {rows:[this.stores,this.reserves,this.collars],pods:this.pods}}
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
