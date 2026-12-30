import * as T from 'three'
import {orientation,position} from '../core.ts'
import type {Raid,RaidPlane} from './types.ts'
import {XF_Nozzle,XF_Special} from './aceModelLayout.ts'
import type {Puffs} from './visualPlumes.ts'

const V=T.Vector3
const smooth=T.MathUtils.smoothstep
type Stripe={tick:number,center:T.Vector3,out:T.Vector3,up:T.Vector3,density:number}
type WakeRing={tick:number,center:T.Vector3,right:T.Vector3,up:T.Vector3,dir:T.Vector3,intensity:number}

// Moisture peels off the lifting surfaces in the aircraft's recorded pose.
// Once shed, a swirl follows its own world-space history. A paused frame,
// a skipped render and a rewind all address the same 60 Hz samples.
export class StormFlow extends T.Mesh<T.BufferGeometry,T.MeshBasicMaterial> {
  private track:Stripe[]=[]
  private rings:WakeRing[]=[]
  private passed=new Map<number,number>()
  private p=new V()
  private n=new V()
  private v=new V()
  private q=new T.Quaternion()
  private a=new V()
  private b=new V()
  private side=new V()
  private oldSide=new V()
  constructor(){
    const g=new T.BufferGeometry(),count=2*72*6,index=[]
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
  reset(){this.track=[];this.rings=[];this.passed.clear();this.visible=false}
  record(s:Raid){
    const boss=s.p[0]
    if(boss.aceMark!==2)return
    const tick=s.tick
    if(boss.life){
      const k=Math.max(smooth(boss.normalG,2,7.3),smooth(boss.load,.34,.95),
        smooth(boss.alpha,.18,.46)*.9,boss.vectorBurn??0)
      const q=orientation(boss)
      this.track.push({tick,center:position(boss),out:new V(1,0,0).applyQuaternion(q),
        up:new V(0,1,0).applyQuaternion(q),density:k*smooth(boss.speed,93,168)})
      if(this.track.length>72)this.track.shift()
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
    return p.copy(s.center).addScaledVector(s.out,sign*(9.73-.58*dt)+.34*dt*Math.sin(angle))
      .addScaledVector(s.up,.42+dt*(.36*Math.cos(angle)-1.42))
      .addScaledVector(this.v,4.42+dt*2.5)
  }
  private ribbons(tick:number,eye:T.Vector3,haze:Puffs){
    const {position:pos,color}=this.geometry.attributes
    const {a,b,n,side,track}=this
    let at=0,last=-1
    for(const sign of [-1,1])for(let i=1;i<track.length;i++){
      const x=track[i-1],y=track[i]
      if(tick-y.tick>=70||y.tick!==x.tick+1||Math.max(x.density,y.density)<.015)continue
      this.ribbonPoint(x,sign,tick,a);this.ribbonPoint(y,sign,tick,b)
      const range=eye.distanceTo(b)
      if(range>2450)continue
      side.subVectors(eye,b).cross(n.subVectors(b,a)).normalize()
      if(last===i-1&&i>1&&side.dot(this.oldSide)<0)side.negate()
      for(const sample of [x,y]){
        const p=sample===x?a:b
        const normal=sample===x&&i>1&&last===i-1?this.oldSide:side
        const age=(tick-sample.tick)/70
        const fade=sample.density*(1-age)**2*(1-smooth(range,1350,2450))
        const r=.135+age*.79+eye.distanceTo(p)*.00119
        for(const shift of [-r,0,r]){
          pos.setXYZ(at,p.x+normal.x*shift,p.y+normal.y*shift,p.z+normal.z*shift)
          color.setXYZW(at++,.85,.90,.97,shift?0:fade*.57)
        }
        if(sample===x&&range<980)haze.addPoint(p,r*2.5,.85,.89,.97,fade*.14)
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
    // Glancing amber reflections around each actual nozzle. The aircraft
    // model itself owns the moving petals, plume geometry and heat shimmer.
    for(const sign of [-1,1]){
      if(power>.08){
        const size=Math.max(1.6,Math.min(9.5,distance*.012))
        p.set(sign*XF_Nozzle[0],XF_Nozzle[1],XF_Nozzle[2]+.54).applyQuaternion(q).add(a)
        hot.addPoint(p,size*1.9,1,.42,.15,power*.60)
        if(distance>48)hot.addPoint(p,size*.93,1,.86,.63,power)
      }
      if(!a.frostWindup||distance>670)continue
      p.set(...XF_Special[sign<0?0:1]).applyQuaternion(q).add(a)
      // Venting condensation only, no fake projectile before separation.
      haze.addPoint(p,1.3,.82,.87,.96,.24)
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
