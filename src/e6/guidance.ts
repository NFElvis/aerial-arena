import {Vector3} from 'three'
import {openView,type Match,type Plane} from '../core.ts'
import type {Piece} from '../projectiles.ts'
import {isSpecial,type Special} from '../payload.ts'
import {blend} from '../inbound.ts'
import {densityRatio} from '../airdata.ts'
import {runs} from './weapons.ts'
import {isE8,runs as live,secondTwin} from '../e8/weapons.ts'

// R15 ordinary combat only. The long-range round acquires mid-course
// corrections earlier. Motor and defensive flare response are unchanged.
const horizon15={...live.horizon,guide:33,full:65,turn:.0045,lead:.65}
export type Round=Piece & {
  engineOn?:boolean, arc?:number, flareHold?:number,
  pairMask?:number, pairMiss?:number
}

// Speed in game metres per tick. Each motor has one boost, a powered
// sustain and a coast. The fin command uses some of the available energy.
export function nextSpeed(id:Special,age:number,speed:number,effort:number,density:number){
  const r=runs[id],time=age-r.ignition
  const loading=speed/r.pace
  const drag=density*(r.drag*loading+r.induced*effort**2)
  const push=time<0||time>=r.burn?0:
    time<r.rise?r.pace/r.rise:Math.max(0,r.pace-speed)*.12
  return Math.max(.05,Math.min(r.pace,speed+push)-speed*drag)
}

// A pursuit curve, with a finite turn budget. The first frames carry
// the launcher velocity. A round may go straight past a crossing target
// while the fins are still coming online. No minimum-range rejection.
export function pursue(s:Match,p:Round,from:Vector3,dir:Vector3){
  const id=p.card
  if(!id||!isSpecial(id))throw Error('无效的 E6 弹种')
  const b=s.p[1-p.owner],age=s.tick-p.born
  const r=id==='horizon'&&'battle15' in b&&b.battle15?horizon15:!isE8(b)?runs[id]:id==='twin'&&p.beat===2?secondTwin:live[id]
  p.engineOn=age>=r.ignition&&age<r.ignition+r.burn
  const density=densityRatio(p.y),speed=p.pace
  const active=blend((age-r.guide+1)/(r.full-r.guide+1))
  let effort=0
  p.arc=0
  // Only ordinary R15B seekers. Behind a ridge the motor keeps burning,
  // but the seeker cannot update its heading or sample a hidden flare.
  const tactical='tactical15' in b&&b.tactical15===true
  if(!p.passed&&active>0&&(!tactical||openView(
      {x:p.x,y:p.y,z:p.z,map:b.map,clouded:false} as Plane,b.clouded?{...b,clouded:false}:b))){
    if(!p.lured&&b.flareAge<.25){
      p.echo=Object.freeze({tick:s.tick,x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz})
      // Dispensers cover the most immediate threat. A simultaneous round
      // from another bearing sees the decoy for a shorter time, not zero.
      const axis=tactical&&(b as Plane&{flareDir?:number[]}).flareDir
      if(axis){
        const x=p.x-b.x,y=p.y-b.y,z=p.z-b.z
        const dot=(axis[0]*x+axis[1]*y+axis[2]*z)/Math.max(1,Math.hypot(x,y,z))
        p.flareHold=r.hold*(1-.65*blend((.82-dot)/1.15))
      }
      p.lured=true
    }
    // A flare continues along the OLD path. Turning away after releasing
    // it matters. Elapsed time, position and velocity all live in the frame.
    const aim=new Vector3(b.x,b.y,b.z)
    let grip=1
    if(p.echo){
      const f=p.echo,k=s.tick-f.tick,fade=blend((k-(p.flareHold??r.hold)+7)/15)
      const drift=k/60*(.76-.49*blend(k/36))
      const ghost=new Vector3(f.x+f.vx*drift,f.y+f.vy*drift-.4*blend(k/24),f.z+f.vz*drift)
      aim.lerp(ghost,1-fade)
      grip=.04+.96*fade
      if(fade>=1)delete p.echo
    }
    // Let the chase point drift partway along the visible motion. Keep
    // the look-ahead short; it never consults a future frame or input.
    const look=r.lead*Math.min(.9,aim.distanceTo(from)/(r.pace*60))*grip
    const bearing=(b.vx*dir.x+b.vy*dir.y+b.vz*dir.z)/Math.max(1,b.speed)
    const pursuit=tactical&&id!=='horizon'?blend((bearing+.35)/.98):0
    const ahead=look*(1+pursuit*(id==='standard'||id==='swift'?.32:.14))
    aim.x+=ahead*b.vx;aim.y+=ahead*b.vy;aim.z+=ahead*b.vz
    aim.sub(from).normalize()
    const bank=new Vector3().crossVectors(dir,aim)
    // At slow speed the fins lose authority. At high speed, the same
    // lateral force produces a smaller change in heading.
    const authority=Math.min(1,density*speed/(r.pace*.55),r.pace*.67/Math.max(.01,speed))
    // A head-on target offers a much shorter correction window. Model
    // the reduced front-aspect tracking margin smoothly, without any
    // minimum distance gate. A dead-straight shot can still hit.
    const nose=isE8(b)?Math.max(0,-(b.vx*dir.x+b.vy*dir.y+b.vz*dir.z)/Math.max(1,b.speed)):0
    const penalty=id==='horizon'?.16:id==='comet'?.62:id==='swift'?.46:.54
    // The fin budget grows towards the rear hemisphere. A target flying
    // straight at the launcher still needs little or no correction.
    const aspect=(1-penalty*blend((nose-.33)/.65))*(tactical&&id!=='horizon'?
      1+.42*pursuit-.18*blend((nose-.42)/.5):1)
    const budget=r.turn*active*grip*authority*aspect
    if(bank.lengthSq()>1e-12&&budget>0){
      const arc=Math.min(dir.angleTo(aim),budget)
      dir.applyAxisAngle(bank.normalize(),arc)
      effort=arc/budget
      p.arc=arc
    }
  }
  const v=nextSpeed(id,age,speed,effort,density)
  const delta=dir.clone().multiplyScalar(v)
  delta.y-=9.80665/3600
  p.pace=delta.length()
  dir.copy(delta).normalize()
  p.dx=dir.x;p.dy=dir.y;p.dz=dir.z
  return from.clone().add(delta)
}

