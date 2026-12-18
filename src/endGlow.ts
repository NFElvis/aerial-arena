import {Quaternion,Vector3 as V,type Camera} from 'three'
import {lastContact,pathPose,tornPosition,wingRelease,type FatePair,type FlightPath} from './aftermath.ts'
import {fleet,type Airframe} from './fleet.ts'
import {ends,fins,tails} from './planform.ts'
import {fragmentPosition,splitAt} from './wreckage.ts'
import type {Match} from './core.ts'
import {applyFragmentRotation} from './fragmentRotation.ts'
import {ashCentre,paintSeamSmoke,type SeamSource} from './lastLight.ts'

import {contactPoint} from './contactArt.ts'

export type EndExposure={paths:FatePair,age:number,quiet:boolean,stain?:number,seam?:{track:FlightPath,sources:readonly SeamSource[]}}
type Hit=Match['contacts'][number]
type Brush=(p:V,d:number,r:number,g:number,b:number,a:number,form:number,theta:number)=>void
type Art={smoke:Brush,light:Brush,camera:Camera,px:number,height:number}
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const ramp=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const rnd=(x:number)=>{const a=Math.sin(x*138.912+.974)*7714.781;return a-Math.floor(a)}
const rims:Record<Airframe,readonly [number,number,number]>={
  falcon:[1.35,7.27,.76],wisp:[0,6.38,.88],volt:[1.22,8.31,.81],orca:[1.21,7.38,.84],raven:[1.31,7.01,.78]
}
const hullEdges=Object.fromEntries(Object.entries(rims).map(([jet])=>{
  const id=jet as Airframe,strips=[tails[id].map(([x,z])=>[Math.abs(x),z]),fins[id].map(([x,,z])=>[Math.abs(x),z])]
  if(id==='orca')strips.push([[2.51,7.46],[3.3,7.46],[3.31,8.12],[2.52,8.12]])
  return [jet,strips.flatMap(poly=>poly.map(([x,z],i)=>[x,z,...poly[(i+1)%poly.length]]))]
})) as Record<Airframe,number[][]>
export function endRim(zero:Airframe,x:number,width:number){
  const [centre,z,r]=rims[zero]
  const lo=Math.max(0,Math.abs(x)-width*.5),hi=Math.abs(x)+width*.5
  let back=lo<centre+r&&hi>centre-r?z+.04:ends[zero]-.17
  for(const [a,z0,b,z1] of hullEdges[zero]){
    if(Math.min(a,b)>hi||Math.max(a,b)<lo)continue
    if(Math.abs(a-b)<.0001){back=Math.max(back,z0,z1);continue}
    back=Math.max(back,z0+(z1-z0)*clamp((lo-a)/(b-a)),z0+(z1-z0)*clamp((hi-a)/(b-a)))
  }
  return back
}
const UP=new V(0,1,0)

