import {since} from './rules.ts'
import * as T from 'three'
import type {Weather} from '../weather.ts'
import {sun} from '../weather.ts'
import type {Radiance} from '../radiance.ts'
import type {Raid} from './types.ts'
import {shapeSky,shapeWater,shapeLand} from './stormSky.ts'
import {eclipseBearing} from './stormEclipse.ts'

// The weather density, map, team sight lines and cloud shadows are unchanged.
// Only the direction of the rendering sun and the light it scatters change.
const day=sun.clone(),evening=new T.Vector3(.21,.112,.97).normalize()
const studioSun=new T.Vector3(Math.sin(.559),.177,Math.cos(.559)).normalize()

// Thin forks use a hand-set fractal path with a luminous inner channel. Bake
// once to a 2D angular stamp. Nothing is generated from the display frame rate.
function lightning(){
  const el=document.createElement('canvas')
  el.width=el.height=512
  const g=el.getContext('2d')!
  let seed=1103
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  g.lineJoin='round'
  function branch(x:number,y:number,u:number,v:number,depth:number){
    const path=new Path2D()
    path.moveTo(x,y)
    function line(x:number,y:number,u:number,v:number,n:number){
      if(n<=0){path.lineTo(u,v);return}
      const a=(x+u)*.5+(random()-.5)*.42*Math.abs(v-y)
      const b=(y+v)*.5+(random()-.5)*.19*Math.abs(v-y)
      line(x,y,a,b,n-1)
      if(depth>0&&n>=3&&n<=5&&random()<.35){
        const side=random()<.5?-1:1
        branch(a,b,a+side*(32+85*random())*depth/2,b+(42+random()*63)*depth/2,depth-1)
      }
      line(a,b,u,v,n-1)
    }
    line(x,y,u,v,depth+5)
    g.lineWidth=depth===2?2.1:depth?1.05:.72
    g.shadowColor='#88a9ff';g.shadowBlur=depth===2?8:3
    g.strokeStyle='rgba(255,255,255,'+[.37,.65,1][depth]+')'
    g.stroke(path)
  }
  branch(248,7,293,490,2)
  const tex=new T.CanvasTexture(el)
  return tex
}

