import {since} from './rules.ts'
import * as T from 'three'
import {Puffs} from './visualPlumes.ts'
import {LanceWake} from './lanceWake.ts'
import {RelicBurst} from './relicBurst.ts'
import {commitTicks} from './relicWeapons.ts'
import type {Raid} from './types.ts'
const V=T.Vector3, tau=Math.PI*2, up=new V(0,1,0)
const limit=2304
const hash=(n:number)=>{const v=Math.sin(47.601*n+9.98)*18352.33;return v-Math.floor(v)}
type Trail={tick:number,p:T.Vector3,cold?:boolean}
type Blast=Trail&{d:T.Vector3,kind:string}
type Rupture=Trail&{velocity:T.Vector3,side:T.Vector3,power:number}
type Color=[number,number,number]
const white:Color=[1,.94,.73],sun:Color=[1,.124,.027],gold:Color=[1,.49,.09],hot:Color=[1,.84,.38]

export interface FXBrush{
  cam:T.Camera,light:Puffs,haze:Puffs,ribbon:Ribbons,halo:Ribbons
  size(p:T.Vector3):number
  line(a:T.Vector3,b:T.Vector3,width:number,col:Color,alpha:number,tail?:number,floor?:number):void
  lens(p:T.Vector3,size:number,k:number,col:Color):void
}

// World-space, feathered ribbons. Width is in metres with a small pixel floor.
// The opaque core survives against the sky. Only the lens halo is additive.
class Ribbons extends T.Mesh<T.BufferGeometry,T.ShaderMaterial>{
  private used=0
  private along=new V()
  private eye=new V()
  constructor(additive:boolean){
    const geo=new T.BufferGeometry()
    const faces=[]
    for(let i=0;i<limit*4;i+=4)faces.push(i,i+1,i+2,i+2,i+1,i+3)
    geo.setIndex(faces)
    for(const [key,n] of [['position',3],['color',4],['side',1]] as const){
      geo.setAttribute(key,new T.BufferAttribute(new Float32Array(n*4*limit),n).setUsage(T.DynamicDrawUsage))
    }
    super(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      toneMapped:false,blending:additive?T.AdditiveBlending:T.NormalBlending,
      vertexShader:`attribute vec4 color;attribute float side;varying vec4 c;varying float f;
       void main(){c=color;f=side;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec4 c;varying float f;
       void main(){float a=1.-abs(f);gl_FragColor=vec4(c.rgb,c.a*a*a*(3.-2.*a));}`}))
    this.renderOrder=additive?9:6;this.frustumCulled=false
  }
  stroke(a:T.Vector3,b:T.Vector3,width:number,endWidth:number,color:Color,alpha:number,endAlpha:number,cam:T.Camera){
    if(this.used>=limit||Math.max(alpha,endAlpha)<.002)return
    const axis=this.along.subVectors(b,a).cross(this.eye.subVectors(cam.position,a)).normalize()
    const attr=this.geometry.attributes
    for(let j=0;j<4;j++){
      const k=4*this.used+j,p=j<2?a:b,sign=j%2?1:-1
      const r=(j<2?width:endWidth)*sign
      attr.position.setXYZ(k,p.x+axis.x*r,p.y+axis.y*r,p.z+axis.z*r)
      attr.side.setX(k,sign);attr.color.setXYZW(k,...color,j<2?alpha:endAlpha)
    }
    this.used++
  }
  flush(){
    this.visible=this.used>0
    this.geometry.setDrawRange(0,this.used*6)
    if(this.visible)for(const attr of Object.values(this.geometry.attributes)){
      if(!(attr instanceof T.BufferAttribute))continue
      attr.clearUpdateRanges();attr.addUpdateRange(0,this.used*4*attr.itemSize);attr.needsUpdate=true
    }
    this.used=0
  }
}

