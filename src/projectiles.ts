// Arcade pieces move in fixed game ticks. No camera, frame rate or display
// magnification participates in the world-space contact tests.
import {Euler,Quaternion,Vector3} from 'three'
import {HORIZON_FAR,HORIZON_FAR_DAMAGE,NOVA_SPLASH,TWIN_BONUS,guns,missiles,type Arena} from './catalog.ts'
import {ends,noses,sectionAt,tails,wings,fins,ravenForeplane} from './planform.ts'
import {jetIds,type Airframe} from './fleet.ts'
import {ground,obstacle} from './terrain.ts'
import {socket,podMount} from './stage.ts'
import type {Match,Plane,Slot} from './core.ts'

type Point={x:number,y:number,z:number}
type Part='body'|'wing'|'tail'
export type Piece=Point & {
  id:number,owner:Slot,kind:'bolt'|'chaser',lane:number,born:number,
  dx:number,dy:number,dz:number,remaining:number,pace:number,power:number,order?:number,pulse?:number,longShot?:boolean,lured:boolean,closest:number,steered:boolean
}
export type Contact=Point & {
  id:number,owner:Slot,kind:Piece['kind'],surface:Part|'ground'|'water'|'building',
  fromX:number,fromY:number,fromZ:number,side:number,splash?:boolean
}
export const frameOf=(a:Plane)=>new Quaternion().setFromEuler(new Euler(a.pitch,a.yaw,a.bank+a.spin,'YXZ'))
export const capturePose=(a:Plane)=>({x:a.x,y:a.y,z:a.z,inverse:frameOf(a).invert()})
type Pose=ReturnType<typeof capturePose>
type Box=[number,number,number,number,number,number,Part]
const V=Vector3
const point=(a:Point)=>new V(a.x,a.y,a.z)
const local=(v:Vector3,pose:Pose)=>v.set(v.x-pose.x,v.y-pose.y,v.z-pose.z).applyQuaternion(pose.inverse)

// Compact compound shapes share the aircraft artwork's wing sections. Their
// empty corners stay empty, even on the outer tips of the swept variants.
function hull(model:Airframe){
  const wide=model==='orca'?2.05:model==='wisp'?1.06:1.63
  const boxes:Box[]=[
    [-.68,.68,-.63,.83,noses[model]+.35,-3.6,'body'],
    [-1.02,1.02,-.76,1.46,-5.7,-1.2,'body'],
    [-wide,wide,-1.03,1.07,-2.9,ends[model]-.38,'body']
  ]
  const tip=wings[model].at(-1)![0],root=wings[model][0][0]
  for(const side of [-1,1]){
    for(let i=0;i<12;i++){
      const span=(tip-root)/12,x=root+(i+.5)*span
      const [,front,rear,y]=sectionAt(model,x)
      boxes.push([side*x-span*.5,side*x+span*.5,y-.22,y+.2,front,rear,'wing'])
    }
    // Slice tapered surfaces into bands so an empty gap between a wing
    // and a swept tail does not behave like one rectangular plate.
    function plate(corners:number[][],vertical:boolean){
      const [a,b,c,d]=corners
      const lerp=(p:number[],q:number[],t:number)=>p.map((v,j)=>v+(q[j]-v)*t)
      for(let n=0;n<8;n++){
        const slice=[n/8,(n+1)/8].flatMap(t=>[lerp(a,b,t),lerp(d,c,t)])
        const x=slice.map(p=>side*(p[0]-(vertical?.05:0)))
        const y=slice.map(p=>vertical?p[1]:p[1]<0?.3:model==='falcon'?-.1:.14)
        const z=slice.map(p=>p[vertical?2:1])
        boxes.push([Math.min(...x)-.05,Math.max(...x)+.05,Math.min(...y)-.12,Math.max(...y)+.12,
          Math.min(...z),Math.max(...z),'tail'])
      }
    }
    if(model!=='wisp'||side>0)plate(fins[model],true)
    if(model!=='volt')plate(tails[model],false)
    if(model==='raven')plate(ravenForeplane,false)
  }
  return boxes
}
const shapes=new Map(jetIds.map(id=>[id,hull(id)]))
function enter(p:Vector3,d:Vector3,b:Box,r:number){
  let start=0,end=1
  for(let i=0;i<3;i++){
    const x=p.getComponent(i),v=d.getComponent(i)
    const lo=(b[i*2] as number)-r-x,hi=(b[i*2+1] as number)+r-x
    if(Math.abs(v)<1e-9){if(lo>0||hi<0)return Infinity;continue}
    start=Math.max(start,(v>0?lo:hi)/v)
    end=Math.min(end,(v>0?hi:lo)/v)
    if(start>end)return Infinity
  }
  return start
}
export function sweepHull(from:Vector3,to:Vector3,before:Pose,after:Pose,model:Airframe,r:number){
  const p=local(from.clone(),before),d=local(to.clone(),after).sub(p)
  let hit:Part|undefined,time=Infinity
  for(const box of shapes.get(model)!){
    const t=enter(p,d,box,r)
    if(t<time){time=t;hit=box[6]}
  }
  // Subdivide the existing body at the local point of contact. This does
  // not change the outer shape, time of contact or points awarded.
  const powerBay=hit==='body'&&p.z+d.z*time>ends[model]*.35
  return {hit,time,side:hit&&p.x+d.x*time<0?-1:1,powerBay}
}
function surfaceAt(p:Vector3,map:Arena):Contact['surface']|undefined{
  const h=ground(p.x,p.z,map)
  if(p.y<=h)return h>0?'ground':'water'
  if(obstacle(p.x,p.y,p.z,map))return 'building'
}
function sweepScene(from:Vector3,to:Vector3,map:Arena,stop:number){
  const p=from.clone()
  const count=Math.max(1,Math.ceil(from.distanceTo(to)*stop/3))
  for(let i=0;i<=count;i++){
    let hi=stop*i/count
    const surface=surfaceAt(p.lerpVectors(from,to,hi),map)
    if(!surface)continue
    let lo=Math.max(0,stop*(i-1)/count)
    for(let n=0;n<6;n++){
      const t=(lo+hi)*.5
      if(surfaceAt(p.lerpVectors(from,to,t),map))hi=t
      else lo=t
    }
    return {surface,time:hi}
  }
}

