import * as T from 'three'
import type {Raid,RaidContact,RaidPlane,RaidRound} from './types.ts'
import {position,orientation,HZ} from '../core.ts'
import {gameProp,storeSize} from '../airframe.ts'
import {LaserBeams,beamOf} from '../beam.ts'
import {MissileExhaust,motorLight} from '../missileExhaust.ts'
import {GunFlash,gunTracers,roundStyle,shotAppearance} from '../gunFlash.ts'
import {beltIndex} from '../gunSmoke.ts'
import {muzzle} from '../gunMount.ts'
import type {Gun} from '../catalog.ts'
import type {Scars} from '../impactResponse.ts'
import {Puffs,Trails} from './visualPlumes.ts'
import {StormFlow} from './stormFlow.ts'
import {StormPyro} from './stormPyro.ts'
import {XF_Muzzle,XF_Nozzle} from './aceModelLayout.ts'
import {X39_Muzzle,X39_Nozzle} from './aceModel39Layout.ts'
import {since} from './rules.ts'
import {maxLife} from './ace.ts'
import {X01_Muzzle,X01_Nozzle,x01Fin,x01Point} from './aceModel01Layout.ts'

const V=T.Vector3
const portOf=(a:RaidPlane,lane=-1,gun=a.gun)=>a.aceMark===2&&gun!=='pod'?
  new V(...(a.relic?X01_Muzzle:a.duel?X39_Muzzle:XF_Muzzle)).applyQuaternion(orientation(a)).add(a):muzzle(a,lane,gun)
// Special ammunition owns its light and trail. The XF-01's salvo also
// uses the regular solid missile model and motor at close range.
const separateFX=(q:RaidRound|RaidContact)=>q.special==='salvo'||q.special==='lance'||q.special==='sun'||q.special==='fence'
const seed=(n:number)=>{const v=Math.sin(n*11.06+.79)*51776.48;return v-Math.floor(v)}
type Burn={time:number,hit:RaidContact,v:T.Vector3}
type Flare={time:number,p:T.Vector3,q:T.Quaternion,v:T.Vector3}
type Puff={time:number,p:T.Vector3,r:number,kind?:'spark'|'pulse'}

