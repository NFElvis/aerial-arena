// Arcade pieces move in fixed game ticks. No camera, frame rate or display
// magnification participates in the world-space contact tests.
import {Euler,Quaternion,Vector3} from 'three'
import {CHARGE_TICKS,NOVA_SPLASH,TWIN_BONUS,guns,missiles,type Arena,type Gun,type Missile} from './catalog.ts'
import {ends,noses,sectionAt,tails,wings,fins,ravenForeplane} from './planform.ts'
import {jetIds,type Airframe} from './fleet.ts'
import {focusLevel} from './stores.ts'
import type {Component} from './damage.ts'
import {isSpecial,pointsByCard,grazePoints,activeCount} from './payload.ts'
import {ground,obstacle} from './terrain.ts'
import {socket,podMount} from './stage.ts'
import {blend,runPace,runs} from './inbound.ts'
import type {Match,Plane,Slot} from './core.ts'

type Point={x:number,y:number,z:number}
type Part='body'|'wing'|'tail'
export type Piece=Point & {
  id:number,owner:Slot,gun?:Gun,card?:Missile,beat?:number,kind:'bolt'|'chaser',lane:number,born:number,
  dx:number,dy:number,dz:number,remaining:number,pace:number,power:number,order?:number,lured:boolean,closest:number,steered:boolean
  modern?:boolean,passed?:boolean
  echo?:Readonly<Point & {tick:number,vx:number,vy:number,vz:number}>
}
export type Contact=Point & {
  id:number,owner:Slot,gun?:Gun,card?:Missile,beat?:number,kind:Piece['kind'],surface:Part|'ground'|'water'|'building',
  fromX:number,fromY:number,fromZ:number,side:number,splash?:boolean
  part?:Component,power?:number,lx?:number,ly?:number,lz?:number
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
  // Only a physical touch gets a local scar. Interpolate in the moving
  // body's frame so a fast crossing never leaves a decal floating behind it.
  if(hit)p.addScaledVector(d,time)
  return {hit,time,side:hit&&p.x<0?-1:1,powerBay,lx:p.x,ly:p.y,lz:p.z}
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
export const travel={classic:26,stream:26,burst:28,heavy:19,pod:26,laser:180}
export const decoySpan=.25
const chaseStyle={
  standard:[25.2,.0117],swift:[24,.014],twin:[23.7,.0113],
  comet:[22.8,.0108],pulse:[24.5,.013],
  relay:[25.4,.013],horizon:[27,.0098],nova:[23.5,.009]
}
// A one-use arcade dash. During the wind-up the piece drifts out beside
// the avatar. It can spend one curved dash, then coasts on the base move.
// The entire animation is a function of the replay tick and a spent flag.
// No player input, screen information, hit lottery or enlarged colliders.
const dash={
  standard:1,swift:1.24,twin:.89,comet:.69,pulse:1.04,
  relay:1.13,horizon:.65,nova:.75
}
function ramp(t:number){
  const x=Math.min(1,Math.max(0,t))
  return x*x*(3-2*x)
}
const wingMuzzle=(a:Plane,lane:number)=>podMount(a.jet,lane).add(new V(0,0,-1.7))
export function outlet(a:Plane,lane=-1,gun=a.gun){
  if(gun==='pod')return wingMuzzle(a,lane).applyQuaternion(frameOf(a)).add(point(a))
  return new V(-1.13,.02,-3.1).applyQuaternion(frameOf(a)).add(point(a))
}
export const podZero=430
export function podDirection(a:Plane,lane:number){
  const d=new V(0,0,-1)
  if(a.pack)d.multiplyScalar(podZero).sub(wingMuzzle(a,lane)).normalize()
  return d.applyQuaternion(frameOf(a))
}
// A fixed pattern in aircraft axes. Auxiliary rounds, frame rate, the
// choice of seat and replay seeks must never change the next primary shot.
function muzzleDirection(a:Plane,gun:Gun|undefined){
  const d=new V(0,0,-1)
  if(gun==='stream'&&a.pack){
    const n=a.shots-(a.podShots??0)-1
    const phi=n*2.3999632297
    const radius=(.0021+.000022*a.heat)*Math.sqrt((n*7%17)/16)
    d.set(radius*Math.cos(phi),radius*Math.sin(phi),-1).normalize()
  }
  return d.applyQuaternion(frameOf(a))
}
export function spawnPiece(s:Match,owner:Slot,lane:number,beat=1,gun=s.p[owner].gun){
  const a=s.p[owner],b=s.p[1-owner],bolt=lane<0
  const p=bolt?outlet(a,lane,gun):socket(a,lane)
  const dir=bolt&&gun==='pod'?podDirection(a,lane):muzzleDirection(a,bolt?gun:undefined)
  // 0 primary, 1..8 stores, 9..10 independent wing guns.
  const event=bolt&&gun==='pod'?8-lane:lane+1
  const piece:Piece={
    id:s.tick*32+owner*16+event,owner,kind:bolt?'bolt':'chaser',lane,born:s.tick,
    x:p.x,y:p.y,z:p.z,dx:dir.x,dy:dir.y,dz:dir.z,
    power:bolt?(gun==='heavy'&&a.charge<CHARGE_TICKS?guns.heavy.base:guns[gun].damage):0,
    remaining:bolt?guns[gun].range:missiles[a.missile].flight,
    pace:bolt?travel[gun]:a.speed/60+.69,lured:false,closest:50000,steered:false
  }
  if(bolt&&a.pack){
    piece.gun=gun
    if(gun==='laser')piece.power=focusLevel(a)
  }
  if(!bolt){
    piece.card=a.missile
    if(a.pack&&a.realistic&&isSpecial(a.missile)){
      piece.modern=true
      piece.remaining=runs[a.missile].ticks
    }
    piece.beat=beat
    const card=missiles[a.missile]
    piece.power=a.pack&&isSpecial(a.missile)?pointsByCard[a.missile]:card.damage/card.cost
  }
  if(bolt&&gun==='burst'){
    piece.order=a.shots
    a.chainPending+='?'
  }
  if(!bolt){
    const d=p.distanceTo(point(b))
    piece.closest=d
    a.nearest=a.nearest<0?d:Math.min(a.nearest,d)
  }
  s.projectiles.push(piece)
}

// The flare stays on the old flight path. It cannot follow later turns.
// Its anchor is immutable, including in a replay fork.
function pursuit(s:Match,p:Piece,from:Vector3,dir:Vector3){
  if(!p.card||!isSpecial(p.card))throw Error('无效的追踪弹种')
  const b=s.p[1-p.owner],spec=runs[p.card],age=s.tick-p.born
  if(!p.passed){
    if(!p.lured&&b.flareAge<decoySpan){
      p.echo=Object.freeze({tick:s.tick,x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz})
      p.lured=true
    }
    const goal=point(b)
    let grip=1
    const f=p.echo
    if(f){
      const k=s.tick-f.tick
      const fade=blend((k-spec.hold+7)/15)
      const drift=k/60*(.76-.49*blend(k/36))
      const ghost=new V(f.x+f.vx*drift,f.y+f.vy*drift-.4*blend(k/24),f.z+f.vz*drift)
      if(ghost.sub(from).dot(dir)>0)goal.lerp(ghost.add(from),1-fade)
      grip=.05+.95*fade
      if(fade>=1)delete p.echo
    }
    const next=goal.sub(from).normalize()
    const ease=blend((age-8)/12)
    const bonus=!p.lured?dash[p.card]*(1-blend((age-29)/31)):0
    const arc=spec.turn*ease*grip*(1+.6*bonus-(p.card==='horizon'?.26:.43)*blend((age-55)/40))
    const turn=new V().crossVectors(dir,next)
    if(turn.lengthSq()>1e-12)dir.applyAxisAngle(turn.normalize(),Math.min(dir.angleTo(next),arc))
    p.dx=dir.x;p.dy=dir.y;p.dz=dir.z
  }
  return from.clone().addScaledVector(dir,runPace(p,age))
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
  const id=item.card??a.missile
  const [pace,swing]=chaseStyle[id]
  const arcade=a.realistic
  item.remaining--
  // Used for the end-of-round description only. Steering and changing
  // direction do not cancel or skip a collision.
  if(Math.abs(b.lift)+Math.abs(b.rudder)+(b.manual?0:Math.abs(b.turn))>.001)item.steered=true
  if(item.modern)return pursuit(s,item,from,dir)
  const ease=arcade?ramp((age-16)/10):Math.min(1,Math.max(0,(age-16)/20))
  if(ease>0&&(id!=='relay'||a.channel>0)){
    const next=point(b).sub(from).normalize()
    // A short-lived game effect. Only the event log remembers an old
    // pulse. Steering always resumes when the visible pulse fades.
    const pulse=id!=='relay'&&b.flareAge<decoySpan
    if(pulse){
      item.lured=true
      next.set(item.lane%2?1:-1,.74,0).applyQuaternion(frameOf(b))
    }
    const bonus=arcade&&!item.lured?dash[id]*(1-ramp((age-34)/25)):0
    const turn=new V().crossVectors(dir,next)
    if(turn.lengthSq()>1e-12){
      const arc=ease*swing*(id==='swift'&&age<73?1.28:1)*(pulse?1.25:1)
      const recovery=arcade?1-(id==='horizon'?.26:id==='relay'?.38:.52)*ramp((age-54)/30):1
      dir.applyAxisAngle(turn.normalize(),Math.min(dir.angleTo(next),arc*(recovery+.72*bonus)))
      item.dx=dir.x;item.dy=dir.y;item.dz=dir.z
    }
  }
  const motion=arcade?.23*ramp(age/16)+.77*ramp((age-16)/16)+.17*ramp((age-24)/10)*(1-ramp((age-64)/16))
    :Math.min(1,age/22)
  const speed=item.pace+(pace-item.pace)*motion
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
    const bolt=item.kind==='bolt',id=item.card??a.missile
    const from=point(item),to=nextPoint(s,item,from)
    const distance=to.distanceTo(point(b))
    if(item.modern&&!item.passed&&distance>item.closest+2&&
       (item.closest<90||s.tick-item.born>8&&to.clone().sub(from).dot(point(b).sub(to))<0)){
      item.passed=true
      item.remaining=Math.min(item.remaining,12)
    }
    item.closest=Math.min(item.closest,distance)
    const hull=!s.free&&distance<32+from.distanceTo(to)?
      sweepHull(from,to,before[j],current[j],b.jet,bolt?.1:.33):undefined
    // Nova has one small arcade trigger zone. A direct touch wins, then
    // check the closest point of this frame, including between-frame passes.
    let splash=false
    if(!bolt&&!s.free&&id==='nova'&&hull&&!hull.hit){
      const start=from.clone().sub(point(before[j]))
      const delta=to.clone().sub(point(b)).sub(start)
      const t=Math.max(0,-start.dot(delta)/Math.max(1e-9,delta.lengthSq()))
      if(t<=1&&start.addScaledVector(delta,t).lengthSq()<=(a.pack?22:16)**2){
        const center=point(before[j]).lerp(point(b),t)
        if(!sweepScene(from.clone().lerp(to,t),center,a.map,1)){
          splash=true;hull.time=t;hull.hit='body'
        }
      }
    }
    const scene=sweepScene(from,to,a.map,Math.min(1,hull?.time??1))
    const surface=scene?.surface??hull?.hit
    const touched=!!hull?.hit&&!scene
    // The travelled length ends at the actual touch, not the end of the
    // current tick. A laser cannot charge focus on distant targets.
    const far=item.gun==='laser'&&touched&&guns.laser.range-item.remaining-
      from.distanceTo(to)*(1-hull!.time)>guns.laser.focusRange
    const points=splash?(a.pack?grazePoints:NOVA_SPLASH):far?guns.laser.damage:item.power
    const part:Component|undefined=!touched?undefined:hull!.hit==='wing'?(hull!.side<0?'port':'starboard'):
      hull!.hit==='tail'?'tail':b.realistic&&!splash&&hull!.powerBay?'engine':'hull'
    if(surface){
      const pos=from.clone().lerp(to,scene?.time??hull!.time)
      s.contacts.push({id:item.id,owner:item.owner,...(item.gun?{gun:item.gun}:{}),...(item.card?{card:id,beat:item.beat}:{}),kind:item.kind,surface,splash:splash&&touched,side:touched?hull!.side:0,
        ...(part&&b.life&&!b.crashed?{part,power:points,...(!splash?{lx:hull!.lx,ly:hull!.ly,lz:hull!.lz}:{})}:{}),
        x:pos.x,y:pos.y,z:pos.z,fromX:from.x,fromY:from.y,fromZ:from.z})
    }
    if(!surface&&item.remaining>0){
      item.x=to.x;item.y=to.y;item.z=to.z
      s.projectiles[kept++]=item
      if(!bolt){
        a.flight=Math.max(a.flight,item.remaining)
        if(!item.passed)a.nearest=a.nearest<0?distance:Math.min(distance,a.nearest)
      }
      continue
    }
    if(item.order!==undefined)finishChain(a,item.order,touched)
    if(item.gun==='laser'&&a.pack)a.focusHits=touched&&!far?Math.min(6,(a.focusHits??0)+1):0
    if(part){
      losses[j][part==='hull'?'body':part]+=points
      if(bolt){
        a.tagged=true;a.hits++;losses[j].gun+=points
        continue
      }
      if(splash)a.splashAge=0
      a.rocketHits++;a.waveHits++
      if(a.pack){
        a.salvoHits=(a.salvoHits??0)|(item.beat===2?2:1)
        a.feedback=splash?'graze':id==='twin'?(a.waveHits===2?'both':item.beat===2?'second':'first'):id==='comet'?'heavy':'single'
      }
      if(!a.pack&&id==='twin'&&a.waveHits===2)a.recycle=Math.max(0,a.recycle-TWIN_BONUS)
      losses[j].heavy+=points
      if(id==='pulse'){b.boost=Math.max(0,b.boost-40);b.drain=72}
    }else if(!bolt){
      const pass=item.steered&&distance>item.closest
      a.missedBy=Math.max(a.missedBy,scene?3:item.lured?2:pass?1:0)
    }
  }
  s.projectiles.length=kept
  for(const i of [0,1] as const){
    const a=s.p[i],b=s.p[1-i]
    if(!a.flight)a.channel=0
    if(!previous[i]||a.flight||a.salvo)continue
    if(a.pack){
      a.resultTick=s.tick
      a.resultCard=a.missile
      a.resultHits=a.waveHits
      a.followUp=a.missile==='swift'&&!a.waveHits&&!a.repeatShot&&!!a.stock&&activeCount(a.stock,'swift')>0
      // A long miss cannot eat the entire recovery. Leave a visible
      // response window even after waiting for the first shot to expire.
      if(a.followUp)a.retryRest=36
    }
    if(a.waveHits)continue
    a.diverted=true;a.exitFrame=s.tick
    b.evadeAge=0;b.evadeKind=a.missedBy
    if(b.evadeKind===1)b.dodges++
  }
  return losses
}