// Relative game pacing per tick. A bolt never changes heading after creation.
// For missiles, the first value is the rocket motor's own speed gain (m/tick)
// added on top of the inherited carrier launch velocity along the rail.
export const travel={classic:44,stream:50,burst:28,heavy:22,laser:180,pod:26}
export const STREAM_SPREAD=.0062
export const decoySpan=.25
const chaseStyle={
  standard:[22.12,.0117],swift:[20.5,.0142],twin:[20.62,.0113],
  comet:[19.72,.0102],pulse:[21.42,.013],
  horizon:[23.5,.0100],nova:[20.42,.009]
}
// A one-use arcade dash. During the wind-up the piece drifts out beside
// the avatar. It can spend one curved dash, then coasts on the base move.
// The entire animation is a function of the replay tick and a spent flag.
// No player input, screen information, hit lottery or enlarged colliders.
const dash={
  standard:1,swift:1.24,twin:.89,comet:.64,pulse:1.04,
  horizon:.66,nova:.75
}
function ramp(t:number){
  const x=Math.min(1,Math.max(0,t))
  return x*x*(3-2*x)
}
export function outlet(a:Plane,lane=-1){
  if(a.gun==='pod')return podMount(a.jet,lane).add(new V(0,0,-1.7)).applyQuaternion(frameOf(a)).add(point(a))
  return new V(-1.13,.02,-3.1).applyQuaternion(frameOf(a)).add(point(a))
}
export function spawnPiece(s:Match,owner:Slot,lane:number){
  const a=s.p[owner],b=s.p[1-owner],bolt=lane<0
  const p=bolt?outlet(a,lane):socket(a,lane)
  const dir=new V(0,0,-1).applyQuaternion(frameOf(a))
  // Deterministic rosette dispersion for rotary minigun (pure function of shot counter, no RNG).
  if(bolt&&a.gun==='stream'){
    const idx=a.shots
    const phi=idx*2.399963229728653
    const cone=STREAM_SPREAD*((idx%5)/4)
    dir.set(Math.cos(phi)*Math.sin(cone),Math.sin(phi)*Math.sin(cone),-Math.cos(cone)).applyQuaternion(frameOf(a)).normalize()
  }
  const carrierPace=(a.vx||a.vy||a.vz)?Math.max(0,a.vx*dir.x+a.vy*dir.y+a.vz*dir.z)/60:a.speed/60
  const piece:Piece={
    id:s.tick*32+owner*16+lane+1,owner,kind:bolt?'bolt':'chaser',lane,born:s.tick,
    x:p.x,y:p.y,z:p.z,dx:dir.x,dy:dir.y,dz:dir.z,
    power:bolt?guns[a.gun].damage:0,
    remaining:bolt?guns[a.gun].range:missiles[a.missile].flight,
    pace:bolt?travel[a.gun]:carrierPace,lured:false,closest:50000,steered:false
  }
  if(bolt&&a.gun==='laser')piece.pulse=a.shots
  if(bolt&&a.gun==='burst'){
    piece.order=a.shots
    a.chainPending+='?'
  }
  if(!bolt){
    const d=p.distanceTo(point(b))
    // Lock in the game tier at launch, independent of who controls either seat.
    if(a.realistic&&a.missile==='horizon'&&point(a).distanceTo(point(b))>HORIZON_FAR)piece.longShot=true
    piece.closest=d
    a.nearest=a.nearest<0?d:Math.min(a.nearest,d)
  }
  s.projectiles.push(piece)
}