// Snapshots are sampled in simulation ticks. A seek clears this short
// history and replays it without touching inputs or the real world state.
export class RaidEffects {
  sites:Scars[]=[]
  private deaths:number[]=[]
  private burns:Burn[]=[]
  private flares:Flare[]=[]
  private vents:Puff[]=[]
  private trails=new Trails()
  private flow=new StormFlow()
  private pyro?:StormPyro
  private hot=new Puffs(true)
  private smoke=new Puffs(false)
  private motors=new MissileExhaust()
  private flashes=Array.from({length:3},()=>new GunFlash())
  private beams=Array.from({length:3},()=>new LaserBeams())
  private tracers=gunTracers()
  private rounds=Array.from({length:32},()=>gameProp(false).clone())
  private layer=new T.Group()
  private ordinal=new Map<number,number>()
  private transform=new T.Object3D()
  private light=new T.Color()
  private temp=new V()
  private origin=new V()
  private end=new V()
  private axis=new V()
  constructor(scene:T.Scene){
    this.tracers.frustumCulled=false
    this.tracers.renderOrder=6
    this.tracers.setColorAt(0,this.light)
    this.layer.add(this.hot,this.smoke,this.tracers,this.motors,this.trails,this.flow,...this.flashes,...this.beams,...this.rounds)
    scene.add(this.layer)
  }
  age(i:number,t:number){return t-(this.deaths[i]??-1e6)}
  reset(){
    this.deaths=[];this.sites=[];this.burns=[];this.flares=[];this.vents=[]
    this.trails.reset();this.flow.reset();this.pyro?.reset();this.ordinal.clear()
  }
  record(s:Raid){
    const t=s.tick/HZ
    this.flow.record(s)
    if(s.p[0].duel&&!this.pyro&&(!s.p[0].life||s.events.some(e=>e.type==='flare'&&e.actor===0))){
      this.pyro=new StormPyro()
      this.layer.add(this.pyro)
    }
    for(let i=0;i<s.p.length;i++){
      const a=s.p[i]
      if(!a.life){
        if(this.deaths[i]===undefined){
          // Seeking into a late frame must not trigger a second explosion.
          const here=s.events.some(e=>e.target===i&&(e.type==='kill'||e.type==='crash'))
          this.deaths[i]=here?t:t-10
        }
      }else if(s.tick%2===0){
        const strength=Math.max(a.engine*1.3,a.hull*.9,a.port*.73,a.starboard*.73)
        if(strength>.21){
          const side=a.hitPart==='port'?-1:a.hitPart==='starboard'?1:0
          const nozzle=a.relic?X01_Nozzle:a.duel?X39_Nozzle:XF_Nozzle
          const at=a.aceMark===2?(side?(a.relic?new V(...x01Point(a.sweep??0,side,12,.39,2.4)):
            a.duel?new V(side*7.45,.38,-1.5):new V(side*6.25,.26,3.5)):
            new V((s.tick%4?-1:1)*nozzle[0],nozzle[1],nozzle[2])):new V(side*3,.12,side?2:6)
          const p=at.applyQuaternion(orientation(a)).add(position(a))
          this.vents.push({time:t,p,r:strength})
        }
      }
      if(a.life&&since(s.config.rules,10)&&a.relic&&a.modules&&s.tick%3===0){
        const q=orientation(a),pos=position(a)
        const emit=(local:[number,number,number],r:number)=>
          this.vents.push({time:t,p:new V(...local).applyQuaternion(q).add(pos),r})
        if(a.modules.radar.disabled)emit([0,.2,-10.5],.65)
        if(a.modules.control.disabled)emit(x01Fin(a.sweep??0,1,4.02,2.7,11.2),.65)
        if(a.modules.vector.disabled)emit([X01_Nozzle[0]*(s.tick%6?1:-1),X01_Nozzle[1],X01_Nozzle[2]],.78)
      }
      if(a.life&&since(s.config.rules,12)&&!s.network&&a.relic){
        const q=orientation(a),pos=position(a)
        const stage3=(s.phase?.index??0)>=2||(a.stage??1)>=3
        if((stage3&&Math.abs(a.normalG)>12||!!a.drive&&(a.vectorBurn??0)>.36)&&s.tick%2===0){
          for(const side of [-1,1]){
            this.vents.push({time:t,p:new V(side*X01_Nozzle[0],X01_Nozzle[1],X01_Nozzle[2]+1.2).applyQuaternion(q).add(pos),r:1,kind:'pulse'})
          }
        }
        const maxHp=maxLife(s.config,0)
        if(a.life/maxHp<.20&&s.tick%4===0){
          const side=s.tick%8?1:-1
          this.vents.push({time:t,p:new V(side*2.2,.25,6+seed(s.tick)*4).applyQuaternion(q).add(pos),r:.9,kind:'spark'})
        }
      }
    }
    for(const e of s.events)if(e.type==='flare'){
      const a=s.p[e.actor]
      if(a.duel)this.pyro!.deploy(a,t)
      else this.flares.push({time:t,p:position(a),v:new V(a.vx,a.vy,a.vz),q:orientation(a)})
    }
    for(const h of s.contacts){
      if(h.airburst)continue // One cloud per detonation, never an extra explosion per affected aircraft.
      const a=s.p[h.target]
      if(!a&&h.gun==='laser'&&s.tick%4)continue
      this.burns.push({time:t,hit:{...h},v:a?new V(a.vx,a.vy,a.vz):new V()})
      if(a&&h.part&&h.power&&h.lx!==undefined&&h.ly!==undefined&&h.lz!==undefined){
        const old=this.sites[h.target]?.[h.part]
        if(!old||old.power<h.power)this.sites[h.target]={...this.sites[h.target],
          [h.part]:{x:h.lx,y:h.ly,z:h.lz,power:h.power,tick:s.tick}}
      }
    }
    for(const q of s.projectiles){
      if(separateFX(q))continue
      if(q.kind==='chaser')this.trails.record(q,s.tick,s.p[q.owner].aceMark===2&&q.card==='twin')
      else if(q.born===s.tick){
        this.ordinal.set(q.id,beltIndex(s.p[q.owner],q.gun??'classic',s.tick))
        if(this.ordinal.size>256)this.ordinal.delete(this.ordinal.keys().next().value!)
      }
    }
    while(this.burns.length&&t-this.burns[0].time>1.2)this.burns.shift()
    while(this.flares.length&&t-this.flares[0].time>2.4)this.flares.shift()
    while(this.vents.length&&t-this.vents[0].time>1.7)this.vents.shift()
  }
  private stroke(start:T.Vector3,end:T.Vector3,gun:Gun,id:number,attached:boolean,talon=false){
    const g=this.tracers,k=g.count
    if(k>=g.instanceMatrix.count)return
    const spec=roundStyle(gun,this.ordinal.get(id)??1)
    const span=start.distanceTo(end)
    if(span<.01)return
    const length=attached?span:Math.min(span,spec.length*(spec.luminous?1.9:1)*(talon?1.23:1))
    const m=this.transform
    m.position.copy(end).lerp(start,.5*length/span)
    m.lookAt(end)
    const width=spec.width*(talon?1.32:1)
    m.scale.set(width,width,length)
    m.updateMatrix()
    g.setMatrixAt(k,m.matrix)
    g.setColorAt(k,this.light.set(talon?0xff8b49:spec.tint).multiplyScalar(spec.light*(talon?1.35:1)))
    g.geometry.attributes.attached.setX(k,Number(attached))
    g.geometry.attributes.luminous.setX(k,Number(spec.luminous))
    g.count++
  }
  private round(q:RaidRound,index:number,a:RaidPlane,tick:number,eye:T.Vector3){
    const age=tick-q.born,dir=this.axis.set(q.dx,q.dy,q.dz)
    const end=this.end.copy(q)
    if(q.kind==='bolt'){
      if(age<1)return
      const gun=q.gun??a.gun
      const start=age===1?portOf(a,q.lane,gun):this.origin.copy(end).addScaledVector(dir,-q.pace*2)
      this.stroke(start,end,gun,q.id,age===1,q.special==='talon')
      return
    }
    const model=this.rounds[index]
    if(!model)return
    const kind=q.card??a.missile
    const frost=a.aceMark===2&&kind==='twin'
    const range=eye.distanceTo(end)
    model.geometry=gameProp(frost&&range<110).geometry
    model.visible=true
    model.position.copy(end)
    model.scale.copy(storeSize(kind))
    model.lookAt(this.temp.copy(end).sub(dir))
    const nozzle=end.addScaledVector(dir,-model.scale.z*1.46)
    const power=motorLight(kind,age,(q as {engineOn?:boolean}).engineOn)
    this.motors.emit(model,nozzle,kind,age,q.id,power)
    if(frost){
      // Preserve a readable missile silhouette at the 10 m chase camera.
      const size=.83+6.37*T.MathUtils.smoothstep(range,23,240)
      this.hot.addPoint(nozzle,size,1,.32,.064,.81*power)
      this.hot.addPoint(nozzle,size*.39,1,.91,.67,1.7*power)
      this.hot.addPoint(nozzle.addScaledVector(dir,-.85),size*.28,1,.66,.25,1.37*power)
    }else this.hot.addPoint(nozzle,1.6,1,.73,.25,power)
  }
  private gun(a:RaidPlane,i:number,tick:number){
    if(!a.life)return
    const q=orientation(a),flashes=this.flashes[i>>1],gun=a.gun
    const beam=beamOf(a)
    if(beam){
      const from=muzzle(a),end=this.end.copy(beam)
      this.beams[i>>1].emit(from,end)
      this.hot.addPoint(from,1,.62,.95,1,.89)
      if(beam.hit)this.hot.addPoint(end,4.3,1,.88,.73,1.7)
    }else if(a.flash&&gun!=='laser'){
      const port=portOf(a),{size,life}=shotAppearance(gun,a.flash,a.flash>=3?gun==='heavy'?16:2:undefined,a)
      this.hot.addPoint(port,1.6*size,1,.71,.29,life)
      if(a.aceMark===2){
        this.hot.addPoint(port,4.4*size,1,.38,.16,.62*life)
        this.smoke.addPoint(port,2.2*size,.66,.62,.57,.20*life)
      }
      flashes.emit(port,q,gun,size*(a.aceMark===2?1.35:1),life,a.shots,true)
    }
    if(a.podFlash)for(const side of [-1,-2]){
      const port=muzzle(a,side,'pod')
      flashes.emit(port,q,'pod',.72,a.podFlash>1?.92:.35,tick+side)
    }
  }
  private hit(b:Burn,t:number,cam:T.Camera,px:number){
    const age=t-b.time,h=b.hit,heavy=h.kind==='chaser',water=h.surface==='water'
    const life=heavy?.85:water?.75:h.gun==='laser'?.16:.42
    if(age<0||age>life)return
    const f=age/life,fade=1-f
    const p=this.origin.copy(h).addScaledVector(b.v,(1-Math.exp(-age*5))/5)
    const pxScale=cam.position.distanceTo(p)/px
    const r=heavy?9:water?2:h.gun==='laser'?.5:2.4
    if(!water)this.hot.addPoint(p,Math.max(r*2,Math.min(pxScale*(heavy?36:19),28)),1,.59,.25,fade**3*2)
    if(h.gun==='laser')return
    if(!age&&!heavy&&!separateFX(h))this.stroke(this.temp.set(h.fromX,h.fromY,h.fromZ),p,h.gun??'classic',h.id,false)
    const size=(1+f*4)*r
    this.smoke.addPoint(p,size,water?.84:.26,water?.9:.28,water?.93:.31,.52*fade)
    for(let j=0;j<(heavy?18:6);j++){
      const k=h.id+j*8
      const tip=this.temp.set(seed(k)*2-1,seed(k+1)*2-(water?0:.77),seed(k+2)*2-1)
        .multiplyScalar((heavy?27:water?12:17)*age).add(p)
      tip.y-=age*age*9.8
      if(water)this.smoke.addPoint(tip,(1+age)*1.4,.71,.83,.93,.64*fade)
      else{
        this.hot.addPoint(tip,Math.max(heavy?2:.64,Math.min(pxScale*4.6,4)),1,.43+seed(k+3)*.41,.11,1.4*fade)
        if(heavy)this.smoke.addPoint(tip,size*.28,.15,.18,.21,.43*fade)
      }
    }
  }
  private fire(a:RaidPlane,age:number,id:number){
    if(age<0||age>3.6)return
    const p=this.origin.copy(a),f=age/3.6,fade=1-f
    if(!a.crashed)p.addScaledVector(this.axis.set(a.vx,a.vy,a.vz),.06*(1-Math.exp(-age*3)))
    const size=3+24*(1-Math.exp(-age*4))
    this.hot.addPoint(p,size*2.36,1,.46,.13,Math.exp(-age*4)*3.25)
    for(let j=0;j<60;j++){
      const k=id*306+j*9
      const d=this.temp.set(seed(k)-.5,seed(k+1)-.38,seed(k+2)-.5).multiplyScalar(size*(.38+age*.32)).add(p)
      d.y+=age*(1.2+seed(k+3)*2)
      const heat=Math.max(0,1-age/(.4+.76*seed(k+4)))
      const radius=size*(.23+.54*seed(k+5))
      this.smoke.addPoint(d,radius,.128+heat*.71,.136+heat*.21,.141+heat*.042,fade*.68)
      if(heat>0)this.hot.addPoint(d,radius*1.54,1,.23+heat*.33,.027+heat*.12,1.17*heat)
      if(age<2){
        d.set(seed(k+6)-.5,seed(k+7)-.46,seed(k+8)-.5)
          .multiplyScalar(98*(1-Math.exp(-age*1.7))).add(p)
        d.y-=11*age*age
        this.hot.addPoint(d,1+seed(k+1)*2,1,.39,.075,(1-age*.5)*1.6)
      }
    }
  }
  private flare(f:Flare,t:number){
    const age=t-f.time
    for(let j=0;j<12;j++){
      const k=16*j,a=age-.2*seed(k+6)
      if(a<=0||a>2)continue
      const out=(j%2?-1:1)*(24+seed(k)*58)
      for(let tail=0;tail<6;tail++){
        const h=a-tail*.045
        if(h<0)break
        const p=this.temp.set(out*h,(seed(k+2)-.5)*37*h,4+h*6).applyQuaternion(f.q)
          .add(f.p).addScaledVector(f.v,.37*(1-Math.exp(-2.32*h)))
        p.y-=h*h*5
        const fade=1-a*.5
        if(!tail){
          this.hot.addPoint(p,8,1,.69,.19,1.48*fade)
          this.hot.addPoint(p,3.6,1,.9,.64,2*fade)
        }else this.smoke.addPoint(p,2.2+tail*.62,.68,.68,.65,.43*fade*(1-tail/6))
      }
    }
  }
  draw(s:Raid,c:T.Camera,h:number,t:number,hangar:boolean){
    this.layer.visible=!hangar
    if(hangar)return false
    const px=h*.5*c.projectionMatrix.elements[5]
    const traces=this.tracers
    traces.count=0
    this.motors.count=0
    for(const mesh of [...this.flashes,...this.beams])mesh.count=0
    let n=0
    if(t<=s.tick/HZ){
      for(const r of s.projectiles){
        if(separateFX(r)&&!(r.special==='salvo'&&s.p[r.owner].relic))continue
        this.round(r,n,s.p[r.owner],s.tick,c.position)
        if(r.kind==='chaser')n++
      }
      for(const [i,a] of s.p.entries())this.gun(a,i,s.tick)
    }
    for(;n<this.rounds.length;n++)this.rounds[n].visible=false
    this.trails.draw(c,t*HZ,this.smoke)
    this.flow.draw(s,c.position,t*HZ,this.smoke,this.hot)
    for(const b of this.burns)this.hit(b,t,c,px)
    for(const f of this.flares)this.flare(f,t)
    for(const cloud of this.vents){
      const age=t-cloud.time
      if(cloud.kind==='spark'){
        if(age>.38)continue
        const fade=1-age/.38
        this.hot.addPoint(cloud.p,2.6+age*9,.88,.95,1,fade*.95)
        this.smoke.addPoint(cloud.p,2.2+age*7,.65,.72,.82,.35*fade)
        continue
      }
      if(cloud.kind==='pulse'){
        if(age>.30)continue
        const fade=1-age/.30
        this.hot.addPoint(cloud.p,3.8+age*8,.65,.86,1,fade*.82)
        continue
      }
      if(age>1.63)continue
      const p=this.temp.copy(cloud.p)
      p.y+=age*3
      this.smoke.addPoint(p,3+age*8,.12,.13,.14,cloud.r*.67*(1-age/1.63))
    }
    for(const [i,a] of s.p.entries())if(!a.life&&!a.duel)this.fire(a,this.age(i,t),i)
    if(this.pyro&&s.p[0].duel)this.pyro.draw(s.p[0],t,this.age(0,t),c.position,this.hot,this.smoke)
    this.motors.flush()
    for(const b of this.beams)b.flush(h)
    for(const f of this.flashes)f.flush()
    traces.visible=!!traces.count
    if(traces.count){
      traces.material.uniforms.height.value=h
      traces.geometry.attributes.attached.needsUpdate=true
      traces.geometry.attributes.luminous.needsUpdate=true
      traces.instanceMatrix.needsUpdate=true
      traces.instanceColor!.needsUpdate=true
    }
    // The atmospheric pass preserves depth for near, high-contrast fire.
    const front=!s.p.some(a=>a.clouded)
    for(const g of [...this.beams,...this.flashes,traces,this.hot])g.layers.set(front?1:0)
    this.smoke.flush(px);this.hot.flush(px)
    return front&&(traces.visible||this.hot.visible||this.beams.some(b=>b.visible)||this.flashes.some(f=>f.visible))
  }
}