// The selected grade uses matte copper and charcoal, not white bloom.
export function endContact(s:Match,x:EndExposure|undefined){
  if(!x||!Number.isFinite(x.age)||x.age<0||s.winner===null)return []
  // A late exchange can have two contacts at the same tick. Only the
  // aircraft ruled out by the recorded result gets terminal artwork.
  return ([0,1] as const).flatMap(id=>{
    if(id===s.winner||s.winner===2)return []
    const p=x.paths[id]
    if(p.kind==='pass'||p.kind==='ground'||p.kind==='glide')return []
    const hit=lastContact(s,id)
    return hit&&!hit.splash?[{id,p,hit}]:[]
  })
}
// Roll direction is an animation choice. It does not indicate which tail
// surface was actually struck. Use the signed point in the original skin.
export function scarSide(path:FlightPath,hit?:Hit){
  if(hit?.surface==='tail'&&!hit.splash&&(path.kind==='spiral'||path.kind==='burn')){
    const {p,q}=path.samples[0]
    const x=contactPoint(hit,path.origin).sub(p).dot(new V(1,0,0).applyQuaternion(q))
    if(Math.abs(x)>.38)return Math.sign(x)
  }
  return path.side
}
export function damagedSpiral(path:FlightPath,hit:Hit){
  // Accumulated engine damage can feed a fire after a fatal tail strike,
  // even when the last hit was a single cannon round.
  return path.kind==='spiral'&&hit.surface==='tail'&&!hit.splash&&
    (path.origin.engine>=.50||hit.kind==='chaser'&&path.origin.tail>=.65)
}
export function heatEnvelope(age:number,quiet:boolean){
  if(!Number.isFinite(age)||age<0)return 0
  return (quiet?.32:1)*(.82+.18*ramp(0,.027,age))*(1-ramp(.034,.186,age))
}
const angle=(from:V,to:V,camera:Camera)=>{
  const p=from.clone().project(camera),q=to.clone().project(camera)
  const matrix=camera.projectionMatrix.elements
  return Math.atan2(p.y-q.y,(q.x-p.x)*matrix[5]/matrix[0])
}
// Point sprites carry centre depth, not per-pixel depth. The projected size
// cap protects the silhouette in tight lenses. On the moving tail a second
// cap keeps the entire sprite sphere aft of the visible model envelope.
function diameter(p:V,width:number,limit:number,a:Art){
  const m=a.camera.matrixWorldInverse.elements
  const depth=-(m[2]*p.x+m[6]*p.y+m[10]*p.z+m[14])
  return Math.min(width,limit*a.height*Math.max(1,depth)/a.px)
}
export function tailClearance(model:Airframe,z:number,width:number,x?:number){
  const aft=x===undefined?ends[model]:endRim(model,x,width)
  return Math.max(0,Math.min(width,(z-aft-.05)*1.81))
}
// The contact supplies the footprint, the renderer supplies the shape.
// A local pressure fold expands only on open side of the already-contacted
// shell, in recording space. Its motion is not the motion of a projectile.
function peak(path:FlightPath,hit:Hit,ex:EndExposure,a:Art,start:V,normal:V,up:V,aft:V,side:V,end:number){
  const t=ex.age, breakup=path.kind==='breakup',tail=damagedSpiral(path,hit)
  if(t<0||t>=(tail?.132:.34)||(!breakup&&!tail&&path.kind!=='burn'))return
  const grow=ramp(0,tail?.08:.13,t),leave=ramp(.071,.34,t)
  const open=((breakup?.56:.32)+(breakup?.44:.68)*ramp(.012,tail?.05:.069,t))*(1-ramp(tail?.073:.142,tail?.131:.26,t))
  const current=(ex.quiet?.35:1)*open
  const smoke=ramp(.009,tail?.057:.088,t)*(1-ramp(tail?.072:.18,tail?.135:.34,t))
  const [hot,scale]=tail?[ex.quiet?.69:.84,ex.quiet?.55:.69]:breakup?[ex.quiet?.73:.993,ex.quiet?.74:.88]:[1,1]
  const p=new V(),tip=new V(),mass=new V()
  const bow=breakup&&normal.dot(aft)<-.58
  const carry=path.kind==='burn'&&!ex.quiet
  const away=new V().copy(normal).multiplyScalar(breakup?.89:tail?.77:.66)
    .addScaledVector(aft,breakup?.29:.82).addScaledVector(side,breakup?.19:.30).normalize()
  if(bow)away.copy(aft).addScaledVector(up,.26).addScaledVector(side,.17).normalize()
  const roll=new V().crossVectors(away,up).normalize()
  if(roll.lengthSq()<.15)roll.copy(side)
  const scaleM=fleet[path.origin.jet].distance
  const push=(bow?.29+1.95*grow+.78*leave:tail&&!ex.quiet?.26+.55*grow:1.07+grow*(tail?1.04:2.51)+leave*(tail?.61:1.13))*scaleM
  mass.copy(start).addScaledVector(away,push).addScaledVector(up,(bow?.15+.52*grow:.27+.53*grow)*scaleM)
  if(tail&&!ex.quiet){
    // Keep the first fold on the visible side of the photographed notch.
    mass.addScaledVector(up,-(.26+.27*grow)*scaleM)
  }
  // On engine-loss shots the source of the rolling heat is the moving
  // damaged nacelle, not a second luminous ball stranded over the scenery.
  // Keep the initial flare fixed to the contact. Then feed the same fold
  // from the already-rendered wake. Nothing here changes the time of a pose.
  if(carry&&end>0){
    const nozzle=ex.stain??path.side,jet=path.origin.jet,x=nozzle*rims[jet][0]
    const release=Math.max(0,end-(.002+.012*ramp(.083,.259,t)))
    const q=new Quaternion()
    pathPose(path,release,p,q)
    p.add(tip.set(x+.16*nozzle,.34+grow*.71,endRim(jet,x,.91)+.59+grow*1.23).multiplyScalar(scaleM).applyQuaternion(q))
    mass.lerp(p,ramp(.047,.104,t)*ramp(0,.009,end))
    away.lerp(aft,ramp(.071,.15,t)*.53).normalize()
  }
  // Deep moving folds pass behind the light and leave the far side of the
  // silhouette intact. Asymmetry comes from offset and life, not random flashes.
  for(let i=0;i<8;i++){
    const key=hit.id*173+i*113,r=rnd(key+8),f=i/7
    const slide=(i<3?-.43:.76)*(i%3===0?-1:1)+(r-.5)*.36
    p.copy(mass).addScaledVector(away,(.37+1.85*f+grow*.79+leave*2.5)*scaleM)
      .addScaledVector(roll,slide*(.57+3.01*grow+.76*f)*scaleM)
      .addScaledVector(up,(-.48+f*1.56+(rnd(key+4)-.25)*1.6*grow+leave*1.97)*scaleM)
    tip.copy(p).addScaledVector(away,.82).addScaledVector(up,.36+grow*.91)
    const d=diameter(p,(2.75+f*2.95+grow*3.05)*(1+r*.36)*scale*scaleM,.163,a)
    const ink=(.065+r*.09+leave*.037)*(breakup?.73:1),weight=breakup?.74:(i<3?.80:.65)
    a.smoke(p,d,ink*(1.22+open*.36),ink*.89,ink*.81,smoke*weight,2,angle(p,tip,a.camera))
  }
  // One body hosts three connected folds in its texture. Secondary
  // shapes peel along the outer edge; they never start another white core.
  const mainWidth=diameter(mass,(5.46+grow*(tail||breakup?4.62:7.44))*scale*scaleM*(carry?1-.28*ramp(.098,.23,t):1),tail?(ex.quiet?.108:.146):breakup&&!ex.quiet?.265:breakup?.211:.298,a)
  tip.copy(mass).addScaledVector(away,.96).addScaledVector(up,.32+grow*.64)
  const turn=angle(mass,tip,a.camera)
  a.smoke(mass,mainWidth,1,tail?.24:breakup?.145:.245,tail?.23:.048,Math.min(1,current*hot*1.02),ex.quiet?1:3+.31*grow+.136*leave,turn)
  if(!ex.quiet&&!tail)a.light(mass,mainWidth*(breakup?.53:.39),1,.57,.15,(breakup?.45:.29)*current,1,turn)
  for(let i=0;i<4;i++){
    const key=hit.id*107+i*157,r=rnd(key+2)
    const along=(i===0?-.37:i===1?.23:i===2?.81:1.07)+leave*(i<2?.11:.75)
    p.copy(mass).addScaledVector(away,along*scaleM)
      .addScaledVector(roll,((i%2?1:-1)*(.49+.50*grow)+.53*(r-.5))*scaleM)
      .addScaledVector(up,(-.62+i*.35+.53*r+grow*(r-.53))*scaleM)
    tip.copy(p).addScaledVector(away,.96).addScaledVector(up,r*.67)
    const d=diameter(p,(2.95+.7*r+grow*(.52+1.19*r))*scale*scaleM,.106,a)
    a.smoke(p,d,1,(breakup?.08:.19)+.29*r,.24,current*hot*(i<2?.64:.38),ex.quiet?1:i===0?1:3,angle(p,tip,a.camera))
  }
  // Sheds a short, irregular tear fan, with fewer visible sparks by the time
  // smoke is the subject. No round highlights and nothing in reduced flash.
  const spark=1-ramp(.14,.30,t)
  if(ex.quiet||spark<.005)return
  for(let j=0;j<(tail?8:breakup?14:23);j++){
    const k=hit.id*631+j*67,grain=rnd(k+72)
    const birth=rnd(k+5)*.062,life=t-birth
    if(life<=0)continue
    const u=1-Math.exp(-life*3.3)
    const speed=(3.5+grain*10.0)*scaleM
    const dir=away.clone().addScaledVector(roll,(rnd(k+8)-.49)*1.42)
      .addScaledVector(up,(rnd(k+6)-.35)*1.07).normalize()
    p.copy(start).addScaledVector(dir,(1.1+u*speed)*(j%3?1:.70)).addScaledVector(up,-2.9*t*t)
    tip.copy(p).addScaledVector(dir,1.2).addScaledVector(up,-.31*t)
    a.light(p,diameter(p,(.29+.53*grain)*(1+.36*u),.026,a),1,.33+.29*grain,.085,
      spark*(.45+.75*grain)*(1-.37*u),4,angle(p,tip,a.camera))
  }
}

