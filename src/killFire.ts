import {Quaternion,Vector3 as V,type Vector4} from 'three'
import {pathPose,tailPosition,tornPosition,wingRelease,type FlightPath} from './aftermath.ts'
import {contactPoint} from './contactArt.ts'
import type {Contact} from './projectiles.ts'
import {fleet} from './fleet.ts'
import type {EndInk} from './endInk.ts'
import type {EndExposure} from './endGlow.ts'

type Canvas=Pick<EndInk,'camera'|'height'|'px'|'light'|'smoke'>
const unit=(t:number)=>Math.min(1,Math.max(0,t))
function rise(a:number,b:number,t:number){
  const u=unit((t-a)/(b-a))
  return u*u*(3-2*u)
}
function grain(n:number){
  const r=Math.imul(n^(n>>>16),0x9e3779b1)
  return (Math.imul(r^(r>>>13),0x85ebca6b)>>>0)/4294967296
}

// Work in the same moving frame as the skin and the broken parts. The
// contact itself is authoritative. The trailing fire starts at that point
// and moves aft to the surviving wing root, broken spar or engine duct.
function source(track:FlightPath,hit:Contact,side:number){
  const {origin:a,kind}=track,pose=track.samples[0],scale=fleet[a.jet].distance
  const start=contactPoint(hit,a).sub(pose.p).applyQuaternion(pose.q.clone().invert())
  const normal=start.clone()
  normal.z*=.28
  if(normal.lengthSq()<.01)normal.set(side,.5,0)
  normal.normalize()
  const wing=kind==='wing',engine=kind==='burn'
  const aft=wing?new V(2.30*track.side,.31,2.74):track.sever!==undefined?new V(.68*side,.68,4.17):
    engine?new V(a.jet==='wisp'?0:side*1.12,.63,5.9):new V(1.16*side,.92,3.74)
  aft.multiplyScalar(scale)
  // A proximity burst never has a local breach. Only its delayed wake
  // follows the wounded jet; the blast itself stays at the actual fuse.
  if(hit.splash)start.copy(aft)
  const rot=new Quaternion(),offset=new V()
  return (p:V,t:number,stand=0)=>{
    pathPose(track,t,p,rot)
    const move=rise(.008,.115,t)
    offset.copy(start).lerp(aft,move).addScaledVector(normal,stand*(1-move))
    offset.y+=stand*move*.52
    offset.x+=side*stand*move*.52
    return p.add(offset.applyQuaternion(rot))
  }
}

// A small, local reflection, independent of the number of scene lights.
// A seek before contact resets it even if the same material is reused.
export function fireLight(target:Vector4,track:FlightPath,hit:Contact,ex:EndExposure,end:number){
  target.set(0,0,0,0)
  const t=ex.age
  if(!(t>=0&&t<3.1&&end>=0&&end<=track.limit)||ex.quiet||track.kind==='pass'||track.kind==='ground')return
  const burst=track.kind==='breakup',side=ex.stain??track.side
  const point=source(track,hit,side)(new V(),end,1.6)
  const first=(.38+rise(0,.043,t))*(1-rise(.07,.47,t))
  const glow=burst?0:.34*rise(.06,.20,t)*(1-rise(2.25,3.1,t))*(.83+.17*Math.sin(26*t+side))
  const power=hit.splash?glow*rise(.16,.42,t):(first+glow)*(burst?1.48:1)
  target.set(point.x,point.y,point.z,power)
}