export class StormFront {
  private state={value:new T.Vector4()}
  private bolt?:{value:T.Texture}
  private key?:T.DirectionalLight
  private fill?:T.HemisphereLight
  private armed=false
  private eclipse=false
  private seed?:number
  private direction=new T.Vector3()
  private previous=new T.Color()
  private palette(c:T.Color,a:number,b:number,d:number,advance:number){
    return c.setHex(advance<1?a:b).lerp(this.previous.setHex(advance<1?b:d),advance<1?advance:advance-1)
  }
  private install(scene:T.Scene){
    this.bolt={value:lightning()}
    const seen=new Set<T.Material>()
    scene.traverse(obj=>{
      if(obj instanceof T.DirectionalLight)this.key=obj
      if(obj instanceof T.HemisphereLight)this.fill=obj
      if(!(obj instanceof T.Mesh))return
      const m=obj.material
      if(!(m instanceof T.ShaderMaterial)||seen.has(m))return
      seen.add(m)
      const fs=m.fragmentShader
      if(fs.includes('uniform sampler2D sky,noiseTex;')){
        m.uniforms.raidFork=this.bolt!
        m.fragmentShader=shapeSky(fs)
      }else if(fs.includes('vec3 haze(vec3 color,vec3 d)')){
        const water=fs.includes('uniform sampler2D sky,mirror,chop;')
        m.fragmentShader=shapeLand(water?shapeWater(fs):fs)
      }else return
      m.uniforms.raidWeather=this.state
      m.needsUpdate=true
    })
  }
  begin(s:Raid,hangar=false){
    this.armed=since(s.config.rules,2)
    this.eclipse=since(s.config.rules,3)&&s.p[0].duel===true
    if(this.eclipse){
      if(!hangar&&this.seed!==s.config.seed){
        this.seed=s.config.seed
        this.direction.copy(eclipseBearing(this.seed))
      }
      sun.copy(hangar?studioSun:this.direction)
    }else if(this.armed)sun.copy(evening)
  }
  end(){
    if(this.armed)sun.copy(day)
  }
  update(s:Raid,scene:T.Scene,weather:Weather,light:Radiance,t:number,hangar:boolean){
    if(!this.armed){
      if(this.state.value.x){
        this.state.value.set(0,0,0,0)
        this.key?.color.setHex(0xffe5cc)
        this.fill?.color.setHex(0xe6f3ff)
        this.fill?.groundColor.setHex(0x7a827d)
        scene.fog?.color.setHex(0xbcd6ea)
      }
      return
    }
    if(!this.bolt)this.install(scene)
    const boss=s.p[0],stage=hangar?1:boss.stage??1
    const start=s.phase?.since
    const progress=stage===1?0:stage-1-(start===undefined?0:1-T.MathUtils.smoothstep(t-start/60,0,2.3))
    const squall=progress*.5
    const cycle=Math.floor((t+2.5)/7.9),age=t+2.5-cycle*7.9
    // A single, localized discharge every few seconds. No exposure jump,
    // no flickering global light, no dependence on wall time while paused.
    const flash=hangar?0:T.MathUtils.smoothstep(age,0,.12)*(1-T.MathUtils.smoothstep(age,.12,.95))
    const az=[.83,-.71,2.63,-1.51,1.55,-2.54][cycle%6]
    this.state.value.set(1,squall,flash*(.41+.59*squall),az)
    const u=weather.uniforms,r=light.uniforms
    if(since(s.config.rules,12)&&!s.network&&boss.relic){
      const sinceTransition=start===undefined?9:Math.max(0,t-start/60)
      const transBolt=!hangar&&stage>=2&&sinceTransition<.45?Math.sin(sinceTransition/.45*Math.PI)*.92:0
      const interval=4.9,cy=Math.floor((t+.22)/interval),dt=t+.22-cy*interval
      const pulse=T.MathUtils.smoothstep(dt,0,.14)*(1-T.MathUtils.smoothstep(dt,.16,1.15))
      const offset=[.83,-.64,-.48,.96,.55,-.98,1.21][cy%7]
      const boltAmt=Math.max(pulse*(hangar?.34:(.65+squall*.38)),transBolt)
      // Keep raidWeather.y (dusk) strictly within [0, 0.999] so pow(1.-dusk, 1.8) in r3Sun never produces NaN on D3D11/ANGLE GPUs.
      const dusk=Math.min(.999,Math.max(0,squall))
      this.state.value.set(2,dusk,boltAmt,Math.atan2(sun.x,sun.z)+offset)
      this.palette(u.cloudShade.value,0x101d3b,0x0c1836,0x161028,progress)
      this.palette(u.cloudTop.value,0xd69658,0x4c6aa8,0xb83628,progress)
      this.palette(r.zenithTint.value,0x9bcaff,0x78a9f5,0xae92bd,progress)
      this.palette(r.bounceTint.value,0x5a6c8e,0x375480,0x6b4f62,progress)
      this.palette(r.directTint.value,0xffcf88,0xffb36a,0xff7e46,progress).multiplyScalar(light.direct)
      if(this.key){
        this.palette(this.key.color,0xffce8a,0xffb478,0xff804c,progress)
        this.key.intensity*=1.16-.22*squall
      }
      if(this.fill){
        this.palette(this.fill.color,0xd4e6ff,0xb2d4ff,0xd0c2d4,progress)
        this.fill.groundColor.setHex(stage===3?0x5e4958:0x667488)
        this.fill.intensity*=hangar?1.75:1.45
      }
      if(scene.fog)this.palette(scene.fog.color,0x8aa0ba,0x596e90,0x7a4e61,progress)
      scene.environmentIntensity*=hangar?.94:stage===3?.72:.76
      return
    }
    if(this.eclipse){
      // Direct and indirect light follow the phases without pulsating the
      // aircraft or cockpit. Angular lightning never controls autoexposure.
      const interval=5.7,cycle=Math.floor((t+.18)/interval),dt=t+.18-cycle*interval
      const pulse=T.MathUtils.smoothstep(dt,0,.16)*(1-T.MathUtils.smoothstep(dt,.18,1.28))
      const offset=[.83,-.64,-.48,.96,.55,-.98,1.21][cycle%7]
      this.state.value.set(2,squall,pulse*(hangar?.34:.74+squall*.25),Math.atan2(sun.x,sun.z)+offset)
      this.palette(u.cloudShade.value,0x0d1b3b,0x091937,0x191533,progress)
      this.palette(u.cloudTop.value,0x976c56,0x4763ac,0xac392d,progress)
      this.palette(r.zenithTint.value,0x93caff,0x84bcff,0xafa9ed,progress)
      this.palette(r.bounceTint.value,0x5c6d8e,0x3d628b,0x6c627a,progress)
      this.palette(r.directTint.value,0xffc983,0xffb86a,0xff9251,progress).multiplyScalar(light.direct)
      if(this.key){
        this.palette(this.key.color,0xffc788,0xffb879,0xff9460,progress)
        this.key.intensity*=1.14-.24*squall
      }
      if(this.fill){
        this.palette(this.fill.color,0xd1e5ff,0xb7ddff,0xc8d6ff,progress)
        this.fill.groundColor.setHex(0x68778b)
        this.fill.intensity*=hangar?1.75:1.46
      }
      if(scene.fog)this.palette(scene.fog.color,0x7d98b5,0x637799,0x866982,progress)
      scene.environmentIntensity*=hangar?.94:.76
      return
    }
    this.palette(u.cloudShade.value,0x354d7c,0x1a395d,0x26336d,progress)
    this.palette(u.cloudTop.value,0xffc787,0x9ebfd5,0xffb36a,progress)
    this.palette(r.zenithTint.value,0xaacfff,0x8ab8fa,0x9999cc,progress)
    this.palette(r.bounceTint.value,0x45627a,0x3a566f,0x4b5068,progress)
    this.palette(r.directTint.value,0xffd39c,0xffbf87,0xff9c64,progress).multiplyScalar(light.direct)
    if(this.key)this.palette(this.key.color,0xffd39c,0xffc397,0xffaf7d,progress)
    if(this.fill){
      this.palette(this.fill.color,0xc5ddff,0xb0ceff,0xbccfff,progress)
      this.fill.groundColor.setHex(0x667383)
      this.fill.intensity*=hangar?1.46:1.28
    }
    if(scene.fog)this.palette(scene.fog.color,0x9bb2c4,0x869ab8,0x8e91ac,progress)
    scene.environmentIntensity*=hangar?.89:.8
  }
}