// A single one-sided fold carries the normal-flash nose shot. The thin
// crescent starts partly below the ridge, so it reads as attached even when
// its tip is the only part visible on the exact receipt frame.
function peakNose(path:FlightPath,hit:Hit,t:number,a:Art,start:V,up:V,aft:V,side:V,end:number){
  if(t>=.69)return
  const size=fleet[path.origin.jet].distance
  const build=ramp(0,.148,t),roll=ramp(.047,.428,t),peel=ramp(.245,.599,t)
  const heat=(.75+.24*build)*(1-.62*ramp(.187,.52,t))*(1-ramp(.484,.676,t))
  const char=ramp(.026,.141,t)*(1-ramp(.499,.69,t))
  const {p:origin,q}=path.samples[0]
  const point=new V(),tip=new V(),pivot=new V(),turn=new Quaternion()
  const move=ramp(splitAt,splitAt+.080,end)
  // Take the diminishing root with the existing forward piece, not with a
  // linger at the old world-space receipt. The overlap starts at zero.
  if(move>0){
    fragmentPosition(pivot,path.origin,q,0,end)
    pivot.sub(origin).addScaledVector(aft,.5*size)
    applyFragmentRotation(turn,q,0,end,true)
    turn.multiply(q.clone().invert())
  }
  const sample=(p:V,z:number,y:number,x:number,attach:number)=>{
    p.copy(start).addScaledVector(aft,z*size).addScaledVector(up,y*size).addScaledVector(side,x*size)
    if(move>0&&attach>0){
      const follow=p.clone().sub(origin).addScaledVector(aft,.5*size).applyQuaternion(turn)
        .add(origin).addScaledVector(aft,-.5*size).add(pivot)
      p.lerp(follow,move*attach)
    }
    return p
  }
  const rootZ=-.21+roll*7.36
  const rootY=.86+.63*build+.19*roll-.27*peel
  const rootX=.13+.28*build+.42*roll
  const lip=ramp(0,.094,t)*(1-ramp(.169,.322,t))
  // Light spills over one side in a single accelerating roll. At the
  // split the nearest fold travels with the torn body; the outer lobes
  // are already losing their heat and folding back into their own smoke.
  const advance=ramp(.008,.434,t),inflate=ramp(.004,.115,t)
  const charge=(.38+.62*inflate)*(1-.26*advance)*(1-ramp(.374,.638,t))
  const pull=ramp(.031,.35,t)*(1-ramp(.443,.643,t))
  const press=1-ramp(.037,.167,t)
  // Keep the exact-contact highlight on the shoulder, not ahead of the mark.
  // The copper crest remains above the silhouette; only the hot toe tucks in.
  const seat=1-ramp(.057,.148,t)
  if(press>.001){
    const z=-.23+2.67*roll+.52*seat
    sample(point,z,.39+.06*seat,.29-.31*seat,1)
    sample(tip,z+1.1,.72-.12*seat,.34-.23*seat,1)
    const d=diameter(point,(3.83+4.17*inflate)*size,.164,a)
    a.light(point,d,1,.69-.09*seat,.19-.043*seat,(.96-.17*seat)*press,1,angle(point,tip,a.camera))
    a.smoke(point,d*(.67-.043*seat),1,.48,.049,.91*press,3.41+.12*inflate,angle(point,tip,a.camera))
  }
  for(let i=4;i>=0&&charge>.005;i--){
    const k=hit.id*337+i*131,g=rnd(k+8)
    const left=i<3?1:-1
    const z=rootZ+(.08+i*.7)*inflate-.49*peel+(i===3?1.19:0)
    const y=rootY+.21+inflate*(i===1?1.23:.37+.32*g)+advance*(i===2?.79:.25)
    const x=left*(.22+inflate*(i===1?1.15:i===2?2.19:.50)+.53*roll)
    const attach=(1-.093*i)*(1-.38*peel)
    sample(point,z,y,x,attach)
    sample(tip,z+1.2,y+.66*g+.38*pull,x+.41*left,attach)
    const breadth=(3.69+inflate*5.54+advance*1.41)*(1-.082*i)
    const d=diameter(point,breadth*size,(i===0?.255:.206),a)
    const theta=angle(point,tip,a.camera)
    const form=i===2?6.18+.28*roll:3.04+.137*i+.27*roll
    const glow=charge*(i===0?1:.87-.052*i)
    a.smoke(point,d,1,.22+.132*g,.036,glow,form,theta)
    if(i<2){
      a.light(point,d*.63,1,.395+.23*inflate,.081,glow*.57,1,theta)
      a.smoke(point,d*.62,.99,.41,.071,glow*.67,6.23+.52*peel,theta)
    }
  }
  for(let i=3;i>=0;i--){
    // Earlier sections drift out of the crest and flatten into broken
    // charcoal tongues. Never fill the whole fuselage with one grey mass.
    const g=rnd(hit.id*17+i*97),trail=(i+1)/4
    const shed=ramp(.015+.025*i,.115+.041*i,t)
    if(char* shed<=.001)continue
    const z=rootZ+(1.24+trail*2.86)*roll+(g-.5)*.84
    const y=rootY+(.82+1.56*trail)*shed+(.49+1.87*trail)*peel
    const x=rootX+(.12+.65*trail)*shed
    sample(point,z,y,x,.31);sample(tip,z+1.17,y+.31+.4*trail,x+.21,.31)
    const d=diameter(point,(3.16+trail*2.82+1.78*roll)*size,.159,a)
    a.smoke(point,d,.092,.048,.032,char*shed*(.59-.24*trail),5.12+.74*g,angle(point,tip,a.camera))
  }
  if(heat>.001){
    // Shoulder and moving crest share one connected root. The lower
    // copper edge is broader, with only the narrow ridge at amber.
    for(let i=0;i<3;i++){
      const z=rootZ+[-.34,.07+1.06*build,-.46-1.15*build+.19*seat][i]
      const y=rootY+[-.23,.49+.30*build,.20+.34*build][i]
      const x=rootX+[0,.24,-.15][i]
      sample(point,z,y,x,1);sample(tip,z+(i===2?-.86:1.04),y+(i===2?.65:.29+.67*lip),x+.16,1)
      const width=[3.42+2.21*build,2.51+2.17*build,1.58+1.02*build][i]*(1-.26*peel)
      const d=diameter(point,width*size,[.132,.116,.078][i],a)
      const theta=angle(point,tip,a.camera)
      a.smoke(point,d,1,[.235,.32,.285][i],.031,heat*[.89,1,.76][i],i===0?3.08+.29*build+.07*peel:6.12+.35*roll+.08*i,theta)
      if(i===1)a.light(point,d*.46,1,.43,.046,.30*heat,1,theta)
    }
  }
  const sparks=1-ramp(.263,.528,t)
  for(let i=0;i<21;i++){
    const k=hit.id*37+i*103,g=rnd(k+2),u=(t-(.003+rnd(k)*.172))/(.182+.185*g)
    if(u<=0||u>=1)continue
    const reach=u*(2-u),z=rootZ+(rnd(k+3)*10-2.75)*reach
    const y=rootY+.27+(.71+g*5.43)*reach
    const x=rootX+(rnd(k+4)-.36)*reach*5.36
    sample(point,z,y,x,.48);sample(tip,z+(z>rootZ?.76:-.68),y+.47,x+.25,.48)
    const d=diameter(point,(.72+g*.93)*size,.048,a)
    a.light(point,d,1,.34+.22*g,.057,sparks*ramp(0,.16,u)*(1-ramp(.46,1,u))*(.84+.15*g),4,angle(point,tip,a.camera))
  }
}