// At most two pieces share a departure tick. Propagate the first result
// to the surviving sibling by value. A later launch never steals a hit,
// a miss, or the name of a weapon already in flight.
export function resolveRound(s:Match,p:Round,hit:boolean,splash:boolean,scene:boolean,seen:number){
  const id=p.card
  if(!id||!isSpecial(id))throw Error('缺少挂载组')
  const a=s.p[p.owner],b=s.p[1-p.owner]
  const mask=(p.pairMask??0)|(hit?(p.beat===2?2:1):0)
  const missed=Math.max(p.pairMiss??0,hit?0:scene?3:p.lured?2:p.steered&&seen>p.closest?1:0)
  const hits=(mask&1)+(mask>>1)
  if(hit){
    a.rocketHits++
    if(splash)a.splashAge=0
  }
  if(a.departure===p.born){a.waveHits=hits;a.missedBy=missed}
  if(id==='twin'&&p.pairMask===undefined){
    const other=s.projectiles.find(t=>t!==p&&t.owner===p.owner&&t.born===p.born&&t.card===id) as Round|undefined
    if(other){other.pairMask=mask;other.pairMiss=missed;return}
  }
  a.resultTick=s.tick;a.resultCard=id;a.resultHits=hits;a.salvoHits=mask
  a.feedback=!hits?undefined:splash?'graze':id==='twin'?(hits===2?'both':mask===2?'second':'first'):id==='comet'?'heavy':'single'
  if(!hits){
    a.exitFrame=s.tick
    b.evadeAge=0;b.evadeKind=missed
    if(missed===1)b.dodges++
  }
}

export function launchVelocity(p:Round,a:Plane){
  // A small rail separation impulse follows the aircraft axis. A hard
  // turn cannot immediately redirect all the inherited momentum.
  const v=new Vector3(a.vx,a.vy,a.vz).multiplyScalar(1/60)
  v.addScaledVector(new Vector3(p.dx,p.dy,p.dz),.69)
  p.pace=Math.max(.05,v.length())
  v.normalize()
  p.dx=v.x;p.dy=v.y;p.dz=v.z;p.engineOn=false;p.arc=0
}