function nextPoint(s:Match,item:Piece,from:Vector3){
  const dir=new V(item.dx,item.dy,item.dz)
  if(item.kind==='bolt'){
    const d=Math.min(item.remaining,item.pace)
    item.remaining-=d
    return from.clone().addScaledVector(dir,d)
  }
  const age=s.tick-item.born
  const a=s.p[item.owner],b=s.p[1-item.owner]
  const [deltaPace,swing]=chaseStyle[a.missile]
  const arcade=a.realistic
  item.remaining--
  // Used for the end-of-round description only. Steering and changing
  // direction do not cancel or skip a collision.
  if(Math.abs(b.lift)+Math.abs(b.rudder)+(b.manual?0:Math.abs(b.turn))>.001)item.steered=true
  const ease=arcade?ramp((age-16)/10):Math.min(1,Math.max(0,(age-16)/20))
  // A fresh decoy breaks a distant Horizon's tracking even in level flight.
  // After the pulse it coasts. Actual contacts still count, including late taps.
  if(item.longShot&&b.flareAge===0)item.lured=true
  const broken=item.longShot&&item.lured
  if(ease>0&&!(broken&&b.flareAge>=decoySpan)){
    const next=point(b).sub(from).normalize()
    // Ordinary shots still require a maneuver for a strong response.
    const pulse=b.flareAge<decoySpan
    let decoyPull=false
    if(pulse){
      const evade=arcade
        ?Math.min(1,Math.max(b.load,Math.abs(b.normalG-1)/2.8))
        :Math.min(1,Math.max(b.load,Math.hypot(b.turn,b.lift)))
      if(broken||evade>=.45){
        item.lured=true
        decoyPull=true
        const side=new V(item.lane%2?1:-1,.74,0).applyQuaternion(frameOf(b)).normalize()
        const weight=Math.min(1,(evade-.3)/.55)
        next.lerp(side,.35+.65*weight).normalize()
      }else{
        const waver=new V(item.lane%2?.025:-.025,-.012,0).applyQuaternion(frameOf(b))
        next.add(waver).normalize()
      }
    }
    const bonus=arcade&&!item.lured?dash[a.missile]*(1-ramp((age-34)/25)):0
    const turn=new V().crossVectors(dir,next)
    if(turn.lengthSq()>1e-12){
      const arc=ease*swing*(a.missile==='swift'&&age<68?1.3:1)*(decoyPull?1.15:1)
      const recovery=arcade?1-(a.missile==='horizon'?.34:.52)*ramp((age-54)/30):1
      dir.applyAxisAngle(turn.normalize(),Math.min(dir.angleTo(next),arc*(recovery+.72*bonus)))
      item.dx=dir.x;item.dy=dir.y;item.dz=dir.z
    }
  }
  const motion=arcade?.23*ramp(age/16)+.77*ramp((age-16)/16)+.17*ramp((age-24)/10)*(1-ramp((age-64)/16))
    :Math.min(1,age/22)
  const coast=arcade&&a.missile==='horizon'?1-.27*ramp((age-96)/68):1
  const speed=(item.pace+deltaPace*motion)*coast
  return from.clone().addScaledVector(dir,speed)
}