export function paintEndContact(path:FlightPath,hit:Hit,ex:EndExposure,a:Art,end=0){
  const h=ex.age
  if(h<0||!Number.isFinite(h)||h>=.69)return
  const start=contactPoint(hit,path.origin),p=new V(),tip=new V()
  const startPose=path.samples[0]
  const normal=start.clone().sub(startPose.p)
  if(normal.lengthSq()<.1)normal.set(.31*path.side,.86,.3).applyQuaternion(startPose.q)
  normal.normalize()
  const up=new V(0,1,0).applyQuaternion(startPose.q),aft=new V(0,0,1).applyQuaternion(startPose.q)
  const side=new V(ex.stain??path.side,0,0).applyQuaternion(startPose.q)
  if(!ex.quiet&&path.kind==='breakup'&&!hit.splash&&hit.kind==='chaser'&&
     hit.surface==='body'&&normal.dot(aft)<-.58&&start.clone().sub(startPose.p).dot(aft)<-4&&h<.69){
    peakNose(path,hit,h,a,start,up,aft,side,end)
    return
  }
  if(h>.5)return
  peak(path,hit,ex,a,start,normal,up,aft,side,end)
  if(!ex.quiet&&damagedSpiral(path,hit)&&h<.48&&end<path.limit){
    // A small lick travels with the edge, not the old contact in the air.
    const edge=start.clone().sub(startPose.p).applyQuaternion(startPose.q.clone().invert())
    const size=fleet[path.origin.jet].distance,orientation=new Quaternion()
    const charge=(.45+.55*ramp(.01,.051,h))*(1-ramp(.165,.434,h))
    for(let j=0;j<6;j++){
      const age=j*.00187
      if(age>end)continue
      pathPose(path,end-age,p,orientation)
      const gain=charge*(1-.132*j)
      const arc=Math.sin(19.7*h+.83*j+.2*hit.id)
      p.add(tip.copy(edge).addScaledVector(new V(0,.07+.081*j*arc,.17+j*.27),size).applyQuaternion(orientation))
      tip.set(.31*arc,.29+.32*arc,1.12).applyQuaternion(orientation).add(p)
      const d=diameter(p,(2.86+.42*arc+.21*j)*size,.098,a)
      a.smoke(p,d,.98,.29,.044,gain*.94,6.14+.46*j/6,angle(p,tip,a.camera))
      if(j===0)a.light(p,.62*d,1,.375,.116,.49*gain,1,angle(p,tip,a.camera))
    }
  }
  // Only the photographed body mark starts this thin, rolling sleeve.
  // The exposure clock begins at contact while the first posed movement
  // may be held. Keep the canopy legible; the light follows the shoulder
  // and hands off to the torn skin before any of the four pieces move.
  const bow=path.kind==='breakup'&&hit.surface==='body'&&normal.dot(aft)<-.58
  if(bow&&!ex.quiet&&h>.021&&h<.40){
    const size=fleet[path.origin.jet].distance
    const edge=startPose.p.clone().addScaledVector(aft,4.09*size)
    for(let i=0;i<9;i++){
      const far=i>=6,j=far?i-6:i
      const r=rnd(hit.id*91+i*17),u=(h-.021-.018*j-(far?.026:0))/.276
      if(u<=0||u>=1.05)continue
      const t=Math.min(1,u),angleToWind=Math.sin(t*Math.PI)
      const peak=ramp(0,.16,t)*(1-ramp(.79,1.05,u))
      const f=far?-1:1,bend=.31+angleToWind*(1.58+.32*r)+t*.92
      p.copy(start).lerp(edge,t)
        .addScaledVector(side,f*bend*size)
        .addScaledVector(up,(.24+.93*angleToWind+.22*t+.35*r)*size)
      tip.copy(p).addScaledVector(aft,1.2).addScaledVector(up,.2-.39*t)
        .addScaledVector(side,f*.31*(1.12-2*t))
      const theta=angle(p,tip,a.camera)
      const d=diameter(p,(4.01+2.52*angleToWind+r*.51)*(far?.77:1)*size,far?.124:.18,a)
      if(j===0||j===2){
        a.smoke(p,d,1,.20+r*.14,.045,peak*(far?.72:.99),6.14+.28*u+.08*j,theta)
        if(!far)a.light(p,d*.73,1,.37,.046,.37*peak,1,theta)
      }else if(j===1||j===3){
        a.smoke(p,d*.95,.94,.13+.17*r,.013,peak*(far?.48:.89),1,theta)
      }else{
        a.smoke(p,d*1.24,.106,.084,.076,peak*(j===4?.55:.35),5+.47*r,theta)
      }
    }
    for(let j=0;j<16;j++){
      const seed=hit.id*43+j*173,u=(h-.031-rnd(seed)*.127)/(.204+.096*rnd(seed+3))
      if(u<=0||u>=1)continue
      const heat=ramp(0,.15,u)*(1-ramp(.72,1,u))
      const r=rnd(seed+35),face=j%3===2?-1:1,wave=Math.sin(u*Math.PI)
      p.copy(start).lerp(edge,u)
        .addScaledVector(side,face*(.62+wave*(2.24+r*1.21))*size)
        .addScaledVector(up,(.38+wave*(rnd(seed+1)-.26)*2.08)*size)
      tip.copy(p).addScaledVector(aft,1.17).addScaledVector(up,.18-r*.34)
      a.light(p,diameter(p,(.47+r*.7)*size,.042,a),1,.28+.24*r,.035,heat*(.61+r*.41),4,angle(p,tip,a.camera))
    }
  }
  // Keep the hot fold readable as it leaves the photographed nose and
  // reaches the upper shoulder. No second flash at the split: edge heat
  // takes over from the same decaying mark on the moving skin.
  if(bow&&!ex.quiet&&h>.172&&h<.499){
    const size=fleet[path.origin.jet].distance
    const heat=ramp(.172,.278,h)*(1-ramp(.385,.499,h))
    const curl=ramp(.17,.46,h)
    for(let j=0;j<4;j++){
      const k=rnd(hit.id+j*33)
      const s=clamp((h-.156-j*.016)/.241)
      const u=s*(2-s)
      p.copy(startPose.p).addScaledVector(aft,(-3.1+7.59*u+.35*k)*size)
        .addScaledVector(side,(1.14+.65*Math.sin(3.1*s)-.47*j)*size)
        .addScaledVector(up,(.82+.13*k+.35*curl+.19*j)*size)
      tip.copy(p).addScaledVector(aft,1.26).addScaledVector(up,.04+curl*.37).addScaledVector(side,.35*k)
      const d=diameter(p,(4.0+.79*k+1.61*curl)*size,.151,a),theta=angle(p,tip,a.camera)
      if(j===0||j===1){
        a.smoke(p,d,1,.24+.12*k,.033,heat*(1-.22*j),6.03+.54*curl+j*.26,theta)
        a.light(p,.71*d,1,.31,.042,heat*(.45-.11*j),1,theta)
      }else a.smoke(p,d*1.23,.136,.098,.083,heat*.49,5.33+j*.15,theta)
    }
  }
  const power=path.kind==='breakup'?1:path.kind==='burn'?.86:hit.kind==='chaser'?.69:.50
  const heat=heatEnvelope(h,ex.quiet)*power
  const shear=ramp(.018,.23,h)
  const soot=power*ramp(.017,.105,h)*(1-ramp(.16,.40,h))
  for(let i=0;i<6;i++){
    const k=hit.id*15+i*39,grain=rnd(k+3),reach=(i+.5)/6
    p.copy(start).addScaledVector(bow?aft:normal,.56+reach*(2.4+shear*4.9))
      .addScaledVector(up,.33+reach*(grain-.19+shear*2.1))
      .addScaledVector(aft,.19+shear*(.35+reach*4.2))
      .addScaledVector(side,(rnd(k+7)-.42)*(1+2.7*shear))
    tip.copy(p).addScaledVector(normal,.9).addScaledVector(up,.19+grain*.6).addScaledVector(aft,shear*.7)
    const theta=angle(p,tip,a.camera)
    const d=diameter(p,1.55+reach*1.68+2.4*shear,.095,a)
    // Matte red-orange outer fold and a much smaller amber ridge. They move
    // apart in a single outward fan, then dissolve to smoke.
    a.smoke(p,d,1,.15+.29*grain,.026,heat*(.92-.45*reach),1,theta)
    if(i<3&&!ex.quiet)a.light(p,d*.63,1,.50+.16*grain,.12,heat*.82,1,theta)
    if(i>=2)a.smoke(p,d*1.18,.25,.20,.17,soot*(.23+.19*grain),2,theta)
  }
}

