import * as T from 'three'
import {orientation,position} from '../core.ts'
import type {RaidPlane} from './types.ts'
import type {Puffs} from './visualPlumes.ts'

type Burst={time:number,p:T.Vector3,v:T.Vector3,q:T.Quaternion,relic?:boolean}
const V=T.Vector3,smooth=T.MathUtils.smoothstep
const hash=(n:number)=>{const r=3842.913*Math.sin(n*12.471+.056);return r-Math.floor(r)}
const steps=12,capacity=(32+40)*steps*6

// A single dynamic mesh, allocated on the first XF-39 countermeasure event.
// Positions are evaluated analytically from the release pose so skipping
// rendered frames, replaying slowly and seeking all give the same fan.
export class StormPyro extends T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>{
  private salvo?:Burst
  private a=new V()
  private b=new V()
  private v=new V()
  private out=new V()
  private start=new V()
  private p=new V()
  private normal=new V()
  private at=0
  constructor(){
    const g=new T.BufferGeometry(),index=[]
    for(let i=0;i<capacity;i+=6)index.push(i,i+3,i+1,i+1,i+3,i+4,i+1,i+4,i+2,i+2,i+4,i+5)
    g.setIndex(index)
    for(const [key,n] of [['position',3],['color',4]] as const)
      g.setAttribute(key,new T.BufferAttribute(new Float32Array(capacity*n),n).setUsage(T.DynamicDrawUsage))
    super(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,
      forceSinglePass:true,toneMapped:false,fog:false}))
    this.frustumCulled=false;this.renderOrder=5;this.visible=false
  }
  reset(){this.salvo=undefined;this.visible=false}
  deploy(a:RaidPlane,time:number){
    this.salvo={p:position(a),q:orientation(a),v:new V(a.vx,a.vy,a.vz),time,relic:a.relic}
  }
  private path(eye:T.Vector3,t:number,seed:number,fade:number,hot:Puffs,haze:Puffs,debris=false){
    const {position,color}=this.geometry.attributes
    const {a,b,normal,out,start,v}=this
    const orient=hash(seed+2),speed=debris?2.66:2.1
    const life=debris?1.43:1.12,dt=Math.min(t,life)/steps
    const range=Math.min(2030,eye.distanceTo(start))
    for(let i=0;i<=steps;i++){
      const f=i/steps,age=t-i*dt
      b.copy(start).addScaledVector(v,(1-Math.exp(-speed*age))/speed)
          .addScaledVector(out,(1-Math.exp(-.93*age))/.93)
      b.y-=age*age*5.3
      if(!i){
        const size=debris?2.3+range*.011:2.74+range*.012
        hot.addPoint(b,size*2.95,1,.32,.067,fade*(debris?1.5:1.32))
        hot.addPoint(b,size,1,.73+orient*.15,.46,fade*2.85)
      }else{
        normal.subVectors(eye,b).cross(this.p.subVectors(b,a)).normalize()
        const heat=1-smooth(f,.085,.51)
        const alpha=fade*(1-f)*(.54+.32*heat)
        const width=(.39+range*.00157+f*(debris?2.9:1.65))*(.66+.62*orient)
        // Turbulent tail fading from incandescent orange to graphite ash.
        const cold=debris?.19:.68
        const r=cold+(1-cold)*heat,g=cold+.035+(.46-cold)*heat,blue=cold+.08-cold*heat
        for(let j=0;j<2;j++){
          const p=j?b:a
          for(let side=-1;side<=1;side++){
            const w=side*width
            position.setXYZ(this.at,p.x+w*normal.x,p.y+w*normal.y,p.z+w*normal.z)
            color.setXYZW(this.at++,r,g,blue,side?0:alpha)
          }
        }
        if(i%2===1)haze.addPoint(b,width*2.85,r,g,blue,alpha*.44)
      }
      a.copy(b)
    }
  }
  private fan(f:Burst,age:number,eye:T.Vector3,hot:Puffs,haze:Puffs){
    if(age<0||age>2.86||eye.distanceToSquared(f.p)>2600**2)return
    this.v.copy(f.v)
    for(let j=0;j<32;j++){
      const k=j*9,pair=j>>1,sign=j%2?1:-1
      const delay=pair*.021,t=age-delay
      if(t<=0)continue
      const fade=1-smooth(t,1.02,1.75+hash(k)*.76)
      if(fade<.01)continue
      const theta=(pair/15-.55)*1.73+(hash(k+2)-.5)*.16
      const force=61+hash(k+4)*49
      if(f.relic)this.start.set(sign*4.06,-.34,10.74)
      else this.start.set(sign*3.47,-.33,7.84)
      this.start.applyQuaternion(f.q).add(f.p).addScaledVector(f.v,delay)
      this.out.set(sign*Math.cos(theta)*force,Math.sin(theta)*force*.86,18+hash(k+1)*21).applyQuaternion(f.q)
      this.path(eye,t,k,fade,hot,haze)
    }
  }
  private detonate(plane:RaidPlane,age:number,eye:T.Vector3,hot:Puffs,haze:Puffs){
    if(age<0||age>3.2)return
    const p=position(plane),q=orientation(plane)
    if(eye.distanceToSquared(p)>4000**2)return
    this.v.set(plane.vx,plane.vy,plane.vz).multiplyScalar(plane.crashed?0:.77)
    // Forward section, both engines, then the centre tank. Continue the
    // breakup into the post-match camera using the same release velocity.
    for(let i=0;i<4;i++){
      const delay=[0,.21,.36,.54][i],t=age-delay
      if(t<0)continue
      const fade=1-smooth(t,.07,i===3?1.45:.82)
      const nacelle=plane.relic?2.51:2.09
      this.start.set(i===1?nacelle:i===2?-nacelle:0,.2,i===0?-6:i===3?1:plane.relic?12.8:8.45)
          .applyQuaternion(q).add(p).addScaledVector(this.v,(1-Math.exp(-delay*2.8))*.26)
      const center=this.p.copy(this.start).addScaledVector(this.v,(1-Math.exp(-t*2.9))*.28)
      const size=(i===3?35:19)*(1-Math.exp(-t*7))
      center.y+=t*t*4
      hot.addPoint(center,24+size*2.65,1,.23,.034,fade*2.14)
      hot.addPoint(center,11+size*.92,1,.82,.42,fade*2.83)
      for(let j=0;j<18;j++){
        const k=i*288+j*8
        const b=this.b.set(hash(k)-.5,hash(k+1)-.49,hash(k+2)-.5)
            .multiplyScalar(size*(1+t*.56)).add(center)
        const r=(.27+.53*hash(k+3))*size
        const shade=.09+hash(k+4)*.133
        haze.addPoint(b,r,shade+fade*.54,shade+fade*.084,shade*.95,.63*(1-smooth(t,1.6,2.64)))
        hot.addPoint(b,r*1.6,1,.22+hash(k+5)*.27,.032,fade*.93)
      }
      for(let j=0;j<10;j++){
        const k=i*96+j*8
        const fade=1-smooth(t,.43,1.56+hash(k)*.95)
        if(fade<.01)continue
        this.out.set(hash(k+1)-.5,hash(k+2)-.39,hash(k+3)-.5).normalize().multiplyScalar(41+hash(k+4)*84)
        this.path(eye,t,k,fade,hot,haze,true)
      }
    }
  }
  draw(a:RaidPlane,t:number,age:number,eye:T.Vector3,hot:Puffs,haze:Puffs){
    this.at=0
    if(this.salvo)this.fan(this.salvo,t-this.salvo.time,eye,hot,haze)
    if(!a.life)this.detonate(a,age,eye,hot,haze)
    this.visible=this.at>0
    this.geometry.setDrawRange(0,this.at*2)
    if(this.at)for(const attr of Object.values(this.geometry.attributes))if(attr instanceof T.BufferAttribute){
      attr.clearUpdateRanges();attr.addUpdateRange(0,this.at*attr.itemSize);attr.needsUpdate=true
    }
  }
}
