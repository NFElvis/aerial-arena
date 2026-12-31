import * as T from 'three'
import {since} from './rules.ts'
import {orientation} from '../core.ts'
import type {Raid,RaidRound} from './types.ts'
import type {FXBrush} from './specialFx.ts'
import {X01_Fence,X01_Muzzle,X01_Salvo} from './aceModel01Layout.ts'

const V=T.Vector3,smooth=T.MathUtils.smoothstep,tau=Math.PI*2
const hash=(n:number)=>{const h=Math.sin(n*121.4+3.92)*39417.47;return h-Math.floor(h)}
type Shot={p:T.Vector3,dir:T.Vector3,tick:number,kind:'salvo'|'lance'|'fence'}
type Burst={p:T.Vector3,tick:number,radius:number,id:number}
type VolumeSlot={
  group:T.Group,
  shell:T.Mesh<T.SphereGeometry,T.ShaderMaterial>,
  core:T.Mesh<T.SphereGeometry,T.MeshBasicMaterial>,
  shellMat:T.ShaderMaterial,
  coreMat:T.MeshBasicMaterial
}

const maxVolumes=12
function makeShellMat(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,blending:T.AdditiveBlending,
    uniforms:{uColor:{value:new T.Color(1,.28,.08)},uAlpha:{value:.5},uProgress:{value:0},uTime:{value:0}},
    vertexShader:`
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main(){
        vec4 worldPos=modelMatrix*vec4(position,1.0);
        vNormalDir=normalize(mat3(modelMatrix)*normal);
        vViewDir=normalize(cameraPosition-worldPos.xyz);
        vUv=uv;
        gl_Position=projectionMatrix*viewMatrix*worldPos;
      }`,
    fragmentShader:`
      uniform vec3 uColor;
      uniform float uAlpha;
      uniform float uProgress;
      uniform float uTime;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main(){
        float fresnel=pow(1.0-abs(dot(normalize(vNormalDir),normalize(vViewDir))),2.1);
        float scan=0.07+0.13*max(0.0,sin((vUv.y-uTime*0.45)*44.0));
        float grid=smoothstep(0.955,1.0,abs(sin((vUv.y-0.5)*3.14159265*6.0)));
        float a=clamp(uAlpha*(fresnel*1.18+scan*(0.35+0.65*uProgress)+grid*0.24),0.0,0.92);
        gl_FragColor=vec4(uColor*(0.85+0.4*fresnel),a);
      }`
  })
}

