import * as T from 'three'
import {orientation,position} from '../core.ts'
import type {Raid,RaidPlane} from './types.ts'
import {XF_Nozzle,XF_Special} from './aceModelLayout.ts'
import {X39_Nozzle} from './aceModel39Layout.ts'
import type {Puffs} from './visualPlumes.ts'

const V=T.Vector3
const smooth=T.MathUtils.smoothstep
type Stripe={tick:number,center:T.Vector3,out:T.Vector3,up:T.Vector3,density:number}
type WakeRing={tick:number,center:T.Vector3,right:T.Vector3,up:T.Vector3,dir:T.Vector3,intensity:number,jet?:boolean}

// Moisture peels off the lifting surfaces in the aircraft's recorded pose.
// Once shed, a swirl follows its own world-space history. A paused frame,
// a skipped render and a rewind all address the same 60 Hz samples.
export class StormFlow extends T.Mesh<T.BufferGeometry,T.MeshBasicMaterial> {
  private track:Stripe[]=[]
  private rings:WakeRing[]=[]
  private passed=new Map<number,number>()
  private duel=false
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
    const g=new T.BufferGeometry(),count=2*169*6,index=[]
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
    if(boss.life){
      const k=Math.max(smooth(boss.normalG,2,7.3),smooth(boss.load,.34,.95),
        smooth(boss.alpha,.18,.46)*.9,boss.vectorBurn??0)
      const q=orientation(boss)
      const density=this.duel?Math.max(.12+.23*boss.surge,smooth(Math.abs(boss.normalG),1.4,6.1),k)
          *smooth(boss.speed,57,126):k*smooth(boss.speed,93,168)
      this.track.push({tick,center:position(boss),out:new V(1,0,0).applyQuaternion(q),
        up:new V(0,1,0).applyQuaternion(q),density})
      if(this.track.length>(this.duel?169:72))this.track.shift()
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
    while(this.rings.length&&this.rings[0].tick<tick-33)this.rings.shift()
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
  private ribbonPoint(s:Stripe,sign:number,tick:number,p:T.Vector3){
    const dt=(tick-s.tick)/60,angle=sign*(dt*8-.25)
    this.v.crossVectors(s.out,s.up)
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
    const life=this.duel?166:70
    let at=0,last=-1
    for(const sign of [-1,1])for(let i=1;i<track.length;i++){
      const x=track[i-1],y=track[i]
      if(tick-y.tick>=life||y.tick!==x.tick+1||Math.max(x.density,y.density)<.015)continue
      this.ribbonPoint(x,sign,tick,a);this.ribbonPoint(y,sign,tick,b)
      const range=eye.distanceTo(b)
      if(range>2450)continue
      side.subVectors(eye,b).cross(n.subVectors(b,a)).normalize()
      if(last===i-1&&i>1&&side.dot(this.oldSide)<0)side.negate()
      for(const sample of [x,y]){
        const p=sample===x?a:b
        const normal=sample===x&&i>1&&last===i-1?this.oldSide:side
        const age=(tick-sample.tick)/life
        const fade=sample.density*(this.duel?1-smooth(age,.015,.99):(1-age)**2)*(1-smooth(range,1350,2450))
        const r=this.duel?.226+age*2.18+eye.distanceTo(p)*.00153:.135+age*.79+eye.distanceTo(p)*.00119
        for(const shift of [-r,0,r]){
          pos.setXYZ(at,p.x+normal.x*shift,p.y+normal.y*shift,p.z+normal.z*shift)
          if(this.duel)color.setXYZW(at++,.84-.19*age,.94-.14*age,1,shift?0:fade*.84)
          else color.setXYZW(at++,.85,.90,.97,shift?0:fade*.57)
        }
        if(sample===x&&range<980)haze.addPoint(p,r*(this.duel?3.1:2.5),.85,.89,.97,fade*(this.duel?.27:.14))
      }
      last=i;this.oldSide.copy(side)
    }
    this.visible=at>0
    this.geometry.setDrawRange(0,at*2)
    if(at)for(const attr of [pos,color])if(attr instanceof T.BufferAttribute){
      attr.clearUpdateRanges();attr.addUpdateRange(0,at*attr.itemSize);attr.needsUpdate=true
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
    if(a.aceMark!==2)return
    this.ribbons(tick,eye,haze)
    if(a.life)this.body(a,eye,tick,haze,hot)
    for(const ring of this.rings){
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
