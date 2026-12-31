import * as T from 'three'
import {exhaust} from '../airflow.ts'
import {components} from '../damage.ts'
import {gameProp,storeSize} from '../airframe.ts'
import {cardFor} from '../payload.ts'
import {type Radiance,reflectionInputs,enamelLight,canopyLight} from '../radiance.ts'
import {surfaceWear,wearInputs} from '../skinWear.ts'
import type {Scars} from '../impactResponse.ts'
import type {RaidPlane} from './types.ts'
import {buildAirframe} from './aceModelGeometry.ts'
import {panels,finSkin} from './aceModelPanels.ts'
import {XF_Racks,XF_Nozzle,XF_Special} from './aceModelLayout.ts'
import {X39_Racks,X39_Nozzle,X39_Special} from './aceModel39Layout.ts'
import {buildObsidian} from './aceModel39Geometry.ts'
import {obsidianPanels,obsidianFin} from './aceModel39Panels.ts'
import {X01_Racks,X01_Nozzle,X01_Special,x01Tip} from './aceModel01Layout.ts'
import {buildRelic} from './aceModel01Geometry.ts'
import {relicPanels,relicFin,titaniumLight,blueGlass} from './aceModel01Panels.ts'
import {radiatorTravel,relicChamber,relicExhaust} from './aceModel01Heat.ts'