// Clock t is time on screen, end is motion time (slower through the hit).
// The pressure front opens during the initial hold. Later fires, sparks and
// soot inherit the moving pose at their own birth, never the last draw.
export function paintKillFire(track:FlightPath,hit:Contact,ex:EndExposure,end:number,art:Canvas){
  const t=ex.age
  if(!(t>=0&&t<=4.5&&end>=0&&end<=5)||track.kind==='pass'||track.kind==='ground')return
  const {origin:a,kind}=track,quiet=ex.quiet,side=ex.stain??track.side
  const split=kind==='breakup',wing=kind==='wing',heavy=hit.kind==='chaser'
  const scale=fleet[a.jet].distance,seed=hit.id*991,src=source(track,hit,side)
  const pose=track.samples[0],p=new V(),q=new Quaternion(),axis=new V(),tip=new V()
  const x=new V(side,0,0).applyQuaternion(pose.q),y=new V(0,1,0).applyQuaternion(pose.q)
  const wind=new V(0,0,1).applyQuaternion(pose.q)
  const cam=art.camera,m=cam.matrixWorldInverse.elements
  function span(d:number,limit:number){
    const depth=-(m[2]*p.x+m[6]*p.y+m[10]*p.z+m[14])
    return Math.min(d,Math.max(1,depth)*limit*art.height/art.px)
  }
  function angle(v:V){
    // Screen-space direction from a world-space tangent. Account for
    // perspective near the sides of the frame and the downward point UV.
    const dx=m[0]*v.x+m[4]*v.y+m[8]*v.z
    const dy=m[1]*v.x+m[5]*v.y+m[9]*v.z
    const dz=m[2]*v.x+m[6]*v.y+m[10]*v.z
    tip.copy(p).applyMatrix4(cam.matrixWorldInverse)
    return Math.atan2(dy*tip.z-dz*tip.y,dz*tip.x-dx*tip.z)
  }
  // For brush 9, RGB carry temperature, age and aspect rather than colour.
  function pocket(d:number,cap:number,heat:number,age:number,aspect:number,alpha:number,key:number,turn:number){
    if(alpha<.003)return
    art.smoke(p,span(d,cap),heat,age,aspect,Math.min(1,alpha),9+.93*grain(key+5),turn)
  }
  const energy=(split?1.30:heavy?1.1:wing?.89:1)*(quiet?.82:1)
  // A fast asymmetric flash just outside the metal. Let the aircraft
  // cross its own blast, so the fire behind it has parallax.
  if(t<1.28){
    const centre=new V(),eject=new V(),out=new V()
    const start=hit.splash?contactPoint(hit,a):src(new V(),0)
    out.copy(start).sub(pose.p)
    out.addScaledVector(wind,-.64*out.dot(wind))
    if(out.lengthSq()<.01)out.copy(y)
    out.normalize()
    if(!quiet&&t<.28){
      const hot=(.43+.57*rise(0,.034,t))*(1-rise(.046,.26,t))
      p.copy(start).addScaledVector(out,.39+.78*rise(0,.11,t))
      art.light(p,span(11.7*energy,.45),1,.32,.043,.69*hot,8,0)
      art.light(p,span(4.45*energy,.21),1,.84,.49,1.03*hot,8,0)
    }
    // Multiple lobes with independent ignitions and drift, from dark
    // outer overturn to the incandescent core. Keep the nose clear.
    const motion=split?0:Math.min(track.limit,(1-Math.exp(-end*9.8))*.096)
    if(hit.splash)centre.copy(start)
    else src(centre,motion,.64*scale)
    for(let i=0;i<15;i++){
      const k=seed+173*i,r=grain(k),inner=i>=9
      const birth=inner?.046*grain(k+1):.014+.098*grain(k+1)
      const life=inner?.38+.28*r:.73+.37*r
      const u=(t-birth)/life
      if(u<0||u>=1)continue
      const swell=1-Math.exp(-6.8*u),sweep=grain(k+2)*6.283
      eject.copy(x).multiplyScalar(Math.cos(sweep)).addScaledVector(y,Math.sin(sweep))
        .addScaledVector(out,inner?.36:.8).addScaledVector(wind,grain(k+4)*1.26-.34).normalize()
      p.copy(centre).addScaledVector(eject,(.22+swell*(inner?1.9:4.3+2.36*r))*energy*scale)
        .addScaledVector(wind,swell*(inner?1.34:2.4)*scale)
      p.y+=u*u*(3.1+r*4.2)
      const d=(inner?4.6+3.6*r:4.2+5.1*r)*(swell+.28+u*.33)*energy*scale
      const charge=rise(0,inner?.11:.15,u)*(1-rise(inner?.51:.46,1,u))
      const heat=(inner?.94:.74)+.21*r-1.07*rise(.18,.85,u)
      const turn=angle(eject)+.45*u
      pocket(d,inner?.37:.31,heat-(quiet?.25:0),u,1.06+.31*r,charge*(quiet?.63:inner?1:.86),k,turn)
      if(inner&&!quiet&&i%2===1){
        art.light(p,span(d*.95,.34),1,.29,.034,charge*.4*(1-rise(.23,.69,u)),8,0)
      }
    }
    // A few heavier shards leave broken black arcs among faster flecks.
    // Draw each arc in 3D at prior times along its own decelerating path.
    for(let i=0;i<(quiet?5:split?62:43);i++){
      const k=seed+i*293+41,r=grain(k),streak=i<6
      const b=grain(k+1)*(streak?.059:.118),life=streak?.62+.44*r:.21+.34*r
      const h=t-b
      if(h<0||h>=life)continue
      const az=i*2.39996+grain(k+2)*.53
      eject.copy(x).multiplyScalar(Math.cos(az)).addScaledVector(y,Math.sin(az))
        .addScaledVector(wind,grain(k+3)*1.62-.69).addScaledVector(out,.36).normalize()
      eject.multiplyScalar((streak?14+17*r:24+34*r)*energy*scale)
      if(!split&&!hit.splash)eject.addScaledVector(wind,-Math.min(48,a.speed*.21))
      const v=h/life,fade=1-rise(.33,1,v)
      const drag=streak?2.18:3.18
      const sample=(u:number)=>{
        p.copy(start).addScaledVector(eject,(1-Math.exp(-drag*u))/drag)
        p.y-=u*u*9.4
        axis.copy(eject).multiplyScalar(Math.exp(-drag*u))
        axis.y-=18.8*u
      }
      if(streak)for(let j=6;j>=1;j--){
        const u=h-.024*j
        if(u<=0)continue
        sample(u)
        const d=(.47+j*.19)*(.64+.63*r)*scale
        const c=.034+.027*r+.021*j
        art.smoke(p,span(d,.072),c,c*.81,c*.73,(1-j*.12)*fade*.64,5.05+.72*r,angle(axis))
      }
      if(quiet)continue
      sample(h)
      const width=span((streak?1.5+1.1*r:.82+r*2.7)*scale*(1-v*.66),.12)
      art.light(p,width,1,.38+.42*r,.071+.18*r,fade,7.18,angle(axis))
      if(streak)art.light(p,width*.68,1,.21,.02,fade*.87,8,0)
    }
  }
  if(split||end<=0)return
  // The short flame sits inside the longer charcoal wake. Sample fixed
  // emission times so neither the fire nor its curls pop on pause or seek.
  const step=.0075,cell=Math.floor(end/step)
  const open=track.sever??(wing?wingRelease:Infinity)
  const loss=Number.isFinite(open)?rise(open,open+.034,end)*(1-rise(open+.18,open+.49,end)):0
  const engine=kind==='burn',extra=engine?.44:1
  const on=(hit.splash?rise(.17,.425,t):rise(.016,.095,t))*(1-rise(2.6,4.3,t))
  for(let i=96;i>=0;i--){
    const n=cell-i,k=seed+n*157,r=grain(k)
    const born=(n-.35*r)*step,h=end-born
    if(born<0||born>=track.limit||h<0||h>=.72)continue
    const u=h/.72,eddy=Math.sin(born*16.7+.15*seed+1.23*Math.sin(born*22))
    src(p,born,.19)
    p.y+=h*(4.6+grain(k+1)*7.6)
    p.addScaledVector(x,h*(eddy*3.6+2.8*r-.52))
    const c=.014+.045*r+.085*u
    const body=(1-rise(.27,1,u))*rise(.007,.038,h)*extra
    const d=(4.2+21*u)*(.86+.51*r+.11*eddy)*scale
    const theta=angle(wind)
    art.smoke(p,span(d,.207),c,c*.91,c*.88,.83*body,5.04+.81*r,theta)
    if(i%3===0&&body>.05){
      p.addScaledVector(y,scale*(.8+u*3.1)*eddy)
      pocket(d*.88,.178,.03-.33*u,u,1.31,body*.68,k,theta)
    }
  }
  // Heat pulses along both sides of the break, then sheds individual
  // tongues. Preserve gaps where the smoke can roll over glowing fuel.
  const spacing=.0034,now=Math.floor(end/spacing)
  const flutter=.5+.5*Math.sin(21*end+.11*seed+1.4*Math.sin(end*11))
  const length=(engine?.039:.057)+.016*flutter+.02*loss
  for(let i=Math.ceil(length/spacing);i>=0;i--){
    const k=seed+(now-i)*71,r=grain(k),born=(now-i-.32*r)*spacing
    const u=(end-born)/length
    if(born<0||born>=track.limit||u<0||u>1)continue
    const curl=Math.sin(born*54+.11*seed+2.6*u)
    src(p,born,.36)
    p.addScaledVector(y,(.28+r*.34+curl*u*.85)*scale)
      .addScaledVector(x,(.06+u*(r-.26+.92*curl))*scale)
    p.y+=u*.96
    const fold=.5+.5*Math.sin(born*118+.21*seed+3.6*curl)
    const fade=on*(1-rise(.28,1,u))*(quiet?.58:1)*(.83+.17*fold)
    const heat=.82+.16*r+.11*flutter+.18*loss-.83*u-.23*fold*u-(quiet?.25:0)
    const width=(3.42+u*(1.62+fold*2.99)+2.25*r+loss*3.1)*scale
    const theta=angle(wind)+.21*curl
    pocket(width,.205,heat,u,1.27+.39*r,fade*.95,k,theta)
    if(!quiet&&i%3===0){
      art.smoke(p,span(width*1.28,.22),1,.16+.24*r,.04,.92*fade,6.06+.61*r,theta)
      art.light(p,span(width*.94,.21),1,.22,.012,.31*fade,8,0)
    }
  }
  if(!quiet&&on>0&&end<track.limit){
    src(p,end,.7)
    art.light(p,span((6.9+4*loss)*scale,.27),1,.18,.023,on*(.28+.19*flutter+.29*loss),8,0)
  }
  // Film the other half of an actual tear, not a detached fire floating
  // on an extension of the still-flying fuselage.
  if(end>open){
    const locate=wing?tornPosition:tailPosition
    const dt=.009,last=Math.floor((end-open)/dt)
    for(let i=42;i>=0;i--){
      const k=seed+97*(last-i),r=grain(k),b=open+(last-i)*dt,h=end-b
      if(b<open||b>=track.limit||b>open+.81)continue
      locate(p,q,track,b)
      axis.set(wing?-1.51*side:0,.26,wing?0:-1.21).multiplyScalar(scale).applyQuaternion(q)
      p.add(axis)
      p.y+=h*4
      const strength=(1-rise(.46,.81,b-open))*(1-rise(.08,.38,h))
      const theta=angle(axis)
      const d=(2.6+1.6*r+h*9)*scale
      pocket(d,.134,.61+.18*r-4.02*h-(quiet?.29:0),h*2,1.25,.93*strength,k,theta)
      if(!quiet&&h<.044)art.light(p,span(d*.81,.12),1,.29,.06,strength*(1-h/.044)*.72,8,0)
    }
  }
  if(quiet||hit.splash&&t<.17)return
  // Bright filings continue after the pressure front has dispersed.
  for(let i=0;i<66;i++){
    const k=seed+113*i,r=grain(k),born=(i<21&&Number.isFinite(open)?open+.11*r:1.78*r)
    const h=end-born,life=.18+.29*grain(k+1)
    if(h<=0||h>life||born>=track.limit)continue
    src(p,born,.52)
    axis.set(a.vx,a.vy,a.vz).addScaledVector(x,(grain(k+2)-.49)*44)
      .addScaledVector(y,(grain(k+3)-.42)*37).addScaledVector(wind,16)
    p.addScaledVector(axis,(1-Math.exp(-h*5.6))/5.6)
    p.y-=h*h*11
    const f=1-h/life
    art.light(p,span((1.7+3.4*r)*f,.096),1,.34+.31*f,.035,.96*f,7.32,angle(axis.negate()))
  }
}