// Misses can expire later than a subsequent hit. Keep a tiny ordered
// result buffer as a value type so cloned replay frames never share it.
function finishChain(a:Plane,order:number,hit:boolean){
  const q=a.chainPending,i=q.length-1-(a.shots-order)
  if(i<0||i>=q.length)return
  a.chainPending=q.slice(0,i)+(hit?'+':'-')+q.slice(i+1)
  while(a.chainPending.length&&a.chainPending[0]!=='?'){
    a.chain=a.chainPending[0]==='+'?a.chain+1:0
    if(a.chain===3){a.chain=0;a.boost=Math.min(100,a.boost+12)}
    a.chainPending=a.chainPending.slice(1)
  }
}
const emptyLoss=()=>({gun:0,heavy:0,port:0,starboard:0,body:0,tail:0,engine:0})
export type Loss=ReturnType<typeof emptyLoss>
export function advancePieces(s:Match,before:Pose[]){
  const losses:[Loss,Loss]=[emptyLoss(),emptyLoss()]
  const previous=s.p.map(a=>a.flight)
  const current=s.projectiles.length?s.p.map(capturePose):[]
  s.contacts=[]
  for(const a of s.p){a.flight=0;a.tagged=false;a.nearest=-1}
  let kept=0
  for(const item of s.projectiles){
    const i=item.owner,j=1-i,a=s.p[i],b=s.p[j]
    // Samples share one hit budget, even with several pulses in flight.
    if(item.pulse!==undefined&&item.pulse<=a.laserHit)continue
    const bolt=item.kind==='bolt'
    const from=point(item),to=nextPoint(s,item,from)
    const distance=to.distanceTo(point(b))
    item.closest=Math.min(item.closest,distance)
    const hull=!s.free&&distance<32+from.distanceTo(to)?
      sweepHull(from,to,before[j],current[j],b.jet,bolt?.1:.33):undefined
    // Nova has one small arcade trigger zone. A direct touch wins, then
    // check the closest point of this frame, including between-frame passes.
    let splash=false
    if(!bolt&&!s.free&&a.missile==='nova'&&hull&&!hull.hit){
      const start=from.clone().sub(point(before[j]))
      const delta=to.clone().sub(point(b)).sub(start)
      const t=Math.max(0,-start.dot(delta)/Math.max(1e-9,delta.lengthSq()))
      if(t<=1&&start.addScaledVector(delta,t).lengthSq()<=16**2){
        const center=point(before[j]).lerp(point(b),t)
        if(!sweepScene(from.clone().lerp(to,t),center,a.map,1)){
          splash=true;hull.time=t;hull.hit='body'
        }
      }
    }
    const scene=sweepScene(from,to,a.map,Math.min(1,hull?.time??1))
    const surface=scene?.surface??hull?.hit
    const touched=!!hull?.hit&&!scene
    if(surface){
      const pos=from.clone().lerp(to,scene?.time??hull!.time)
      s.contacts.push({id:item.id,owner:item.owner,kind:item.kind,surface,splash:splash&&touched,side:touched?hull!.side:0,
        x:pos.x,y:pos.y,z:pos.z,fromX:from.x,fromY:from.y,fromZ:from.z})
    }
    if(!surface&&item.remaining>0){
      item.x=to.x;item.y=to.y;item.z=to.z
      s.projectiles[kept++]=item
      if(!bolt){
        a.flight=Math.max(a.flight,item.remaining)
        a.nearest=a.nearest<0?distance:Math.min(distance,a.nearest)
      }
      continue
    }
    if(item.order!==undefined)finishChain(a,item.order,touched)
    if(touched){
      const m=missiles[a.missile]
      const points=bolt?item.power:splash?NOVA_SPLASH:item.longShot?HORIZON_FAR_DAMAGE:m.damage/m.cost
      const part=hull!.hit!
      const group=part==='wing'?(hull!.side<0?'port':'starboard'):
        part==='body'&&b.realistic&&!splash&&hull!.powerBay?'engine':part
      losses[j][group]+=points
      if(bolt){
        if(item.pulse!==undefined)a.laserHit=item.pulse
        a.tagged=true;a.hits++;losses[j].gun+=points
        continue
      }
      if(splash)a.splashAge=0
      a.rocketHits++;a.waveHits++
      if(a.missile==='twin'&&a.waveHits===2)a.recycle=Math.max(0,a.recycle-TWIN_BONUS)
      losses[j].heavy+=points
      if(a.missile==='pulse'){b.boost=Math.max(0,b.boost-40);b.drain=72}
    }else if(!bolt){
      const pass=item.steered&&distance>item.closest
      a.missedBy=Math.max(a.missedBy,scene?3:item.lured?2:pass?1:0)
    }
  }
  s.projectiles.length=kept
  for(const i of [0,1] as const){
    const a=s.p[i],b=s.p[1-i]
    if(!previous[i]||a.flight||a.waveHits)continue
    a.diverted=true;a.exitFrame=s.tick
    b.evadeAge=0;b.evadeKind=a.missedBy
    if(b.evadeKind===1)b.dodges++
  }
  return losses
}