const V=T.Vector3
const standard=(color:number,metalness=.45,roughness=.44)=>new T.MeshStandardMaterial({
  color,metalness,roughness,side:T.DoubleSide,envMapIntensity:.66
})
function throat(){
  return new T.ShaderMaterial({
    uniforms:{heat:{value:0},clock:{value:0}},
    vertexShader:`
      varying vec2 aperture;
      void main(){
        aperture=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float heat,clock;
      varying vec2 aperture;
      void main(){
        vec2 p=abs(aperture);
        float r=pow(pow(p.x,3.4)+pow(p.y,3.1),.30);
        float flame=pow(max(0.,1.-r),1.35);
        float mixflow=.79+.09*sin(37.*p.x+clock*3.5)+.14*cos(19.*p.x-10.*p.y+clock*2.8);
        float core=heat*(.19+flame*1.65)*mixflow;
        float rings=.12+.043*cos(53.*r-clock*5.);
        vec3 color=vec3(.03,.008,.005)+vec3(1.42,.052,.01)*max(0.,1.-r)*heat
          +vec3(.47,.086,.028)*rings*heat
          +vec3(1.47,.91,.16)*core*core+vec3(1.9,2.,2.1)*pow(core,4.);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}
const heatPlume=(round:boolean)=>{
  const p=exhaust()
  // XF-27 has shallow rectangular expansion ramps, XF-39 round petals.
  p.material.fragmentShader=p.material.fragmentShader
    .replace('vec3(.104,.218,.73)',round?'vec3(1.48,.022,.004)':'vec3(1.24,.098,.017)')
    .replace('vec3(.465,.608,1.)','vec3(1.61,.46,.105)')
  if(!round)p.material.fragmentShader=p.material.fragmentShader
    .replace('float r=length(p.xy)/','float r=pow(pow(abs(p.x),3.8)+pow(abs(p.y),3.8),1./3.8)/')
  return p
}
export function flagship(a:RaidPlane){return !!a.zf&&a.aceMark===2}

export class FlagshipModel extends T.Group{
  // The inherited model key is a scale hint to the legacy wreckage renderer.
  // No Raven mesh, decals, weapons or controls are instantiated here.
  readonly model='raven' as const
  readonly plumes:ReturnType<typeof heatPlume>[]
  private flares:T.Sprite[]=[]
  private lamps:T.Sprite[]=[]
  private kit:ReturnType<typeof buildAirframe>&{animate?:(a:RaidPlane,t:number)=>void}
  private textures:T.Texture[]=[]
  private heat=throat()
  private wear=new T.Vector4()
  private breaches=components.map(()=>new T.Vector4())
  private shellDamage={value:0}
  private twin=[gameProp().clone(),gameProp().clone()]
  private stores:ReturnType<typeof gameProp>[]
  private stock=''
  private wreckGeos:T.BufferGeometry[]=[]
  private readonly variant:27|39|1
  private readonly worldToHull=new T.Matrix4()
  private readonly radiator={value:0}
  private readonly r7:boolean
  constructor(glow:T.Texture,light:Radiance,variant:27|39|1=27,r7=false){
    super()
    this.r7=r7
    this.variant=variant
    const obsidian=variant===39,relic=variant===1
    this.name=relic?'XF-01 余烬':obsidian?'XF-39 折锋·黑曜':'XF-27 折锋'
    this.plumes=[heatPlume(variant!==27),heatPlume(variant!==27)]
    if(relic)for(const p of this.plumes)p.material.fragmentShader=relicExhaust
    const racks=relic?X01_Racks:obsidian?X39_Racks:XF_Racks
    this.stores=racks.map(()=>gameProp().clone())
    const maps=relic?relicPanels():obsidian?obsidianPanels():panels()
    const {ink,relief,belly}=maps
    this.textures.push(ink,relief,belly)
    const skin=relic?standard(0xffffff,.8,.78):standard(0xffffff,.34,.48)
    skin.map=ink;skin.bumpMap=relief;skin.bumpScale=relic?.042:.018
    if('finish' in maps&&maps.finish instanceof T.Texture){skin.roughnessMap=maps.finish;this.textures.push(maps.finish)}
    const glass=relic?standard(0x162749,.38,.075):standard(0xe79a31,.62,.134)
    glass.transparent=true;glass.depthWrite=false;glass.opacity=.72;glass.side=T.FrontSide
    glass.emissive.setHex(relic?0x02070c:0x471b02)
    const finMaterials=[-1,1].map(side=>{
      const tex=relic?relicFin(side):obsidian?obsidianFin(side):finSkin(side),fin=standard(0xffffff,.3,.48)
      fin.map=tex;this.textures.push(tex)
      return fin
    })
    const wearBounds=relic?new T.Vector4(-10.541,1.15,5.062,18.18):obsidian?new T.Vector4(-8.4,1.24,4.55,12):new T.Vector4(-6.75,1.04,3.44,9.8)
    for(const mat of [skin,glass,...finMaterials]){
      mat.customProgramCacheKey=()=>(relic?'xf01:':'xf27:')+(mat===glass?'canopy':mat===skin?'coating':'fin')
      mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,light.uniforms)
        const canopy=relic?blueGlass:canopyLight
        shader.fragmentShader=reflectionInputs+shader.fragmentShader.replace('#include <opaque_fragment>',mat===glass?canopy:relic?titaniumLight:enamelLight)
        if(mat===glass)return
        shader.uniforms.wear={value:this.wear}
        shader.uniforms.shellDamage=this.shellDamage
        shader.uniforms.wearBounds={value:wearBounds}
        shader.uniforms.breaches={value:this.breaches}
        shader.vertexShader='varying vec3 panelPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npanelPoint=position;')
        shader.fragmentShader='varying vec3 panelPoint;\n'+wearInputs+shader.fragmentShader
          .replace('#include <color_fragment>','#include <color_fragment>\n'+surfaceWear)
        if(mat===skin){
          shader.uniforms.underwing={value:belly}
          shader.vertexShader='attribute float lowerSkin; varying float lower;\n'+shader.vertexShader
            .replace('panelPoint=position;','panelPoint=position; lower=lowerSkin;')
          shader.fragmentShader='uniform sampler2D underwing; varying float lower;\n'+shader.fragmentShader
            .replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(underwing,vMapUv).rgb,smoothstep(.18,.68,lower));')
            .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=.088*diffuseColor.rgb;')
          if(relic)shader.fragmentShader=shader.fragmentShader
            .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
              metalnessFactor=.17+.753*texelRoughness.b;
              diffuseColor.rgb*=mix(.33,1.,texelRoughness.r);
              roughnessFactor=clamp(roughnessFactor+.17*soot-.127*bare,.164,.89);
              metalnessFactor=mix(metalnessFactor,.892,bare);`)
        }
        if(relic){
          shader.uniforms.worldToHull={value:this.worldToHull}
          shader.uniforms.radiator=this.radiator
          shader.fragmentShader='uniform float radiator;\n'+shader.fragmentShader
          shader.vertexShader='uniform mat4 worldToHull;\n'+shader.vertexShader
            .replace('panelPoint=position;','panelPoint=(worldToHull*modelMatrix*vec4(position,1.)).xyz;')
        }
      }
    }
    const build=relic?buildRelic:obsidian?buildObsidian:buildAirframe
    if(relic)this.heat.fragmentShader=relicChamber
    else if(obsidian)this.heat.fragmentShader=this.heat.fragmentShader.replace('pow(pow(p.x,3.4)+pow(p.y,3.1),.30)','length(p)')
    this.kit=build(this,{
      skin,glass,metal:standard(relic?0x858891:0x626871,.75,.39),chrome:standard(0xcbd5db,.78,.28),
      pad:standard(0x212832,.57),charcoal:standard(0x1e2530,.33,.55),
      bronze:obsidian?standard(0xffbe45,.49,.29):standard(relic?0x948071:0xe4a354,.72,.31),edge:standard(0x363d4a,.63),red:standard(relic?0x883631:0xe52818,.21,.44),
      white:standard(0xe5ebdc,.26,.5),dark:standard(0x06080a,.06,.83),lit:this.heat
    },finMaterials,r7)
    for(let i=0;i<2;i++){
      const side=i?1:-1
      const halo=(color:number)=>{
        const sprite=new T.Sprite(new T.SpriteMaterial({map:glow,color,depthWrite:false,blending:T.AdditiveBlending,transparent:true}))
        this.add(sprite)
        return sprite
      }
      this.flares.push(halo(relic?0xdca68e:0xff7226))
      const lamp=halo(side===1?0x51f9f6:0xff4422)
      if(obsidian)lamp.position.set(12*side,.62,-5.36)
      else lamp.position.set(9.81*side,.44,3.76)
      this.lamps.push(lamp)
      this.add(this.plumes[i])
      this.twin[i].scale.copy(storeSize('twin'))
      this.kit.rails[i].add(this.twin[i])
    }
    for(let i=0;i<this.stores.length;i++){
      const prop=this.stores[i]
      prop.position.set(...racks[i]);prop.visible=false
      this.add(prop)
    }
  }
  detail(pixels:number){this.kit.detail.visible=pixels>51}
  update(a:RaidPlane,t:number,_humidity?:number,_light?:T.Color,_sheet?:number,sites?:Scars){
    this.position.copy(a);this.rotation.set(a.pitch,a.yaw,a.bank+a.spin,'YXZ')
    const relic=this.variant===1,obsidian=this.variant===39
    if(relic){
      this.updateMatrix()
      this.worldToHull.copy(this.matrix).invert()
      this.radiator.value=this.r7?radiatorTravel(a):0
    }
    const stage=a.stage??1,burn=a.vectorBurn??0
    this.wear.set(a.port,a.starboard,a.engine,a.tail)
    this.shellDamage.value=a.hull
    for(const [i,part] of components.entries()){
      const site=sites?.[part],p=this.breaches[i]
      if(site)p.set(site.x,site.y,site.z,.3+.076*Math.sqrt(site.power)+.33*a[part])
      else p.w=0
    }
    const stock=a.stock??''
    if(stock!==this.stock){
      for(const [i,p] of this.stores.entries()){
        const id=cardFor(stock[i])
        p.visible=!!id&&id!=='twin'
        if(id)p.scale.copy(storeSize(id))
      }
      this.stock=stock
    }
    const departure=a.departure?t*60-a.departure:60
    const released=a.missile==='twin'&&departure>=0&&departure<16
    const open=released?1-T.MathUtils.smoothstep(departure,3,16):T.MathUtils.smoothstep(a.frostWindup??0,0,14)
    const jitter=.991+.015*Math.sin(t*73)+.013*Math.cos(t*48)
    const surge=a.drive?.leg==='burn'||a.drive?.leg==='point'?burn:0
    const preheat=a.drive?.leg==='load'?.37+.21*Math.sin(t*32):0
    const pulse=Math.max(0,.29+.25*a.throttle+.55*a.surge+.12*burn+.74*surge+preheat)*(1-a.engine*.63)*jitter
    this.heat.uniforms.heat.value=pulse*1.22
    this.heat.uniforms.clock.value=t
    for(let i=0;i<2;i++){
      const side=i?1:-1
      const {flaps,nozzles,rails,doors,brakes}=this.kit
      const wing=i?a.starboard:a.port
      const turn=T.MathUtils.clamp(a.rollVelocity,-2,2)*.103
      flaps[i*2].rotation.x=(a.flaps?-.18:0)+(.066*a.lift-side*turn)*(1-wing)
      flaps[i*2+1].rotation.x=T.MathUtils.clamp(a.pitchVelocity*.31+.047*a.lift-side*turn*.52,-.34,.34)*(1-.6*a.tail)
      brakes[i].rotation.x=-Math.min(.91,(stage===3?.49:stage===2?.22:0)+.31*burn+.14*Math.max(0,-a.throttle))
      doors[i].rotation.z=side*1.41*open
      rails[i].position.y=(relic?X01_Special:obsidian?X39_Special:XF_Special)[i][1]+(1-open)*.76
      rails[i].visible=open>.02
      this.twin[i].visible=!released&&stock.includes('D')
      const nozzle=nozzles[i]
      const available=!a.modules?.vector.disabled
      nozzle.rotation.x=available?-burn*.35-a.pitchVelocity*.064-side*turn*.21:0
      nozzle.rotation.y=available?.09*burn*(a.vectorSide??0)-.021*(a.drive?.yaw??0):0
      const plume=this.plumes[i],shine=this.flares[i]
      // Only the visibly damaged engine coughs. No random numbers, so a
      // replay keeps exactly the same reheat interruptions and flameouts.
      const impact=sites?.engine
      const damage=this.r7&&impact&&impact.x*side>0?T.MathUtils.smoothstep(a.engine,.08,.63):0
      const sputter=1-damage*(.29+.59*T.MathUtils.smoothstep(Math.sin(t*19)+.5*Math.sin(t*53),-.27,.72))
      plume.position.set(0,0,(relic?X01_Nozzle:obsidian?X39_Nozzle:XF_Nozzle)[2]-nozzle.position.z).applyQuaternion(nozzle.quaternion).add(nozzle.position)
      plume.quaternion.copy(nozzle.quaternion)
      plume.scale.set(1.79,.897,(1.22+1.37*Math.max(a.throttle,0)+8.5*a.surge+1.2*burn)*jitter)
      if(obsidian)plume.scale.multiplyScalar(1.24).setY(2.22)
      if(relic)plume.scale.set(1.846,1.846,plume.scale.z*(1.25+.313*a.surge+.9*surge)*sputter)
      const u=plume.material.uniforms
      u.heat.value=(.091+.109*a.throttle+.76*a.surge+.15*burn+.46*surge+preheat)*(1-a.engine*.75)*sputter
      u.boost.value=a.surge;u.clock.value=t+i*.57
      plume.visible=u.heat.value>.01
      shine.position.copy(plume.position);shine.scale.set(2.04+3.21*pulse,.95+2.84*pulse,1)
      if(obsidian)shine.scale.setScalar(2.61+4.46*pulse)
      if(relic)shine.scale.setScalar(1.86+2.913*pulse)
      shine.material.opacity=Math.min(1,(relic?.274:.69)*pulse*sputter)
      this.lamps[i].scale.setScalar(t%.96<.093?.83:.31)
      if(relic){
        this.lamps[i].position.set(...x01Tip(a.sweep??0,side))
        this.lamps[i].scale.multiplyScalar(.49)
      }
    }
    this.kit.animate?.(a,t)
    return true
  }
  // Freeze each moving panel in aircraft coordinates at this breakup. The
  // existing fragment slicer can then split the new model at its real pose.
  get skinPanels(){
    this.updateMatrixWorld(true)
    const inv=this.matrixWorld.clone().invert()
    return [...this.kit.meshes,...this.stores.filter(p=>p.visible)].map(mesh=>{
      const full=mesh.geometry.clone().applyMatrix4(inv.clone().multiply(mesh.matrixWorld))
      if(!full.index)full.setIndex(Array.from({length:full.attributes.position.count},(_,i)=>i))
      this.wreckGeos.push(full)
      return {mesh,full}
    })
  }
  releaseWreck(){
    for(const g of this.wreckGeos)g.dispose()
    this.wreckGeos.length=0
  }
  retire(){
    const materials=new Set<T.Material>(),geometries=new Set<T.BufferGeometry>()
    this.traverse(m=>{
      if(m instanceof T.Mesh||m instanceof T.Sprite){
        if(this.stores.includes(m as typeof this.stores[number])||this.twin.includes(m as typeof this.twin[number]))return
        materials.add(m.material)
        if(m instanceof T.Mesh)geometries.add(m.geometry)
      }
    })
    for(const m of materials)m.dispose()
    for(const g of geometries)g.dispose()
    this.releaseWreck()
    for(const t of this.textures)t.dispose()
  }
}
export class XF27 extends FlagshipModel{
  constructor(glow:T.Texture,light:Radiance){super(glow,light,27)}
}
export class XF39 extends FlagshipModel{
  constructor(glow:T.Texture,light:Radiance){super(glow,light,39)}
}
export class XF01 extends FlagshipModel{
  constructor(glow:T.Texture,light:Radiance,r7=false){super(glow,light,1,r7)}
}