export function paintEndWake(track:FlightPath,end:number,seed:number,quiet:boolean,a:Art,tailFire=false,filmAge=Infinity,stain?:number,seams?:readonly SeamSource[]){
  if(end<=0||!Number.isFinite(end)||end>5)return
  const {kind,origin}=track,side=stain??track.side
  const size=fleet[origin.jet].distance,burning=kind==='burn',broken=kind==='breakup',wing=kind==='wing'
  if(!burning&&!broken&&!wing&&kind!=='spiral')return
  const p=new V(),local=new V(),old=new V(),q=new Quaternion(),pivot=new V(),iq=new Quaternion()
  const {jet}=origin,[rimX]=rims[jet],back=ends[jet]*size
  if(!broken){
    pathPose(track,end,pivot,iq);iq.invert()
  }
  if(broken&&seams?.length&&!quiet){
    // Inspect the actual cut, never the screen-space midpoint of two
    // panels: that midpoint is quickly empty air.
    const centre=new V(),tip=new V(),turn=new Quaternion(),base=track.samples[0].q
    const sample=(src:SeamSource,born:number,out:V,axis:V)=>{
      fragmentPosition(centre,origin,base,src.part,born)
      applyFragmentRotation(turn,base,src.part,born,true)
      out.copy(src.local).applyQuaternion(turn).add(centre)
      axis.copy(src.tangent).applyQuaternion(turn)
    }
    paintSeamSmoke(seams,end,splitAt,size,quiet,sample,a.smoke,
      (p,d,max)=>diameter(p,d,max,a),(p,tip)=>angle(p,tip,a.camera))
    // The wake separates from the fragments: carry a soft, asymmetrical
    // tear in the sky across the existing cut. No bright halo on the winner.
    const plume=ramp(.18,.48,end)*(1-ramp(1.77,2.97,end))
    if(plume>0){
      const ash=ashCentre(origin,end),split=track.samples[0].q
      const wind=new V(0,.10,-1).applyQuaternion(split)
      wind.y=0
      if(wind.lengthSq()<.01)wind.set(1,0,0)
      wind.normalize()
      const across=wind.clone().cross(UP)
      const lean=2.69+2.98*end
      for(let i=0;i<13;i++){
        const k=seed*11+i*139,v=rnd(k),grain=rnd(k+5),curl=rnd(k+6)
        const t=i/12,bow=Math.sin(2.46*t)
        const left=(t<.49?-1:1)*(.4+.6*bow)
        p.copy(ash).addScaledVector(wind,lean*(v*.94+.88*t-.53))
          .addScaledVector(across,lean*(left*(.38+curl*.54)+.3*Math.sin(1.22*end+t*6)))
        p.y+=(-.92+1.55*grain+.63*bow)*lean
        p.addScaledVector(wind,(t-.6)*lean*.98)
        tip.copy(p).addScaledVector(wind,.5+grain).addScaledVector(across,left*(.25+curl*.21))
        tip.y+=.64+.48*bow
        const grey=.045+.06*grain+.058*t
        const d=diameter(p,(7.6+3.89*end)*(1.01+v*.68)*size,.187,a)
        const density=(.26+.23*grain)*plume*(.66+.34*bow)
        a.smoke(p,d,grey,grey*.85,grey*.76,density,5.12+.68*curl,angle(p,tip,a.camera))
      }
    }
    // Pin a sooty contrail to the *sampled broken edge* at every emission.
    // Its remaining height gives the eye a ruler for how far the iron fell.
    const changeDirection=new V()
    for(const src of seams){
      const main=src.part===0,delta=main?.026:.035,life=main?.79:.57
      const last=Math.floor(end/delta)
      for(let i=Math.ceil(life/delta);i>=0;i--){
        const key=seed+src.part*667+(last-i)*137,r=rnd(key)
        const born=(last-i-.24*r)*delta,t=end-born,u=t/life
        if(born<=splitAt+.044||born>=2.04||u<0||u>=1)continue
        const weight=ramp(.13,.32,born)*(1-ramp(main?1.46:1.04,2.04,born))*(1-ramp(.37,1,u))
        if(weight<.003)continue
        sample(src,born,p,old)
        sample(src,Math.max(splitAt,born-.035),tip,changeDirection)
        const curl=Math.sin(born*12+u*3+src.part)
        p.addScaledVector(old,.09+.24*u)
        p.y+=.24+t*(main?4.28:5.56)+.24*curl*u
        p.x+=t*(curl*.92+r-.42)
        p.z+=(r-.4)*t*1.02
        tip.sub(p).multiplyScalar(.23).add(p)
        tip.y+=.83+u+.34*curl
        const width=(main?2.65:2.33)+(main?5.6:4.9)*u
        const d=diameter(p,width*size*(.89+.25*r),main?.082:.069,a)
        const c=.039+.059*r+.085*u
        const theta=angle(p,tip,a.camera)
        a.smoke(p,d,c,c*.84,c*.74,weight*(main?.50:.39),5.047+.82*r,theta)
        if(u<.173&&t<.082){
          const energy=weight*(1-ramp(.68,1.83,born))*(1-u/.173)
          if(energy>.005){
            a.smoke(p,d*.88,.89,.16+.13*r,.022,.93*energy,6.18+.59*r,theta)
            if(main)a.light(p,d*.5,1,.246,.064,.43*energy,1,theta)
          }
        }
      }
    }
    const contact=new V(),face=new V(),oldFace=new V(),change=new V()
    for(const src of seams){
      const rear=src.part===3,h=end-splitAt
      const heat=ramp(.030,.079,h)*(1-ramp(rear?.26:.39,rear?.87:1.06,h))
      if(heat<.005)continue
      sample(src,end,contact,face)
      sample(src,Math.max(splitAt,end-.066),old,oldFace)
      change.subVectors(old,contact).addScaledVector(UP,.36)
      if(change.lengthSq()<.005)change.copy(face)
      change.normalize()
      const grain=rnd(seed+src.part*47)
      for(let i=0;i<(rear?4:3);i++){
        const lag=i*.026
        sample(src,Math.max(splitAt,end-lag),p,face)
        p.y+=.41+lag*4
        tip.copy(p).add(change).addScaledVector(face,.19)
        const theta=angle(p,tip,a.camera)
        const sway=Math.sin(11*h+1.52*i+5*grain)
        const w=(rear?5.94:3.94)*(1+.12*sway-.08*i)*size
        const d=diameter(p,w,rear?.126:.105,a)
        a.smoke(p,d,1,rear?.26:.195,.026,heat*(.97-.18*i),i===1?1:6.08+i*.14+.24*h,theta)
        if(!i)a.light(p,d*.65,1,.44,.061,heat*(rear?.72:.52),1,theta)
      }
      // Age-ordered wisps sampled from the same rotating torn edge.
      // Emission can never hop from one piece to another in a pull-back.
      const step=.041,last=Math.floor(h/step)
      for(let i=7;i>=0;i--){
        const k=seed+(last-i)*13+src.part*197,born=splitAt+(last-i+.25*rnd(k))*step
        const u=(end-born)/.312
        if(born<splitAt+.01||u<=0||u>=1)continue
        sample(src,born,p,face)
        p.addScaledVector(face,(rnd(k+2)-.46)*u*size)
        p.y+=(.53+2.71*u+.37*rnd(k+3))*size
        tip.copy(p).add(change);tip.y+=u*.65
        const d=diameter(p,(2.99+5.7*u)*(rear?1:.7)*size,rear?.135:.089,a)
        const c=.061+.044*rnd(k+8)+.11*u
        a.smoke(p,d,c,c*.87,c*.79,heat*ramp(.03,.19,u)*(1-ramp(.26,1,u))*(rear?.51:.38),
          5.06+.86*rnd(k+13),angle(p,tip,a.camera))
      }
    }
    return
  }
  // Age the presentation of a continuous damaged wake without changing
  // which poses feed its envelope or the clocks that govern it.
  const coal=burning&&!quiet&&Number.isFinite(filmAge)?ramp(.57,1.13,filmAge):0
  const falling=kind==='spiral'
  const sootLife=broken?1.15:tailFire?1.10:burning?.66:wing?.64:.78, step=broken?.031:tailFire?.008:burning?.0085:falling?.009:.016
  const cell=Math.floor(end/step)
  for(let i=Math.ceil(sootLife/step);i>=0;i--){
    const key=seed+(cell-i)*139
    const born=(cell-i-(tailFire?.49:.27)*rnd(key))*step,age=end-born,grain=rnd(key+2),u=age/sootLife
    const min=broken?splitAt:0
    if(born<min||born>track.limit||u<0||u>=1)continue
    const strength=ramp(0,tailFire?.013:.029,age)*(1-ramp(.26,1,u))*(.39+.61*grain)
    if(broken){
      // Only the two largest masses are allowed to trail residual smoke.
      // The detached wing panels retain their gap and readable profiles.
      const aft=i%5===1, part=aft?3:0
      const emit=1-ramp(.58,1.65,born)
      for(let b=0;b<(aft?1:2);b++){
        fragmentPosition(p,origin,track.samples[0].q,part,born)
        fragmentPosition(old,origin,track.samples[0].q,part,Math.max(splitAt,born-.031))
        p.add(local.set((1.10+b*.75)*side,1.5+(4.8+5.1*b)*u,2.4+u*7+b*1.2).applyQuaternion(track.samples[0].q))
        p.y+=(b?.96:.35)+age*(b?9:5)
        old.set(p.x+(old.x-p.x)*.2+side*.84,p.y+.95+u*1.2,p.z+(old.z-p.z)*.2+1.6)
        const d=diameter(p,(1.4+u*6.7)*(1+grain*.42),.122,a)
        const c=.125+u*.14+b*.083
        a.smoke(p,d,c,c*.91,c*.80,.43*strength*emit*(b?.49:1),2,angle(p,old,a.camera))
      }
      continue
    }
    const peel=wing&&born>wingRelease&&i%4===0
    if(peel){tornPosition(p,q,track,born);p.add(local.set(side*.55,.47,.79).applyQuaternion(q))}
    else{
      pathPose(track,born,p,q)
      local.set(side*(rimX*size+.13+u*(1.6+grain*1.9)),.35+u*(.62+grain*2.5),back+.69)
      p.add(local.applyQuaternion(q))
    }
    p.y+=age*(3+grain*8);p.x+=(grain-.41)*age*5.8
    const knot=coal?Math.sin(15.1*born+1.07*Math.sin(8.73*born+.11*seed)):0
    const curl=coal*ramp(.11,.55,u)*knot
    if(coal)p.add(local.set(side*curl*.92,Math.abs(curl)*.76,0).applyQuaternion(q))
    old.copy(p).add(local.set(side*(.27+grain*.41+.74*curl),.55+u*.6+.83*Math.abs(curl),1.66+u).applyQuaternion(q))
    const p0=p.clone()
    const colour=((tailFire?.016:burning?.037:wing?.30:.062)+grain*(tailFire?.059:.115)+u*(tailFire?.098:.13))*
      (1-coal*(.29+.17*Math.abs(knot)))
    const width=(tailFire?6.48:burning?5.33:falling?4.32:2.92)+u*(tailFire?22.1:burning?17.1:11.65)
    const d=diameter(p,width*(.72+grain*.5),.125,a)
    a.smoke(p,d,colour,colour*(tailFire?.92:burning?.88:.99),colour*(tailFire?.86:burning?.77:1.04),
      Math.min(.95,strength*(tailFire?1.28:burning?.92:wing?.52:.76)*(1+coal*(.05+.23*Math.abs(knot)))),
      tailFire||burning||falling?5+.92*grain:2,angle(p,old,a.camera))
    // A displaced, less dense lifted shoulder leaves open negative space,
    // rather than an evenly mirrored or continuous grey strip.
    if((tailFire?i%2===0:i%3===0)&&grain>.22){
      p.copy(p0)
      if(tailFire){
        // The thinner plume curls above the dark roll on one side only,
        // then sheds little wisps farther from the surviving outline.
        p.add(local.set(side*(.8+u*(2.9+grain*1.2)),.39+u*(2+grain*3.3),.77+u*2.85).applyQuaternion(q))
        p.y+=.55+u*(.66+grain*.86)
      }else {p.y+=.42+u*(2.7+grain*1.3);p.x+=side*u*2.8}
      if(coal)p.add(local.set(side*(.33+curl)*u,.81*Math.abs(curl),0).applyQuaternion(q))
      const m=tailFire?1.24:1.42-.48*coal
      a.smoke(p,d*(tailFire?.69:.77),colour*m,colour*(m-.08-.04*coal),colour*(m-.18-.06*coal),
        strength*(tailFire?.54:.29+.17*coal),coal?5.12+.72*grain:2,angle(p,old,a.camera))
    }
  }
  if(broken)return
  if(falling&&!quiet){
    const tip=new V()
    // Shed hot slivers along the rolling tail's recorded path. Each streak
    // loses speed as it leaves the aircraft and cools in the slipstream.
    for(let j=0;j<48;j++){
      const key=seed+211*j,born=.014+rnd(key+1)**1.7*1.57,age=end-born
      if(age<0||born>track.limit||age>.47)continue
      const fade=1-age/.47,drag=(1-Math.exp(-age*7))/7
      pathPose(track,born,p,q)
      p.add(local.set(side*(rimX+.3),.7,back-.28).applyQuaternion(q))
      const drift=old.set((rnd(key+2)-.5)*26,(rnd(key+3)-.36)*18,18+rnd(key+4)*24).applyQuaternion(q)
      p.addScaledVector(drift,drag)
      p.x+=origin.vx*drag;p.y+=origin.vy*drag-age*age*12;p.z+=origin.vz*drag
      const axis=local.set(-origin.vx,-origin.vy,-origin.vz).multiplyScalar(1-Math.exp(-age*7)).add(drift)
      tip.copy(p).add(axis)
      const d=diameter(p,(1.1+3.1*rnd(key+6))*fade,.066,a)
      a.light(p,d,1,.36+.34*rnd(key),.047,fade,7.25,angle(p,tip,a.camera))
    }
  }
  if((!burning&&!tailFire)||end>track.limit+.033)return
  const tailFuel=tailFire?ramp(.008,.057,end)*(1-ramp(1.78,2.62,end))*(quiet?.61:.72+.28*Math.sin(end*13.0+seed*.065)**2):1
  if(tailFuel<.008)return
  const carry=burning&&!quiet?ramp(.096,.165,filmAge)*(1-ramp(.262,.68,filmAge)):0
  const nozzle=side*rimX
  if(end<=track.limit){
    const rise=ramp(0,.022,end)
    pathPose(track,end,p,q)
    for(let i=0;i<4;i++){
      const g=rnd(seed+29*i),x=nozzle+side*(.07+g*.23)
      const z=endRim(jet,x,.63)+.21+i*.135
      const y=(-.22+i*.17+(g-.5)*.2)*size
      p.copy(pivot).add(local.set(x*size,y,z*size).applyQuaternion(q))
      old.copy(p).add(local.set(side*.16,.23,.97).applyQuaternion(q))
      const d=diameter(p,tailClearance(jet,z,1.0,x)*size,.05,a)
      if(d<.13)continue
      const ember=coal*(.22+.13*i+.11*g)
      a.smoke(p,d,tailFire?.92:1,(tailFire?.21:.38)+g*.17-.15*ember,.06,
        rise*(.90-i*.11)*(quiet?.77:1)*tailFuel*(1-ember),1,angle(p,old,a.camera))
    }
  }
  // Narrow, interrupted ribbons, fixed to the real accessory envelope,
  // not a high-alpha core made by repeatedly adding the same yellow spot.
  const burn=(burning||tailFire)&&!quiet
  const eddy=burn?.5+.5*Math.sin(24*end+.14*seed+1.79*Math.cos(12*end)):0
  const reach=(tailFire?.032:quiet?.024:.016+.011*eddy)+.007*carry,delta=.0036,last=Math.floor(end/delta)
  for(let branch=0;branch<(tailFire?2:3);branch++)for(let i=Math.ceil(reach/delta);i>=0;i--){
    const key=seed+branch*107+(last-i)*127
    const grain=rnd(key+11),born=(last-i-.25*grain)*delta,h=(end-born)/reach
    if(born<0||born>track.limit||h<0||h>=1)continue
    const pulse=quiet?.63:.64+.36*Math.sin(11*born+seed*.021+1.47*branch)**2
    const strength=ramp(0,.026,end)*(1-ramp(.29,1,h))*pulse*(branch===0?1:.69)*tailFuel
    const tumble=burn?Math.sin(36*born+branch*1.63+1.19*Math.sin(13*born))*h:0
    const folded=coal*Math.sin(21*born+2.2*Math.sin(7.9*born+branch)+1.7*branch+7.1*h)
    const fan=(branch===0?.06:branch===1?-.39:.44)+(burn?h*.6+tumble*.93+folded*h*.48:0)
    const x=nozzle+side*fan*(.47+.49*h),root=endRim(jet,x,.79)
    pathPose(track,born,p,q)
    p.add(local.set(x*size,
      (.10+(branch-1)*.29+.56*h+(grain-.5)*h+(burn?h*1.06-.84*tumble+folded*h*.64:0))*size,(root+.49+1.43*h)*size).applyQuaternion(q))
    old.copy(p).add(local.set(side*(fan*.54-.34*folded*h),.34+folded*h*.52,.95).applyQuaternion(q))
    const at=local.copy(p).sub(pivot).applyQuaternion(iq).divideScalar(size)
    const flare=burn?(2.48+h*(3.55+.61*eddy)+tumble*.38)*(1-coal*(.20+.16*h)):tailFire?2.46+h*3.25:1.68+h*2.92
    const d=diameter(p,tailClearance(jet,at.z,flare/size,at.x)*size,burn?.114:.073,a)
    if(d<.2)continue
    const theta=angle(p,old,a.camera), warmth=1-ramp(.07,.69,h)
    if(burn){
      const heat=.179+.14*eddy+.127*warmth-coal*(.038+.052*h)
      const veiled=1-coal*(.29+.26*h+.19*(1-folded)*.5)
      a.smoke(p,d,1,heat,.048,strength*.96*veiled,6.04+.29*branch+.22*h+.06*folded*h,theta)
      if(branch===1&&i%2===0)a.smoke(p,d*.81,1,heat,.068,strength*.86*(1-.86*coal),3.12+.21*h,theta)
    }else a.smoke(p,d,tailFire?.96:1,.12+(tailFire?.25:.45)*warmth,.028+.08*warmth,strength*.91,1,theta)
    if(!quiet&&branch===0&&i<3)a.light(p,d*.51,1,.55,.15,strength*.28*(1-.91*coal),1,theta)
  }
  if(carry<=.005)return
  // One wider, wind-swept fold runs into the established ribbons.
  // Both samples come from the wake, even when the camera is moving.
  const turn=Math.sin(22*end+seed*.13)
  const birth=end-(.009+.001*turn)*(.86+.14*carry)
  if(birth<0||birth>track.limit)return
  pathPose(track,birth,p,q)
  const x=nozzle+side*(.015+.16*turn)
  const y=(.18+.14*turn)*size,z=(endRim(jet,x,1.26)+.67)*size
  p.add(local.set(x*size,y,z).applyQuaternion(q))
  pathPose(track,Math.max(0,birth-.005),old,q)
  old.add(local.set(x*size,y+.07,z+.39).applyQuaternion(q))
  const at=local.copy(p).sub(pivot).applyQuaternion(iq).divideScalar(size)
  const d=diameter(p,tailClearance(jet,at.z,5.78+.47*turn,at.x)*size,.153,a)
  if(d>=.24)a.smoke(p,d,1,.35,.089,carry*.98,6.06+Math.min(.76,end*.98),angle(p,old,a.camera))
}