export class SpecialFX{
  private light=new Puffs(true)
  private haze=new Puffs(false)
  private ribbon=new Ribbons(false)
  private halo=new Ribbons(true)
  private cloud=new T.Group()
  private tails=new Map<number,Trail[]>()
  private shocks:Blast[]=[]
  private ruptures:Rupture[]=[]
  private wake:LanceWake
  private burst=new RelicBurst()
  constructor(scene:T.Scene,frame?:T.WebGLRenderTarget){
    this.wake=new LanceWake(frame)
    this.cloud.add(this.light,this.haze,this.ribbon,this.halo,this.wake,this.burst.volumes)
    scene.add(this.cloud)
  }
  reset(){this.tails.clear();this.shocks=[];this.ruptures=[];this.wake.reset();this.burst.reset()}
  record(s:Raid){
    if(!s.p[0].duel)return
    if(s.p[0].relic){
      this.wake.record(s)
      this.burst.record(s)
    }
    for(const q of s.projectiles)if(q.special==='salvo'||q.special==='lance'){
      if(s.p[0].relic&&q.special==='lance')continue
      const line=this.tails.get(q.id)??[]
      const cold=!!q.ignite&&s.tick-q.born<=q.ignite+4
      line.push({tick:s.tick,p:new V(q.x,q.y,q.z),cold});this.tails.set(q.id,line)
      if(q.ignite&&s.tick===q.born+q.ignite+5)this.shocks.push({p:new V(q.x,q.y,q.z),d:new V(q.dx,q.dy,q.dz),tick:s.tick,kind:'ignition'})
      if(q.born===s.tick&&!s.p[0].relic){
        const d=new V(q.dx,q.dy,q.dz)
        this.shocks.push({p:new V(q.x,q.y,q.z),d,tick:s.tick,kind:q.special})
      }
    }
    for(const h of s.contacts)if(h.special==='lance'||h.special==='salvo'){
      const p=new V(h.x,h.y,h.z)
      this.shocks.push({p,d:p.clone().sub(new V(h.fromX,h.fromY,h.fromZ)).normalize(),tick:s.tick,kind:'impact'})
    }
    if(since(s.config.rules,7)){
      // Only a damaging hit to a genuinely unarmoured panel produces
      // white chips. A grazing wing hit keeps the ordinary impact cue.
      const a=s.p[0]
      while(this.ruptures.length&&s.tick-this.ruptures[0].tick>30)this.ruptures.shift()
      if(a.vent&&s.tick-(this.ruptures.at(-1)?.tick??-8)>=4){
        const h=s.contacts.find(c=>c.target===0&&c.owner>0&&c.power&&(c.part==='hull'||c.part==='engine'))
        if(h){
          const p=new V(h.x,h.y,h.z),v=new V(a.vx,a.vy,a.vz)
          const side=p.clone().sub(a).projectOnPlane(v.clone().normalize()).normalize()
          this.ruptures.push({tick:s.tick,p,velocity:v,side,power:Math.min(1,.42+Math.sqrt(h.power??0)*.18)})
        }
      }
    }
    for(const [key,line] of this.tails){
      while(line.length&&line[0].tick<s.tick-107)line.shift()
      if(!line.length)this.tails.delete(key)
    }
    this.shocks=this.shocks.filter(sh=>s.tick-sh.tick<45)
  }
  private fragments(b:FXBrush,tick:number){
    if(!this.ruptures.length)return
    const p=new V(),q=new V(),d=new V()
    for(const hit of this.ruptures){
      const age=(tick-hit.tick)/60
      if(age<0||age>.5)continue
      const range=b.cam.position.distanceTo(hit.p)
      const fade=hit.power*T.MathUtils.smoothstep(range,6,41)*(1-T.MathUtils.smoothstep(range,1300,2270))
      if(fade<=.001)continue
      const scale=b.size(hit.p)
      if(age<.14){
        b.light.addPoint(hit.p,Math.max(scale*25,4.9),1,.96,.81,2.2*fade*(1-age/.14))
        b.haze.addPoint(hit.p,4.3+age*34,.86,.81,.76,fade*(1-age/.14)*.48)
      }
      const point=(p:T.Vector3,t:number)=>{
        const along=.61*t/(1+3.6*t)
        p.copy(hit.p).addScaledVector(hit.velocity,along).addScaledVector(d,t/(1+1.47*t))
        p.y-=4.9*t*t
      }
      for(let i=0;i<14;i++){
        const k=hit.tick+i*11
        const f=hash(k),life=.18+.31*f
        if(age>life)continue
        d.set(hash(k+1)-.5,hash(k+2)-.5,hash(k+3)-.5).normalize().addScaledVector(hit.side,.46).multiplyScalar(27+61*f)
        point(p,age);point(q,Math.max(0,age-.042-.029*f))
        const alpha=(1-age/life)*fade
        const w=Math.max(.065,scale*(.65+.63*f))
        b.ribbon.stroke(p,q,w,.08*w,[1,.9-.43*age,.69-age],alpha,0,b.cam)
        b.halo.stroke(p,q,w*2.55,.31*w,[1,.41,.11],alpha*.64,0,b.cam)
        b.light.addPoint(p,w*4.9,1,.56,.15,alpha*.86)
      }
    }
  }
  draw(s:Raid,cam:T.Camera,h:number,t:number,hangar:boolean,focus=1){
    this.cloud.visible=!!s.p[0].duel&&!hangar
    if(!this.cloud.visible)return false
    const px=h*.5*cam.projectionMatrix.elements[5]
    const size=(v:T.Vector3)=>cam.position.distanceTo(v)/px
    const line=(a:T.Vector3,b:T.Vector3,w:number,col:Color,k:number,tail=1,floor=.7)=>{
      const x=Math.max(w,size(a)*floor),y=Math.max(w,size(b)*floor)
      this.halo.stroke(a,b,x*6,y*6,col,k*.26,k*tail*.26,cam)
      this.halo.stroke(a,b,x*2.3,y*2.3,col,k*.76,k*tail*.76,cam)
      this.ribbon.stroke(a,b,x,y,white,k,k*tail,cam)
    }
    const ring=(p:T.Vector3,d:T.Vector3,r:number,k:number,color:Color)=>{
      const x=d.clone().cross(up).normalize(),y=x.clone().cross(d).normalize()
      let last=p.clone().addScaledVector(x,r)
      for(let i=1;i<=36;i++){
        const a=i*tau/36
        const v=p.clone().addScaledVector(x,Math.cos(a)*r).addScaledVector(y,Math.sin(a)*r)
        this.halo.stroke(last,v,r*.072,r*.072,color,k,k,cam);last=v
      }
    }
    const lens=(p:T.Vector3,d:number,k:number,col:Color)=>{
      const r=Math.max(d,size(p)*12)
      this.light.addPoint(p,r*2.7,...col,k*.66)
      this.light.addPoint(p,r,...white,k*1.45)
      const x=new V().setFromMatrixColumn(cam.matrixWorld,0)
      const beam=Math.min(r,size(p)*44)
      for(const side of [-1,1])this.halo.stroke(p,p.clone().addScaledVector(x,side*beam*2.4),beam*.056,.02,col,k*.69,0,cam)
    }
    const r=s.p[0].arsenal
    let refraction=false
    if(s.p[0].relic){
      const brush:FXBrush={cam,light:this.light,haze:this.haze,ribbon:this.ribbon,halo:this.halo,size,line,lens}
      refraction=this.wake.draw(s,brush,t*60)
      this.burst.draw(s,brush,t*60,focus)
      if(since(s.config.rules,7))this.fragments(brush,t*60)
    }
    if(r&&s.p[0].life&&r.kind!=='salvo'&&r.kind!=='fence'&&r.end!==r.origin){
      const o=new V(...r.origin),end=new V(...r.end),v=end.clone().sub(o)
      const f=Math.min(1,r.age/r.charge),d=v.clone().normalize()
      const firing=r.age>=r.charge
      const col=r.kind==='sun'?sun:gold
      if(!firing){
        const scale=.5+f*1.8
        // One charging muzzle, with the rail cooling to white at the instant
        // of commitment. Leave the wings and the pilot's target box readable.
        const relic=s.p[0].relic,committed=relic&&r.charge-r.age<=commitTicks(s)
        const r7=since(s.config.rules,7)
        if(relic&&since(s.config.rules,10)&&r.kind==='lance'){
          const to=v.length(),p=new V(),q=new V(),eye=cam.position.clone().sub(o).dot(d)
          const tint:Color=committed?[1,.14,.06]:[1,.76,.28]
          const coreCol:Color=committed?[1,.9,.82]:[1,.94,.76]
          for(let u=0;u<to;){
            p.copy(o).addScaledVector(d,u)
            const px=size(p),stepLen=Math.max(16,Math.min(180,px*30))
            const nextU=Math.min(to,u+stepLen)
            q.copy(o).addScaledVector(d,nextU)
            const strength=.22+.78*T.MathUtils.smoothstep(Math.abs(eye-u),4,95)
            const k=T.MathUtils.smoothstep(cam.position.distanceTo(p),3,16)*(committed?.98:.58+f*.24)*strength
            const w1=px*(committed?1.45:.75),w2=size(q)*(committed?1.45:.75)
            this.halo.stroke(p,q,w1*2.9,w2*2.9,tint,k*(committed?.55:.28),k*(committed?.55:.28),cam)
            this.ribbon.stroke(p,q,w1,w2,coreCol,k*(committed?.92:.58),k*(committed?.92:.58),cam)
            u=nextU
          }
          if(!committed){
            const span=Math.min(to,2600)
            for(let j=0;j<5;j++){
              const along=((j/5+t*2.1)%1)*span
              p.copy(o).addScaledVector(d,along)
              q.copy(o).addScaledVector(d,Math.max(0,along-Math.max(18,size(p)*24)))
              const k=T.MathUtils.smoothstep(cam.position.distanceTo(p),4,20)
              this.halo.stroke(p,q,size(p)*2.4,.2,tint,k*.82,0,cam)
              this.light.addPoint(p,Math.max(1.8,size(p)*9),1,.82,.42,k*.72)
            }
          }else{
            const tgt=s.p[r.target]
            const lockDist=tgt?.life?Math.min(to,Math.max(60,new V(tgt.x-o.x,tgt.y-o.y,tgt.z-o.z).dot(d))):Math.min(to,1400)
            const lockPos=o.clone().addScaledVector(d,lockDist)
            const leftFrac=Math.max(0,Math.min(1,(r.charge-r.age)/Math.max(1,commitTicks(s))))
            const ringR=11+26*leftFrac
            const alpha=.82*T.MathUtils.smoothstep(cam.position.distanceTo(lockPos),6,28)
            if(alpha>.02)ring(lockPos,d,ringR,alpha,tint)
          }
        }else if(relic){
          const k=T.MathUtils.smoothstep(cam.position.distanceTo(o),22,108)
          const intensity=(.29+f*.59+(committed?.23:0))*k
          lens(o,1.6+scale*1.09,intensity*(r7?.73:1),committed?[1,.42,.084]:[1,.21,.045])
          const inner=o.clone().addScaledVector(d,.72+1.73*f)
          this.light.addPoint(inner,Math.max(size(o)*6.1,1.65),1,.91,.64,1.14*intensity)
          if(r7&&committed){
            // One brief sunlit glint when tracking commits, then a white
            // core. The projectile, flash and pressure collar wait for fire.
            const elapsed=commitTicks(s)-(r.charge-r.age)
            const pulse=1-T.MathUtils.smoothstep(elapsed,1,10)
            const response=k*(.23+.77*pulse)
            const width=Math.max(.28,1.32*size(o)),right=new V().setFromMatrixColumn(cam.matrixWorld,0)
            for(const side of [-1,1]){
              const p=inner.clone().addScaledVector(right,side*Math.max(4,size(o)*(12+21*pulse)))
              this.halo.stroke(inner,p,width,.031,[1,.77,.38],response*.91,0,cam)
            }
          }
        }else lens(o,5*scale,f+.26,col)
        if(!relic)for(let i=0;i<29;i++){
          const a=t*2.7+i*2.4,b=(t*1.43+hash(i))%1
          const p=o.clone().add(new V(Math.cos(a),hash(i*91.67)*2-1,Math.sin(a)).multiplyScalar(5*scale*b*b))
          this.light.addPoint(p,.23+.48*f,...hot,.75*b)
        }
        if(relic&&since(s.config.rules,10)&&r.kind==='lance'){
          const to=v.length(),p=new V(),q=new V(),eye=cam.position.clone().sub(o).dot(d)
          const tint:Color=committed?[1,.14,.06]:[1,.76,.28]
          const coreCol:Color=committed?[1,.9,.82]:[1,.94,.76]
          for(let u=0;u<to;){
            p.copy(o).addScaledVector(d,u)
            const px=size(p),stepLen=Math.max(16,Math.min(180,px*30))
            const nextU=Math.min(to,u+stepLen)
            q.copy(o).addScaledVector(d,nextU)
            const strength=.22+.78*T.MathUtils.smoothstep(Math.abs(eye-u),4,95)
            const k=T.MathUtils.smoothstep(cam.position.distanceTo(p),3,16)*(committed?.98:.58+f*.24)*strength
            const w1=px*(committed?1.45:.75),w2=size(q)*(committed?1.45:.75)
            this.halo.stroke(p,q,w1*2.9,w2*2.9,tint,k*(committed?.55:.28),k*(committed?.55:.28),cam)
            this.ribbon.stroke(p,q,w1,w2,coreCol,k*(committed?.92:.58),k*(committed?.92:.58),cam)
            u=nextU
          }
          if(!committed){
            const span=Math.min(to,2600)
            for(let j=0;j<5;j++){
              const along=((j/5+t*2.1)%1)*span
              p.copy(o).addScaledVector(d,along)
              q.copy(o).addScaledVector(d,Math.max(0,along-Math.max(18,size(p)*24)))
              const k=T.MathUtils.smoothstep(cam.position.distanceTo(p),4,20)
              this.halo.stroke(p,q,size(p)*2.4,.2,tint,k*.82,0,cam)
              this.light.addPoint(p,Math.max(1.8,size(p)*9),1,.82,.42,k*.72)
            }
          }else{
            const tgt=s.p[r.target]
            const lockDist=tgt?.life?Math.min(to,Math.max(60,new V(tgt.x-o.x,tgt.y-o.y,tgt.z-o.z).dot(d))):Math.min(to,1400)
            const lockPos=o.clone().addScaledVector(d,lockDist)
            const leftFrac=Math.max(0,Math.min(1,(r.charge-r.age)/Math.max(1,commitTicks(s))))
            const ringR=11+26*leftFrac
            const alpha=.82*T.MathUtils.smoothstep(cam.position.distanceTo(lockPos),6,28)
            if(alpha>.02)ring(lockPos,d,ringR,alpha,tint)
          }
        }else if(relic){
          // A thin broken fire-control trace. A single ribbon spanning the
          // whole shot would grow to screen-filling width next to the camera.
          const to=v.length(),p=new V(),q=new V()
          const tint:Color=committed?[1,.58,.14]:[1,.8,.54]
          const eye=r7?cam.position.clone().sub(o).dot(d):0
          for(let u=0;u<to;){
            p.copy(o).addScaledVector(d,u)
            const px=size(p),length=Math.max(1.25,px*14)
            q.copy(o).addScaledVector(d,Math.min(to,u+length))
            // Distant hints should converge on the locked ray, not draw a
            // thick broken line all the way across the chase aircraft.
            const strength=r7?(.21+.79*T.MathUtils.smoothstep(Math.abs(eye-u),4,95)):1
            const k=T.MathUtils.smoothstep(cam.position.distanceTo(p),3,16)*(committed?1:r7?.36:.56)*strength
            this.ribbon.stroke(p,q,px*2.22,size(q)*2.22,[.21,.085,.045],k*.55,k*.55,cam)
            this.ribbon.stroke(p,q,px*1.26,size(q)*1.26,tint,k*.87,k*.87,cam)
            if(r7&&committed)this.halo.stroke(p,q,px*2.86,size(q)*2.86,[1,.49,.12],k*.28,k*.28,cam)
            u+=length*(r7&&committed?1.32:1.7)
          }
        }else{
          this.halo.stroke(o,end,Math.max(.036,size(o)*1.22),Math.max(.052,size(end)*1.22),col,.55+f*.35,.33+f*.49,cam)
          this.ribbon.stroke(o,end,Math.max(.03,size(o)*.8),Math.max(.032,size(end)*.8),col,.5,.65,cam)
        }
      }else if(r.kind==='sun'){
        const f=Math.min(1,(r.age-r.charge+1)/5,(r.duration+r.charge-r.age)/5)
        const power=f*(1+.08*Math.sin(t*50))
        line(o,end,1.45,col,power,1,2.2)
        this.halo.stroke(o,end,12,24,sun,.33*power,.36*power,cam)
        lens(o,8.7,power*1.32,sun);lens(end,15,power,sun)
        for(let i=0;i<44;i++){
          const u=(hash(i)+t*1.47)%1
          const p=o.clone().addScaledVector(v,u)
          const off=new V(Math.sin(4*i+t*18),Math.cos(4*i+t*18),.1).multiplyScalar(1.4+hash(i)*1.8)
          this.halo.stroke(p.clone().add(off),p.addScaledVector(d,-17),1,.15,gold,.88,0,cam)
        }
        for(let k=0;k<4;k++){
          const u=(t*2.57+k/4)%1
          ring(o.clone().addScaledVector(d,6+21*u),d,1.3+u*2.6,power*(1-u)*.51,gold)
        }
      }
    }
    for(const [id,pts] of this.tails){
      const head=pts[pts.length-1],pkt=s.projectiles.find(p=>p.id===id)
      const lance=pkt?.special==='lance'||pts.length>1&&pts[0].p.distanceTo(pts[1].p)>28
      const life=lance?19:104
      if(t*60-head.tick>life)continue
      for(let i=1;i<pts.length;i++){
        const {p,tick}=pts[i],age=t*60-tick
        if(age>life||age<0)continue
        const old=pts[i-1].p,f=1-age/life
        if(lance){
          line(p,old,.24+.75*(1-f),gold,f*f,.94,1.42)
          if(i%3===1)ring(p,p.clone().sub(old).normalize(),1.6+age*1.04,f*f*.38,hot)
        }else{
          if(pts[i].cold){
            if(age<23){
              const w=Math.max(size(p)*1.38,.31),fade=.4*(1-age/23)
              this.ribbon.stroke(p,old,w,w,[.82,.9,1],fade,fade*.74,cam)
            }
            continue
          }
          const width=Math.max(size(p)*2.15,.56+age*.032)
          this.ribbon.stroke(p,old,width,width,[.94,.91,.86],.65*f,.61*f,cam)
          if(age<24)line(p,old,.36,sun,.96*(1-age/24),.91,1.34)
          if(i%2===0)this.haze.addPoint(p,2.8+age*.135,.76,.77,.77,.21*f)
        }
      }
      if(pkt){
        const p=head.p
        const physical=s.p[0].relic&&!lance
        const clear=physical?T.MathUtils.smoothstep(cam.position.distanceTo(p),18,108):1
        if(head.cold){
          lens(p,2.35,.86*clear,[.79,.92,1])
          continue
        }
        lens(p,lance?9:4.6,(lance?1.72:1.14)*clear,lance?gold:sun)
        if(!lance){
          const d=new V(pkt.dx,pkt.dy,pkt.dz)
          const source=physical?p.clone().addScaledVector(d,-1.54):p
          line(source,p.clone().addScaledVector(d,-18),.49,sun,.38+.92*clear,.01)
        }
      }
    }
    for(const b of this.shocks){
      const a=t*60-b.tick,d=b.d
      if(a<0||a>=44)continue
      if(b.kind==='ignition'){
        if(a<10){
          const k=1-a/10
          ring(b.p,d,1.2+.4*a,k*.58,hot)
          lens(b.p,9,k*1.58,gold)
        }
        continue
      }
      if(b.kind==='salvo'){
        if(a<6)lens(b.p,5,1-a/6,gold)
        continue
      }
      const impact=b.kind==='impact'
      const exposure=impact&&s.p[0].relic ? .38+.62*T.MathUtils.smoothstep(cam.position.distanceTo(b.p),19,99) : 1
      const k=(1-a/44)*exposure
      const radius=impact?6+2*a:1+.62*a
      const p=b.p.clone().addScaledVector(d,impact?0:1.65*a)
      ring(p,d,radius,k*k*(impact?.8:.49),impact?sun:hot)
      if(a<10)lens(p,impact?28:14,(1-a/10)*1.6*exposure,gold)
      for(let j=0;j<14;j++){
        const v=new V(hash(j*11)-.5,hash(j*41+3)-.5,hash(j*7)-.5)
        const spot=b.p.clone().addScaledVector(v,radius)
        if(!impact)spot.addScaledVector(d,a*.62)
        this.haze.addPoint(spot,(5+a*.28)*(impact?2:1),.72,.61,.54,.34*k*k)
        if(impact)line(spot,spot.clone().addScaledVector(v,-6),.26,gold,k*k,0)
      }
    }
    this.ribbon.flush();this.halo.flush();this.light.flush(px);this.haze.flush(px)
    return refraction||this.ribbon.visible||this.halo.visible||this.light.visible
  }
}
