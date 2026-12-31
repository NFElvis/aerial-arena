import {since} from './rules.ts'
import * as T from 'three'
import {orientation,position} from '../core.ts'
import type {Raid,RaidPlane} from './types.ts'
import {XF_Nozzle,XF_Special} from './aceModelLayout.ts'
import {X39_Nozzle} from './aceModel39Layout.ts'
import {X01_Muzzle,X01_Nozzle,x01Point,x01Tip} from './aceModel01Layout.ts'
import {radiatorTravel} from './aceModel01Heat.ts'
import type {Puffs} from './visualPlumes.ts'

const V=T.Vector3
const smooth=T.MathUtils.smoothstep
type Flight={jet:number,stage:number,sweep:number,x:number,z:number,innerX:number,innerZ:number,burn:number,vent:number,kick:number,heat:number,
  thrust:number,turn:number,skew:number,port:number,starboard:number}
type Stripe={tick:number,center:T.Vector3,out:T.Vector3,up:T.Vector3,density:number,flight?:Flight}
type WakeRing={tick:number,center:T.Vector3,right:T.Vector3,up:T.Vector3,dir:T.Vector3,intensity:number,jet?:boolean,break?:boolean}

// Moisture peels off the lifting surfaces in the aircraft's recorded pose.
// Once shed, a swirl follows its own world-space history. A paused frame,
// a skipped render and a rewind all address the same 60 Hz samples.
export class StormFlow extends T.Mesh<T.BufferGeometry,T.MeshBasicMaterial> {
  private track:Stripe[]=[]
  private rings:WakeRing[]=[]
  private passed=new Map<number,number>()
  private duel=false
  private relic=false
  private r7=false
  private lastMerge=-100
  private p=new V()
  private n=new V()
  private v=new V()
  private q=new T.Quaternion()
  private a=new V()
  private b=new V()
  private side=new V()
  private oldSide=new V()
  constructor(){
    const g=new T.BufferGeometry(),count=6*196*6,index=[]
    for(let i=0;i<count;i+=6)index.push(i,i+1,i+3,i+3,i+1,i+4,i+1,i+2,i+4,i+4,i+2,i+5)
    g.setIndex(index)
    for(const [key,size] of [['position',3],['color',4]] as const){
      g.setAttribute(key,new T.BufferAttribute(new Float32Array(count*size),size).setUsage(T.DynamicDrawUsage))
    }
    super(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
      forceSinglePass:true,toneMapped:false,depthWrite:false,fog:false}))
    this.renderOrder=4
    this.frustumCulled=false
    this.visible=false
  }
  reset(){this.track=[];this.rings=[];this.passed.clear();this.lastMerge=-100;this.visible=false}
  record(s:Raid){
    const boss=s.p[0]
    if(boss.aceMark!==2)return
    const tick=s.tick
    this.duel=boss.duel===true
    this.relic=boss.relic===true
    this.r7=since(s.config.rules,7)
    if(boss.life){
      const k=Math.max(smooth(boss.normalG,2,7.3),smooth(boss.load,.34,.95),
        smooth(boss.alpha,.18,.46)*.9,boss.vectorBurn??0)
      const q=orientation(boss)
      const density=this.duel?Math.max(.12+.23*boss.surge,smooth(Math.abs(boss.normalG),1.4,6.1),k)
          *smooth(boss.speed,57,126):k*smooth(boss.speed,93,168)
      const sample:Stripe={tick,center:position(boss),out:new V(1,0,0).applyQuaternion(q),
        up:new V(0,1,0).applyQuaternion(q),density}
      if(this.relic){
        const stage=boss.stage??1,sweep=boss.sweep??0
        const [x,,z]=x01Tip(sweep,1)
        const [innerX,,innerZ]=x01Point(sweep,1,12.66,.37,4.78)
        const elapsed=tick-(s.phase?.since??0)
        const deploy=stage>1?smooth(elapsed,0,18)*(1-smooth(elapsed,84,113)):0
        const heat=this.r7?radiatorTravel(boss):smooth(boss.vent??0,0,27)
        const vent=Math.max(deploy,heat*.87)
        const move=boss.tactics,age=move?tick-move.since:0
        const kick=move?.mode?(.38+.62*(1-smooth(age,39,104))):0
        const run=boss.run
        const turn=run?.leg==='reverse'?smooth(tick-run.since,0,14)*smooth(Math.abs(boss.normalG),1.5,6.3):0
        const dash=run?.leg==='extend'||run?.leg==='pass'||run?.leg==='attack'
        const thrust=dash?smooth(boss.speed,135,228)*(.42+.58*boss.surge):0
        const burn=Math.max(boss.surge,boss.vectorBurn??0,.74*kick)*(1-.68*boss.engine)
        const skew=.17*T.MathUtils.clamp(boss.rollVelocity/1.84,-1,1)
        // Capture each filament at the flight tick that shed it. On a
        // rewind, the early blue flame must not follow the current throttle.
        const jet=boss.drive&&(boss.drive.leg==='point'||boss.drive.leg==='burn')?boss.vectorBurn??0:0
        const superBoost=boss.drive&&stage>=3&&(Math.abs(boss.normalG)>=12||Math.abs(boss.alpha)>=.7)?1.31:1
        sample.flight={jet,stage,sweep,x,z,innerX,innerZ,burn,vent,kick,heat,thrust:Math.max(thrust,jet),turn,skew,port:boss.port,starboard:boss.starboard}
        sample.density=Math.min(1.45,Math.max(.19+.3*burn+.2*thrust,turn,kick,deploy,density,.61*smooth(Math.abs(boss.rollVelocity),1.4,3.4))*superBoost)
        if((move?.mode&&move.mode<15&&age===0||boss.drive?.ignition===tick||run?.leg==='reverse'&&tick-run.since===1)&&
          !this.rings.some(r=>r.break&&tick-r.tick<36)){
          const dir=new V(boss.vx,boss.vy,boss.vz).normalize()
          const intensity=.47+.53*Math.max(smooth(boss.speed,135,231),k)
          this.rings.push({tick,dir,right:sample.out,up:sample.up,center:sample.center,intensity,break:true})
        }
      }
      this.track.push(sample)
      if(this.track.length>(this.relic?196:this.duel?169:72))this.track.shift()
      // Condensation shed on a fast, close crossing. Use actual relative
      // velocity and first frame after closest approach, not camera distance.
      if(this.duel&&tick-this.lastMerge>52)for(let i=1;i<s.p.length;i++){
        const other=s.p[i]
        if(!other.life)continue
        const delta=this.p.subVectors(other,boss)
        if(delta.lengthSq()>92*92)continue
        const dv=this.v.set(other.vx-boss.vx,other.vy-boss.vy,other.vz-boss.vz)
        const closing=delta.dot(dv),relative=dv.lengthSq()
        if(relative<264**2||closing<0||closing>relative/60)continue
        this.lastMerge=tick
        const intensity=1-smooth(delta.length(),33,92)
        for(const a of [other,boss]){
          const dir=new V(a.vx,a.vy,a.vz).normalize()
          const right=new V(1,0,0).applyQuaternion(orientation(a))
          this.rings.push({tick,center:position(a),dir,right,up:right.clone().cross(dir),jet:true,intensity})
        }
        break
      }
    }
    while(this.rings.length&&this.rings[0].tick<tick-(this.relic?57:33))this.rings.shift()
    for(const [id,born] of this.passed)if(tick-born>50)this.passed.delete(id)
    for(const shot of s.projectiles){
      if(!shot.passed||shot.kind!=='chaser'||shot.closest>65||this.passed.has(shot.id)||!s.p[shot.target]?.life)continue
      this.passed.set(shot.id,tick)
      const dir=new V(shot.dx,shot.dy,shot.dz)
      const right=dir.clone().cross(new V(0,1,0)).normalize()
      this.rings.push({tick,center:new V(shot.x,shot.y,shot.z),dir,right,
        up:dir.clone().cross(right),intensity:1-smooth(shot.closest,24,65)})
    }
  }
  private ribbonPoint(s:Stripe,sign:number,tick:number,p:T.Vector3,lane:number){
    const dt=(tick-s.tick)/60,angle=sign*(dt*8-.25)
    this.v.crossVectors(s.out,s.up)
    if(s.flight){
      const f=s.flight
      // Each point keeps the sweep angle it had when shed. Old wakes
      // never move when the outer panels articulate or the camera cuts.
      const curl=dt*(.54+1.46*s.density)*(1+.17*f.sweep+.66*f.turn)
      const phase=sign*(dt*(5.7+f.stage)+s.tick*.012)
      if(lane===1){
        // Hot exhaust disperses in the crosswind faster than the wing wake.
        return p.copy(s.center).addScaledVector(s.out,sign*(X01_Nozzle[0]+dt*1.35+.41*dt*Math.sin(phase)))
          .addScaledVector(s.up,X01_Nozzle[1]+dt*.94+.44*dt*Math.cos(phase))
          .addScaledVector(this.v,X01_Nozzle[2]+2+dt*(7+11*f.thrust))
      }
      if(lane===2){
        const bleed=f.vent>.05
        // Seam vortices on the moving outer panel. A burst of condensation
        // vents from the fuselage ports while the sweep actuators travel.
        const x=sign*(bleed?2.51:f.innerX),y=bleed?1.15:.37,z=bleed?9.23:f.innerZ
        return p.copy(s.center).addScaledVector(s.out,x+sign*dt*(bleed?12:1.37)-.53*curl*Math.sin(phase))
          .addScaledVector(s.up,y+dt*(bleed?9:1.12)-.58*curl*Math.cos(phase))
          .addScaledVector(this.v,z+dt*3)
      }
      return p.copy(s.center).addScaledVector(s.out,sign*(f.x-.87*dt)+curl*Math.sin(phase))
        .addScaledVector(s.up,.67+curl*Math.cos(phase)-dt*(.75+1.03*s.density))
        .addScaledVector(this.v,f.z+dt*4.6)
    }
    if(this.duel){
      const curl=dt*(.54+.6*s.density)
      return p.copy(s.center).addScaledVector(s.out,sign*(11.96-.84*dt)+curl*Math.sin(angle))
        .addScaledVector(s.up,.62+curl*Math.cos(angle)-dt*(.83+1.18*s.density))
        .addScaledVector(this.v,-5.36+dt*4.6)
    }
    return p.copy(s.center).addScaledVector(s.out,sign*(9.73-.58*dt)+.34*dt*Math.sin(angle))
      .addScaledVector(s.up,.42+dt*(.36*Math.cos(angle)-1.42))
      .addScaledVector(this.v,4.42+dt*2.5)
  }
  private ribbons(tick:number,eye:T.Vector3,haze:Puffs){
    const {position:pos,color}=this.geometry.attributes
    const {a,b,n,side,track}=this
    let at=0,last=-1
    for(let lane=0;lane<(this.relic?3:1);lane++)for(const sign of [-1,1])for(let i=1;i<track.length;i++){
      const x=track[i-1],y=track[i]
      const engine=lane===1,seam=lane===2
      const f=y.flight
      const life=f?(engine?49+32*f.thrust:seam?104:192):this.duel?166:70
      if(tick-y.tick>=life||y.tick!==x.tick+1||Math.max(x.density,y.density)<.015)continue
      if(engine&&(!f||f.burn<.16))continue
      if(seam&&(!f||f.vent<.05&&f.stage===1||(f.vent>.05)!==((x.flight?.vent??0)>.05)))continue
      this.ribbonPoint(x,sign,tick,a,lane);this.ribbonPoint(y,sign,tick,b,lane)
      const range=eye.distanceTo(b)
      if(range>(this.relic?4600:2450))continue
      side.subVectors(eye,b).cross(n.subVectors(b,a)).normalize()
      if(last===i-1&&i>1&&side.dot(this.oldSide)<0)side.negate()
      for(const sample of [x,y]){
        const p=sample===x?a:b
        const normal=sample===x&&i>1&&last===i-1?this.oldSide:side
        const age=(tick-sample.tick)/life
        let fade=sample.density*(this.duel?1-smooth(age,.015,.99):(1-age)**2)*(1-smooth(range,1350,2450))
        let r=this.duel?.226+age*2.18+eye.distanceTo(p)*.00153:.135+age*.79+eye.distanceTo(p)*.00119
        let red=.84-.19*age,green=.94-.14*age,blue=1
        const f=sample.flight
        if(f){
          const far=smooth(range,210,1190)
          const swirl=1+.084*Math.sin(.12*sample.tick+tick*.034)
          const load=(1+sign*f.skew)*(1-.86*(sign<0?f.port:f.starboard))
          const strength=engine?f.burn:seam?Math.max(f.vent,.58*load*sample.density*smooth(f.sweep,.39,.8)):
            Math.min(1.12,sample.density*load)
          fade=strength*(1-smooth(age,.08,1))*(1-smooth(range,2470,4600))*smooth(range,4,25)
          r=(.36+2.97*age+.34*sample.density+range*.00245)*swirl
          if(seam){
            r*=f.vent>.05?this.r7?1.24:1.94:.73
            fade*=.68+.2*far
          }
          if(engine){
            // Incandescent exhaust stays close to the nozzle. The much
            // longer trail is a thin bronze-grey heat plume, not a laser.
            const amber=1-smooth(age,.025,.52)
            red=.51+.49*amber;green=.53+.031*amber;blue=.58-.42*amber
            fade*=(.41+.35*far)*(.41+.59*amber)
            r*=(.8+.67*age)*(1+.16*f.thrust)
            if(f.jet>0){
              const ice=f.jet*(1-smooth(age,.04,.81))
              red-=.37*ice;green+=.33*ice;blue+=.89*ice
              r*=1+.19*ice;fade*=1+.64*ice
            }
          }else{
            const sunlit=(f.stage===3?.17*f.kick+.29*f.turn+.13*f.thrust:0)+.2*f.vent
            red=.86+.08*far+.03*f.sweep-.24*age+sunlit
            green=.945-.2*age-.14*sunlit;blue=.99-.15*age-.37*sunlit
            fade*=(.83+.29*far)*(1+.16*f.turn)
            if(!seam)r*=1+.33*f.turn
            if(this.r7){
              // Leave a short gap between wing and fully developed wake.
              // The outer filaments peel away in the live sweep angle. The
              // machines stay legible even looking down either vortex.
              const spool=smooth(age,0,seam?.085:.071)
              r*=.61+.29*spool
              fade*=.39+.49*spool
              if(seam&&f.heat>0){
                const hot=f.heat*(1-smooth(age,.018,.32))
                red+=.08*hot;green-=.39*hot;blue-=.61*hot
              }
            }
          }
        }
        for(const shift of [-r,0,r]){
          pos.setXYZ(at,p.x+normal.x*shift,p.y+normal.y*shift,p.z+normal.z*shift)
          if(this.duel)color.setXYZW(at++,red,green,blue,shift?0:fade*.84)
          else color.setXYZW(at++,.85,.90,.97,shift?0:fade*.57)
        }
        if(sample===x&&range<980){
          if(f){
            if(lane===0||i%3===0)haze.addPoint(p,r*3.8,red,green,blue,fade*(engine?.16:.24))
          }else haze.addPoint(p,r*(this.duel?3.1:2.5),.85,.89,.97,fade*(this.duel?.27:.14))
        }
      }
      last=i;this.oldSide.copy(side)
    }
    this.visible=at>0
    this.geometry.setDrawRange(0,at*2)
    if(at)for(const attr of [pos,color])if(attr instanceof T.BufferAttribute){
      attr.clearUpdateRanges();attr.addUpdateRange(0,at*attr.itemSize);attr.needsUpdate=true
    }
  }
  private relicBody(a:RaidPlane,eye:T.Vector3,tick:number,haze:Puffs,hot:Puffs){
    const s=this.track.at(-1),f=s?.flight
    if(!s||!f)return
    const dist=eye.distanceTo(s.center)
    if(dist>4400)return
    const q=this.q.copy(orientation(a)),p=this.p
    const far=smooth(dist,135,785),fade=1-smooth(dist,2350,4400)
    const power=f.burn
    if(a.talon&&!a.talonBurst){
      const spool=smooth(tick-a.talon.since,0,Math.max(1,a.talon.ready-a.talon.since))
      p.set(...X01_Muzzle).applyQuaternion(q).add(a)
      const glow=Math.min(9,1.6+dist*.007)
      hot.addPoint(p,glow*1.9,1,.27,.02,(.27+.62*spool)*fade)
      hot.addPoint(p,glow*.61,1,.81,.33,.97*spool*fade)
    }
    const fog=smooth(s.density,.28,.94)*(this.r7?.41+.24*far:1)
    const r=1+dist*.0061
    for(const sign of [-1,1]){
      p.set(sign*X01_Nozzle[0],X01_Nozzle[1],X01_Nozzle[2]+.4).applyQuaternion(q).add(a)
      const aft=Math.max(0,-this.a.subVectors(s.center,eye).normalize().dot(this.v.crossVectors(s.out,s.up)))
      const exposure=power*fade*(.19+.81*aft)
      hot.addPoint(p,r*(3.74+.92*f.thrust),1,.31,.079,exposure*.74)
      hot.addPoint(p,r*1.65,1,.84,.58,exposure*far)
      if(f.jet>.05){
        // The exhaust follows the actual nozzle deflection. The pressure
        // pulse and the trailing vortices are left at the preceding poses.
        const pitch=-f.jet*.35-a.pitchVelocity*.064-sign*T.MathUtils.clamp(a.rollVelocity,-2,2)*.02163
        const yaw=.09*f.jet*(a.vectorSide??0)-.021*(a.drive?.yaw??0)
        for(let j=0;j<5;j++){
          const length=2.2+j*3.4*f.jet
          p.set(sign*X01_Nozzle[0]+length*Math.sin(yaw),X01_Nozzle[1]-length*Math.sin(pitch),
            X01_Nozzle[2]+length*Math.cos(pitch)).applyQuaternion(q).add(a)
          hot.addPoint(p,Math.min(15,3.9+dist*.011),.32,.69,1,(.98-.15*j)*f.jet*fade*(.32+.68*aft))
        }
      }
      if(f.thrust>.08&&exposure>.075){
        // Two short exhaust shock cells fixed to the actual outlet pair.
        // Their intensity drops to zero when seen from the nose.
        for(let i=0;i<2;i++){
          const z=X01_Nozzle[2]+(3.9+4.3*i+.21*Math.cos(.54*tick+i))*f.thrust
          p.set(sign*X01_Nozzle[0],X01_Nozzle[1],z).applyQuaternion(q).add(a)
          hot.addPoint(p,Math.min(5.2,1.54+r*.44),1,.6,.31,exposure*aft*(.89-.39*i)*f.thrust)
        }
      }
      if(f.kick>.02||f.vent>.02){
        // Steam lifts from the two inboard cooler banks. The initial roll
        // pushes a short, broader puff clear of the dorsal heat exchangers.
        const steam=Math.max(f.vent,.66*f.kick)*fade*(.32+.61*far)*(this.r7?.58:1)
        p.set(sign*2.51,1.15,9.23).applyQuaternion(q).add(a)
        if(this.r7){
          // A mechanical sweep vents white condensation. Amber heat is
          // reserved for the damage window, and follows the moving hull.
          if(f.heat>.015){
            const height=1.52+.65*f.heat
            const plume=f.heat*fade
            const d=Math.min(11,1.21+dist*.009)
            p.set(sign*2.56,height,9.36).applyQuaternion(q).add(a)
            hot.addPoint(p,d*2.71,1,.236,.023,plume*.74)
            hot.addPoint(p,d*1.06,1,.743,.322,plume*1.39)
            for(let i=0;i<4;i++){
              p.set(sign*(2.55+.11*i),height+.08*i,10+i*1.51).applyQuaternion(q).add(a)
              hot.addPoint(p,d*(1.1+.31*i),1,.312,.045,plume*(.62-.15*i))
            }
          }
        }else hot.addPoint(p,r*3.8,1,.36,.089,f.vent*.74*fade)
        for(let j=0;j<7;j++){
          const phase=.41*Math.sin(tick*.14+j*.63)
          p.set(sign*(2.51+.32*j),1.24+j*(.44+.19*f.vent)+phase,9.23+1.43*j).applyQuaternion(q).add(a)
          haze.addPoint(p,1.7+j*.91+r*.91,.92,.9,.84,(.29-.034*j)*steam)
        }
      }
      if(this.r7&&dist<2130){
        const bank=(1-.8*(sign<0?f.port:f.starboard))*fade
        const glare=Math.max(f.turn,f.kick,.74*f.vent,smooth(Math.abs(a.rollVelocity),1.22,2.71))
        if(glare>.04){
          // A glint runs along the actual leading edge while it swings.
          // The short vapour fingers behind it preserve apparent span.
          for(let j=0;j<7;j++){
            const t=j/6
            const [x,y,z]=x01Point(f.sweep,sign,9.94+8.22*t,.295+.39*t,.054+2.912*t)
            const flutter=Math.max(0,Math.sin(.082*tick+t*4+sign))
            p.set(x,y+.16,z-.05).applyQuaternion(q).add(a)
            const d=Math.min(5.8,.39+dist*.0046)
            hot.addPoint(p,d,.94,.92,.89,glare*(.23+.41*flutter)*bank*(.15+.85*far))
            if(j%2===0){
              p.set(x,y+.29,z+.47).applyQuaternion(q).add(a)
              haze.addPoint(p,d*1.6,.87,.91,.97,bank*glare*(.10+.22*far))
            }
          }
        }
      }
      if(fog<.01||dist>2450)continue
      // Air rolls up over the lifting surface as the spar changes angle.
      // The lower-detail branch keeps the manoeuvre readable from 1 km.
      const cells=dist>750?6:12
      const stress=(1+sign*f.skew)*(1-.8*(sign<0?f.port:f.starboard))
      for(let j=0;j<cells;j++){
        const x=j/(cells-1)
        const [u,v,z]=x01Point(f.sweep,sign,5.61+12.31*x,.13+.52*x,-.21+3.21*x*x)
        const shear=.28*Math.cos(.21*tick+x*6.3+sign*.77)
        for(let i=0;i<(dist>750?2:4);i++){
          const t=i*(1-.46*x)
          p.set(u,v+.56+t*.24+shear,z+1.54*t).applyQuaternion(q).add(a)
          const radius=(2.4+i*1.29)*(1.12-.52*x)+far*r*.74
          haze.addPoint(p,radius,.91,.925,.96,fog*(.168+.062*far-.032*i)*fade*stress)
        }
      }
      p.set(sign*f.x,.67,f.z).applyQuaternion(q).add(a)
      haze.addPoint(p,r*2.27,.93,.95,1,(.43+.31*f.kick+.24*f.turn)*fog*fade*stress)
    }
    const collar=Math.max(a.vectorBurn??0,f.kick,smooth(a.speed,256,317))*fade*(this.r7?.52:1)
    if(collar<.09||dist>1700)return
    const side=6.1+f.sweep*2.7
    for(let j=0;j<32;j++){
      const angle=j*Math.PI/16,flutter=.52*Math.sin(angle*7+tick*.14)
      p.set((side+flutter)*Math.cos(angle),(2.74+flutter)*Math.sin(angle),4.1+flutter)
        .applyQuaternion(q).add(a)
      haze.addPoint(p,4.1+far*r*.78,.83,.91,1,collar*(.14+.083*far))
    }
  }
  private body(a:RaidPlane,eye:T.Vector3,tick:number,haze:Puffs,hot:Puffs){
    const distance=Math.hypot(eye.x-a.x,eye.y-a.y,eye.z-a.z)
    if(distance>2450)return
    const p=this.p,q=this.q.copy(orientation(a)),k=this.track.at(-1)?.density??0
    const vector=a.vectorBurn??0
    const power=Math.min(1,.78*a.surge+.64*vector)*(1-.66*a.engine)
    const nozzle=this.duel?X39_Nozzle:XF_Nozzle
    // Glancing amber reflections around each actual nozzle. The aircraft
    // model itself owns the moving petals, plume geometry and heat shimmer.
    for(const sign of [-1,1]){
      if(power>.08){
        const size=Math.max(1.6,Math.min(9.5,distance*.012))
        p.set(sign*nozzle[0],nozzle[1],nozzle[2]+.54).applyQuaternion(q).add(a)
        hot.addPoint(p,size*1.9,1,.42,.15,power*.60)
        if(distance>48)hot.addPoint(p,size*.93,1,.86,.63,power)
        if(this.duel&&distance>67){
          // Keep the hot exhaust legible after its projected width drops
          // below a few pixels. Moving shock cells live on the model itself.
          const far=smooth(distance,67,210)
          hot.addPoint(p,size*2.74,1,.24,.06,.61*power*far)
          hot.addPoint(p,size*1.34,1,.70,.31,.91*power*far)
        }
      }
      if(this.duel||!a.frostWindup||distance>670)continue
      p.set(...XF_Special[sign<0?0:1]).applyQuaternion(q).add(a)
      // Venting condensation only, no fake projectile before separation.
      haze.addPoint(p,1.3,.82,.87,.96,.24)
    }
    if(this.duel){
      if(distance>1080||k<.18)return
      const force=smooth(k,.18,.94)
      // Vapour follows the negative sweep. Keep the dense root puddle aft
      // of the canopy so the silhouette and dorsal cannon remain readable.
      for(const sign of [-1,1]){
        for(let i=0;i<12;i++){
          const u=i/11,x=3.73+7.99*u,z=-1.58-u*(1.26+3.1*u)
          const gust=.21*Math.sin(.23*tick+2.9*u+sign*.6)
          for(let j=0;j<4;j++){
            const h=j*(1-.65*u)
            p.set(sign*x,1.07-.41*u+gust+h*.27,z+.31+1.84*h).applyQuaternion(q).add(a)
            haze.addPoint(p,(2.26+1.16*j)*(1-.63*u),.85,.91,1,(.196-.035*j)*force)
          }
        }
        for(let j=0;j<7;j++){
          p.set(sign*(5.46-.08*j),.67+.094*j,-5.48+j*1.18).applyQuaternion(q).add(a)
          haze.addPoint(p,.94+j*.285,.9,.95,1,(.36-.043*j)*force)
        }
      }
      const collapse=Math.max(vector,smooth(a.speed,269,323)*.91)
      if(collapse<.09)return
      for(let i=0;i<38;i++){
        const az=i*Math.PI/19,f=.46*Math.sin(az*4+tick*.19)
        p.set((5.56+f)*Math.cos(az),(2.47+f)*Math.sin(az),3.75+f).applyQuaternion(q).add(a)
        haze.addPoint(p,4.12,.86,.93,1,collapse*.172)
      }
      return
    }
    if(distance>850||k<.08)return
    // Fine striations attached to the leading edge. The cloud rapidly
    // expands as the pressure recovers behind the shoulder.
    for(const sign of [-1,1])for(let i=0;i<7;i++){
      const f=i/6,x=2.55+f*5.58,z=-3.94+f*6.24
      for(let j=0;j<3;j++){
        const lift=.26+.21*Math.sin((tick*.22+i*.73+j)*sign)
        const r=(1.7+1.5*j)*(1.3-f*.73)
        p.set(sign*x,.43+lift+j*.19,z+j*1.74).applyQuaternion(q).add(a)
        haze.addPoint(p,r,.81,.86,.91,(1-.21*j)*k*.26*(1-f*.33))
      }
    }
    if(vector<.09&&a.speed<294)return
    const cone=Math.max(vector,smooth(a.speed,294,323)*.83)
    // A small translucent collar, not a full-screen shock flash.
    for(let i=0;i<26;i++){
      const az=i*Math.PI/13,f=.34*Math.sin(az*5+tick*.17)
      p.set((3.55+f)*Math.cos(az),(2.15+f)*Math.sin(az),2.51+f).applyQuaternion(q).add(a)
      haze.addPoint(p,2.76,.87,.90,.95,cone*.105)
    }
  }
  draw(s:Raid,eye:T.Vector3,tick:number,haze:Puffs,hot:Puffs){
    this.visible=false
    const a=s.p[0]
    if(a.aceMark!==2||a.relic&&s.tick===0)return
    this.ribbons(tick,eye,haze)
    if(a.life){
      if(a.relic)this.relicBody(a,eye,tick,haze,hot)
      else this.body(a,eye,tick,haze,hot)
    }
    for(const ring of this.rings){
      if(ring.break){
        const u=(tick-ring.tick)/56,range=eye.distanceTo(ring.center)
        if(u<0||u>1||range>2400)continue
        const spread=11+29*(1-Math.exp(-u*3.21))
        for(let i=0;i<54;i++){
          const a=i*Math.PI/27,phase=Math.sin(a*6+u*4),r=spread+phase*1.64
          this.p.copy(ring.center).addScaledVector(ring.dir,13*u+phase*2.6)
            .addScaledVector(ring.up,.56*r*Math.sin(a)).addScaledVector(ring.right,r*Math.cos(a))
          const k=(1-smooth(u,.14,1))*smooth(range,8,61)*(.64+.36*Math.abs(Math.cos(a)))
          haze.addPoint(this.p,6.8+r*.23+range*.005,.91,.92,.95,.31*k*ring.intensity)
        }
        continue
      }
      const dt=(tick-ring.tick)/32
      if(dt<0||dt>1||eye.distanceToSquared(ring.center)>1000**2)continue
      if(ring.jet){
        const fade=(1-dt)**2*ring.intensity
        for(let shell=0;shell<2;shell++)for(let i=0;i<38;i++){
          const az=i*Math.PI/19,eddy=Math.sin(i*4.08+dt*2.9)
          const radius=6.3+17*dt+eddy*1.36-2.57*shell
          this.p.copy(ring.center).addScaledVector(ring.dir,dt*13+shell*6+eddy)
            .addScaledVector(ring.up,Math.sin(az)*radius*.69).addScaledVector(ring.right,Math.cos(az)*radius)
          haze.addPoint(this.p,5+radius*.32,.83,.91,1,.31*fade)
        }
        continue
      }
      const radius=1.12+dt*5.9
      for(let i=0;i<26;i++){
        const az=i*Math.PI/13
        this.p.copy(ring.center).addScaledVector(ring.dir,dt*3.8)
          .addScaledVector(ring.up,Math.sin(az)*radius).addScaledVector(ring.right,Math.cos(az)*radius)
        haze.addPoint(this.p,radius*.47,.79,.89,.98,.21*(1-dt)**2*ring.intensity)
      }
    }
  }
}