// R4 rail gas, time-fuse marks and airbursts use the fire-control data.
// The marks are outlines of the actual danger volumes, not extra rounds.
export class RelicBurst{
  private shots:Shot[]=[]
  private bursts:Burst[]=[]
  private center=new V()
  private p=new V()
  private q=new V()
  private d=new V()
  private right=new V()
  private top=new V()
  readonly volumes=new T.Group()
  private slots:VolumeSlot[]=[]
  constructor(){
    const shellGeo=new T.SphereGeometry(1,24,16),coreGeo=new T.SphereGeometry(1,18,12)
    for(let i=0;i<maxVolumes;i++){
      const shellMat=makeShellMat()
      const coreMat=new T.MeshBasicMaterial({color:0xff9038,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,opacity:.2})
      const shell=new T.Mesh(shellGeo,shellMat),core=new T.Mesh(coreGeo,coreMat)
      shell.renderOrder=7;shell.frustumCulled=false
      core.renderOrder=7;core.frustumCulled=false
      const group=new T.Group();group.visible=false;group.add(core,shell)
      this.volumes.add(group)
      this.slots.push({group,shell,core,shellMat,coreMat})
    }
    this.volumes.visible=false
  }
  reset(){this.shots=[];this.bursts=[];for(const slot of this.slots)slot.group.visible=false}
  record(s:Raid){
    for(const q of s.projectiles){
      if(q.born!==s.tick)continue
      const kind=q.special
      if(kind!=='salvo'&&kind!=='lance'&&kind!=='fence')continue
      this.shots.push({p:new V(q.x,q.y,q.z),dir:new V(q.dx,q.dy,q.dz).normalize(),tick:s.tick,kind})
    }
    for(const h of s.contacts)if(h.special==='fence'){
      // The central record owns the whole blast. Collateral hit records
      // only carry damage and are already handled by RaidEffects.
      if(h.airburst||!h.splash)this.bursts.push({p:new V(h.x,h.y,h.z),tick:s.tick,radius:h.airburst?h.radius??64:18,id:h.id})
    }
    while(this.shots.length&&s.tick-this.shots[0].tick>52)this.shots.shift()
    while(this.bursts.length&&s.tick-this.bursts[0].tick>140)this.bursts.shift()
  }
  private vent(shot:Shot,b:FXBrush,tick:number){
    const {light,haze,lens,halo,cam}=b
    const a=(tick-shot.tick)/60
    if(a<0||a>.82)return
    const launch=shot.kind==='lance'
    const k=1-smooth(a,.018,launch?.74:.49)
    const close=smooth(cam.position.distanceTo(shot.p),9,56)
    if(a<.18)lens(shot.p,launch?9:5.1,(1-a/.18)*close*(launch?1.29:.77),[1,.41,.07])
    if(launch){
      // The pressure collar is asymmetric when seen obliquely. It spreads
      // across the muzzle plane, then drifts along the line of fire.
      this.right.set(0,1,0).cross(shot.dir)
      if(this.right.lengthSq()<.001)this.right.set(1,0,0)
      this.right.normalize()
      this.top.crossVectors(shot.dir,this.right)
      const r=2+22*(1-Math.exp(-a*6.1))
      const size=r*.39+1.37+b.size(shot.p)*2.5
      for(let i=0;i<34;i++){
        const theta=i*tau/34,f=hash(57+i)
        const lip=r*(.91+.14*f+.035*Math.sin(5*theta))
        this.p.copy(shot.p).addScaledVector(shot.dir,a*(7+9*f))
          .addScaledVector(this.right,lip*Math.cos(theta)).addScaledVector(this.top,lip*Math.sin(theta))
        haze.addPoint(this.p,size*(.71+.36*f),.95,.9,.78,(.14+.15*f)*k*close)
      }
    }
    for(let j=0;j<(launch?24:10);j++){
      const f=hash(j*3),d=this.d.set(f-.5,hash(j*3+1)-.5,hash(j*3+2)-.5)
      const p=this.p.copy(shot.p).addScaledVector(shot.dir,a*(launch?51:17))
        .addScaledVector(d,(launch?4:2)+a*(launch?38:23))
      p.y+=a*1.8
      haze.addPoint(p,(launch?4:2.7)+a*8,.79,.83,.88,k*.26*close)
      if(!launch&&j%3===0&&a<.26){
        light.addPoint(p,1.45+3*f,1,.57,.16,(1-a/.26)*close)
        this.q.copy(p).addScaledVector(d,3.25)
        halo.stroke(p,this.q,.33,.033,[1,.45,.09],k*close,0,cam)
      }
    }
  }
  private shell(round:RaidRound,b:FXBrush,tick:number,s:Raid){
    const {cam,size,light,haze,ribbon,halo,line}=b
    const p=this.p.copy(round),dir=this.d.set(round.dx,round.dy,round.dz)
    const width=Math.max(.21,size(p)*1.66)
    const k=smooth(cam.position.distanceTo(p),5,28)
    this.q.copy(p).addScaledVector(dir,-Math.min(74,Math.max(0,tick-round.born)*round.pace))
    ribbon.stroke(p,this.q,width*2.1,width*1.13,[.25,.13,.112],.94*k,.28*k,cam)
    line(p,this.q,width,[1,.29,.066],1.34*k,.05,1.33)
    light.addPoint(p,Math.max(2.3,size(p)*13),1,.41,.09,1.86*k)
    for(let j=0;j<6&&j<tick-round.born;j++){
      this.q.copy(p).addScaledVector(dir,-11-j*18)
      haze.addPoint(this.q,width*4.36+j*.61,.62,.61,.63,(.24-.036*j)*k)
    }
    if(round.burst&&round.pop&&round.pop>tick&&!since(s.config.rules,10)){
      const center=this.center.set(...round.burst)
      const radius=round.radius??64,dist=cam.position.distanceTo(center)
      const fade=smooth(dist,radius*.77,radius*1.82)*(1-smooth(dist,2750,4600))
      if(fade<.01)return
      const left=round.pop-tick
      const progress=1-Math.min(1,left/Math.max(1,round.pop-round.born))
      const urgency=smooth(progress,.37,.98)
      const alpha=fade*(.49+.44*progress)
      // Project the spherical fragmentation radius as a broken amber rim.
      // Its moving inner ticks count down instead of blinking at the player.
      const normal=dir.subVectors(cam.position,center).normalize()
      this.right.set(0,1,0).cross(normal)
      if(this.right.lengthSq()<.001)this.right.set(1,0,0)
      this.right.normalize()
      this.top.crossVectors(normal,this.right)
      const at=(v:T.Vector3,a:number,r:number)=>v.copy(center)
        .addScaledVector(this.right,r*Math.cos(a)).addScaledVector(this.top,r*Math.sin(a))
      const w=Math.max(.49,1.52*size(center))
      const orange:[number,number,number]=[1,.57-.39*urgency,.074]
      for(let i=0;i<48;i++){
        if(i%6>3)continue
        const a=i*tau/48
        at(p,a,radius);at(this.q,a+tau/48,radius)
        ribbon.stroke(p,this.q,w*1.87,w*1.87,[.11,.046,.033],alpha*.86,alpha*.86,cam)
        ribbon.stroke(p,this.q,w,w,orange,alpha,alpha,cam)
        if(urgency>.05)halo.stroke(p,this.q,w*2.7,w*2.7,orange,urgency*.58*alpha,urgency*.58*alpha,cam)
      }
      for(let i=0;i<4;i++){
        const a=(i+progress)*tau/4
        at(p,a,radius*(.39+.55*progress));at(this.q,a,radius*(.55+.5*progress))
        ribbon.stroke(p,this.q,w*.32,w*1.45,[1,.78,.47],.27*alpha,alpha,cam)
        light.addPoint(this.q,w*(5+6*urgency),1,.31,.054,alpha*.78)
      }
    }
  }
  private explosion(e:Burst,b:FXBrush,tick:number){
    const t=(tick-e.tick)/60
    if(t<0||t>2.3)return
    const {cam,light,haze,ribbon,halo,size}=b
    const dist=cam.position.distanceTo(e.p),limit=smooth(dist,10,102)*(1-smooth(dist,3600,5300))
    if(dist>5300)return
    const flash=1-smooth(t,0,.43),ash=1-smooth(t,.44,2.26)
    const r=e.radius,reach=r*(1-Math.exp(-t*7.8))
    const w=Math.max(.23,size(e.p)*1.22)
    light.addPoint(e.p,.78*r,1,.55,.19,flash*2.2*limit)
    light.addPoint(e.p,r*1.84,1,.13,.023,flash*limit)
    const p=this.p,q=this.q
    // Anisotropic lobes and dark smoke against bright sky. The leading
    // fragments reach the simulated radius and fall away into the wind.
    for(let i=0;i<46;i++){
      const k=17*i+e.id
      const dir=this.d.set(hash(k+1)-.5,hash(k+2)-.5,hash(k+3)-.5).normalize()
      const f=hash(k+4)
      if(i<21&&ash>.001){
        const hot=(1-smooth(t,.05,.29+.44*f))
        const a=reach*(.063+.26*f)+t*6.2
        p.copy(e.p).addScaledVector(dir,a)
        p.y+=t*t*(1.6+4*f);p.x+=t*5
        const close=smooth(cam.position.distanceTo(p),7,43)
        const rad=(.11+.37*f)*(8+reach)+t*5
        haze.addPoint(p,rad,.114+.57*hot,.112+.17*hot,.125+.037*hot,.79*ash*close)
        light.addPoint(p,rad*1.45,1,.25+.37*f,.042,hot*1.13*close)
      }
      if(t>1.28)continue
      const a=reach*(.61+.51*f)+t*4
      p.copy(e.p).addScaledVector(dir,a);p.y-=5.1*t*t
      const fade=(1-smooth(t,.123,.51+.73*f))*smooth(cam.position.distanceTo(p),5,34)
      if(fade<.005)continue
      q.copy(p).addScaledVector(dir,-Math.min(a,(.17+.23*f)*r)*(1-t*.64))
      ribbon.stroke(p,q,w,w*.17,[1,.87,.55],fade,.04*fade,cam)
      halo.stroke(p,q,w*3.65,w*.72,[1,.21,.043],1.25*fade,0,cam)
      light.addPoint(p,4.14*w,1,.32,.061,1.2*fade)
      if(i%3===0)haze.addPoint(q,2+t*4.1,.19,.2,.22,.46*fade)
    }
  }
  private updateVolumes(s:Raid,b:FXBrush,tick:number,focus:number){
    const r10=since(s.config.rules,10)
    this.volumes.visible=r10
    if(!r10){
      for(const slot of this.slots)slot.group.visible=false
      return
    }
    const viewer=s.p[focus]?.life?s.p[focus]:s.p.find((p,j)=>j>0&&p.life)
    const items:{x:number,y:number,z:number,radius:number,left:number,total:number}[]=[]
    for(const q of s.projectiles)if(q.special==='fence'&&q.burst&&q.pop&&q.pop>tick){
      items.push({x:q.burst[0],y:q.burst[1],z:q.burst[2],radius:q.radius??64,
        left:q.pop-tick,total:Math.max(1,q.pop-q.born)})
    }
    const rack=s.p[0].arsenal
    if(s.p[0].life&&rack?.kind==='fence'&&rack.spread){
      const total=Math.max(1,rack.charge+(rack.fuse??131))
      const left=Math.max(1,rack.charge-rack.age+(rack.fuse??131))
      for(let i=rack.fired;i<rack.spread.length;i++){
        const [x,y,z]=rack.spread[i].aim
        items.push({x,y,z,radius:rack.radius??64,left,total})
      }
    }
    const camPos=b.cam.position,sec=tick/60
    for(let i=0;i<this.slots.length;i++){
      const slot=this.slots[i],item=items[i]
      if(!item){slot.group.visible=false;continue}
      const center=this.center.set(item.x,item.y,item.z)
      const dist=camPos.distanceTo(center)
      const fade=smooth(dist,5,22)*(1-smooth(dist,2800,4800))
      if(fade<.01){slot.group.visible=false;continue}
      const progress=1-Math.min(1,item.left/item.total)
      const leftSec=item.left/60
      const gap=viewer?Math.hypot(item.x-(viewer.x+viewer.vx*leftSec),item.y-(viewer.y+viewer.vy*leftSec),item.z-(viewer.z+viewer.vz*leftSec)):Infinity
      const intercept=gap<item.radius+12
      slot.group.visible=true
      slot.group.position.copy(center)
      slot.shell.scale.setScalar(item.radius)
      slot.core.scale.setScalar(item.radius*(.18+.8*progress))
      if(intercept){
        slot.shellMat.uniforms.uColor.value.setRGB(1,.28,.08)
        slot.shellMat.uniforms.uAlpha.value=fade*(.55+.35*progress)
        slot.coreMat.color.setRGB(1,.56,.16)
        slot.coreMat.opacity=fade*(.16+.34*progress)
      }else{
        slot.shellMat.uniforms.uColor.value.setRGB(.28,.88,.78)
        slot.shellMat.uniforms.uAlpha.value=fade*(.24+.16*progress)
        slot.coreMat.color.setRGB(.42,.95,.86)
        slot.coreMat.opacity=fade*(.07+.15*progress)
      }
      slot.shellMat.uniforms.uProgress.value=progress
      slot.shellMat.uniforms.uTime.value=sec
      b.light.addPoint(center,item.radius*.55,intercept?1:.28,intercept?.35:.88,intercept?.08:.78,fade*(intercept?.36:.14))
    }
  }
  draw(s:Raid,b:FXBrush,tick:number,focus=1){
    const a=s.p[0],rack=a.arsenal
    if(a.life&&rack){
      const q=orientation(a)
      if(rack.kind==='salvo'||rack.kind==='fence'){
        const pressure=smooth(rack.age/Math.max(1,rack.charge),.44,1)
        // Hot gas and cold bleed air follow the real doors as the plane
        // rotates. Ejected smoke is released to world space on launch.
        const upper=rack.kind==='salvo',stations=upper?X01_Salvo:X01_Fence
        const doors=smooth(rack.age,0,rack.charge)*smooth(rack.duration+rack.charge-rack.age,0,7)
        for(let i=rack.fired;i<stations.length;i++){
          const open=upper?smooth(doors,.031+i*.034,.548+i*.05):smooth(doors,.29,.742)
          if(open<.08)continue
          const p=this.p.set(...stations[i])
          if(!upper)p.y+=(1-open)*.931
          p.applyQuaternion(q).add(a)
          const bright=(i===rack.fired?1:.37)*open
          b.light.addPoint(p,3.9,1,.35,.09,pressure*bright)
          this.q.set(0,upper?.64:-.64,1.02+.29*Math.sin(.2*tick+i)).applyQuaternion(q).add(p)
          b.haze.addPoint(this.q,2.07,.88,.9,.94,pressure*.32*bright)
        }
      }else if(rack.kind==='lance'&&rack.age<rack.charge){
        const u=rack.age/rack.charge
        const p=this.p.set(...X01_Muzzle).applyQuaternion(q).add(a)
        b.haze.addPoint(p,3.6+u*2,.89,.85,.76,.41*u)
      }
    }
    this.updateVolumes(s,b,tick,focus)
    for(const shot of this.shots)this.vent(shot,b,tick)
    for(const q of s.projectiles)if(q.special==='fence')this.shell(q,b,tick,s)
    for(const e of this.bursts)this.explosion(e,b,tick)
  }
}
