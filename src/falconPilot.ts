import {aimRequest,maxRollRate} from './aero.ts'
import {activeGunIds,activeMissileIds,guns} from './catalog.ts'
import {EDGE,HZ,clamp,angle,relative,type Observation,type VisibleObservation,type Plane} from './core.ts'
import {travel} from './projectiles.ts'
import {valleyPilot} from './valley.ts'
import type {EvasionPlan} from './missileAi.ts'

type Level='rookie'|'hunter'|'ace'
const standard=(p:Pick<Plane,'realistic'|'jet'|'gun'|'missile'>)=>
  p.realistic&&p.jet==='falcon'&&
  activeGunIds.includes(p.gun as typeof activeGunIds[number])&&
  activeMissileIds.includes(p.missile as typeof activeMissileIds[number])
export const standardPair=(o:Observation)=>standard(o.self)&&standard(o.other)

// Steering only. All three pilots see the same snapshot, have the same
// decision clock and move through the normal, limited flight controls.
const styles={
  rookie:{look:.48,respond:.5,pull:.85,corner:158,cruise:199,brake:.42,pass:1.72,focus:.31,limit:.63,width:175},
  hunter:{look:.54,respond:.74,pull:.96,corner:165,cruise:212,brake:.74,pass:1.86,focus:.42,limit:.75,width:340},
  ace:{look:.62,respond:.98,pull:1,corner:159,cruise:216,brake:1,pass:1.52,focus:.66,limit:.93,width:485}
}

// Closest point on a short segment of relative motion. The head-on case
// favours the pilot's own right, so two mirrored seats choose distinct lanes.
function passing(o:VisibleObservation,horizon:number){
  const {self:a,other:b,target:r}=o
  if(r.range>1480)return 0
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  const vx=b.vx-a.vx,vy=b.vy-a.vy,vz=b.vz-a.vz
  const t=-(dx*vx+dy*vy+dz*vz)/Math.max(1,vx*vx+vy*vy+vz*vz)
  if(t<=0||t>horizon)return 0
  const x=dx+t*vx,y=dy+t*vy,z=dz+t*vz
  if(x*x+y*y+z*z>52*52)return 0
  const side=x*Math.cos(a.yaw)-z*Math.sin(a.yaw)
  return Math.abs(side)<8?1:-Math.sign(side)
}

function steer(o:VisibleObservation,skill:Level,alignment:number){
  const {self:a,other:b,target:r}=o,p=styles[skill]
  const behind=Math.abs(r.right)>2.48
  // Once the other aircraft crosses the back seam, a small change from
  // +179 to -179 must not trigger another complete roll reversal.
  const committed=Math.abs(a.turn)>.37?a.turn:Math.abs(a.bank)>.63?-Math.sin(a.bank):0
  // Inside gun range, lead by actual projectile flight time (same public info as HUD lead cue);
  // outside gun range, keep smooth pursuit lead for intercept.
  const gunRange=guns[a.gun].range
  const boltTime=r.range/Math.max(1,travel[a.gun]*HZ)
  const pursuit=p.look*clamp((r.range-80)/380,.14,1)
  const lagComp=skill==='ace'?.22:skill==='hunter'?.16:.08
  const gunLead=boltTime*(skill==='ace'?1.12:skill==='hunter'?1.0:.85)+lagComp
  const blend=clamp((gunRange+220-r.range)/340,0,1)
  const d=pursuit*(1-blend)+Math.min(1.15,gunLead)*blend
  // Vary the approach through a broad lane. Blend the offset out with
  // distance so a new contact never causes a scripted snap back to centre.
  const lane=clamp((r.range-1590)/3020,0,1)*clamp(-alignment*1.7,0,1)
  const width=p.width*lane*lane*(3-2*lane)
  const bend=Math.cos(a.style*Math.PI*2)*width
  const rise=(.57*a.style-.12)*width
  const next=Math.abs(r.right)>1.02?r:relative(a,{
    x:b.x+b.vx*d+bend*Math.cos(a.yaw),y:b.y+b.vy*d+rise,z:b.z+b.vz*d-bend*Math.sin(a.yaw)
  })
  const x=behind&&committed?Math.sign(committed)*2.6:next.right
  let y=next.up
  // With the other aircraft behind, level the path while coming around
  // instead of copying its momentary vertical displacement.
  if(Math.abs(x)>1.12)y=clamp((b.y-a.y)*.00046,-.2,.25)-a.pitch
  const req=aimRequest(a,clamp(x,-.83,.83),clamp(y,-.32,.36))
  const response=p.respond
  const right=clamp(a.turn+(req.right*p.pull-a.turn)*response)
  const up=clamp(req.up*p.pull,-.75,.86)
  return {right,up,x,y}
}

function changeCourse(o:VisibleObservation,alignment:number,lull:number){
  const {self:a,other:b,time:t,target:r}=o,abs=Math.abs(r.right)
  const arc=a.postBreakArc??a.turnArc
  const same=Math.sign(a.turnArc)*o.observed.arc
  const lane=o.edge>1550||o.edge>0&&a.x*a.vx+a.z*a.vz<-.48*EDGE*a.speed
  const stale=lane&&!o.incoming&&t>18&&lull>10&&abs>.54&&r.range<3050&&same>2.24
  const faster=b.speed>206&&b.speed>a.speed+13&&same>1.84&&Math.abs(arc)>3.25
  const trapped=abs>1.5&&Math.abs(arc)>3.9&&r.range<1480&&lull>6&&lane&&!o.incoming
  // Parallel, very close flights can alternate left and right forever
  // with little net arc. Step out of that weave as well as a whole circle.
  const weave=lane&&lull>7&&abs>1.98&&alignment>.33&&r.range<420&&!o.incoming
  // Detect a recent shared curve even with a stale or saturated total
  // arc. A reversal naturally cancels the history and releases the pilot.
  const shared=Math.sign(a.recentTurn)*o.observed.recent
  const unwind=lane&&!o.incoming&&t>22&&lull>10+4*a.style&&r.range<2250&&
    Math.abs(a.recentTurn)>1.72&&shared>1.53
  const reverse=!weave&&(unwind||trapped||stale&&a.style>.5&&lull>16&&Math.abs(arc)>2.38)
  const lagging=lane&&!o.incoming&&lull>9&&t>20&&faster&&r.range<1920
  const widen=weave||!reverse&&a.straightTime<3.2+.93*a.style&&
    (lagging||stale&&a.style<.5&&Math.abs(arc)>2.35+1.8*a.style)
  return {widen,reverse,unwind,lagging}
}

// Choose a route from current motion, not elapsed time modulo a pattern.
// turnArc, straightTime and postBreakArc are recorded in the replay.
export function falconFlight(o:VisibleObservation,skill:Level,evade:EvasionPlan){
  const {self:a,other:b,time:t,target:r}=o,p=styles[skill]
  const abs=Math.abs(r.right),sink=Math.max(0,-a.vy)
  const gap=Math.min(o.clearance,a.y-o.terrainAhead)
  const reserve=148+sink*(.86+Math.abs(a.bank)/maxRollRate(a)+sink/72)
  const clear=gap>reserve+270
  const alignment=(a.vx*b.vx+a.vz*b.vz)/Math.max(1,a.speed*b.speed)
  const closing=((a.vx-b.vx)*(b.x-a.x)+(a.vz-b.vz)*(b.z-a.z)+(a.vy-b.vy)*(b.y-a.y))/Math.max(1,r.range)
  const away=clamp((r.range-970)/1380,0,1)
  const catchUp=clamp((b.speed-p.cruise)*.86,0,87)*clamp(alignment+.22,0,1)
  const ahead=clamp(1-abs/.97,0,1)
  let goal=p.corner+(p.cruise-p.corner)*away+catchUp*ahead
  // Match the pace of a parallel flight. Merely selecting a corner speed
  // for both pilots can fix the gap indefinitely, even on a straight leg.
  if(alignment>.4&&abs<.84&&r.range>370)
    goal=Math.max(goal,Math.min(287,b.speed+Math.min(52,(r.range-370)*.11)))
  if(r.range<810&&alignment>.4&&abs<1&&closing>0)
    goal-=Math.min(38,closing*.53)*p.brake*(1-r.range/850)
  const lull=Math.min(a.hitAge,b.hitAge)
  const {widen,reverse,unwind,lagging}=changeCourse(o,alignment,lull)
  // Extra room only for very fast crossings. An equally long buffer
  // while both are slow would make them peel off on every encounter.
  const buffer=skill==='rookie'?.42*(a.style-.5)+clamp((closing-338)/64,0,1):0
  const escape=passing(o,p.pass+buffer)
  const recover=a.lowEnergy&&clear
  const track=steer(o,skill,alignment)
  let {right,up}=track
  const focus=p.focus+(skill==='rookie'&&t>22&&lull>12?.14:0)
  // Fine corrections hold a relative error between decisions. They share
  // the cursor controller but carry no path across a fixed point in the sky.
  // Stop them whenever another route or a terrain correction has priority.
  const settled=skill==='ace'||skill==='hunter'&&abs<.26||alignment>-.3||lull>11&&t>23
  const fine=settled&&!escape&&!widen&&!reverse&&!recover&&!evade.active&&
    clear&&a.y>=440&&a.y<2400&&o.edge>1050&&!o.obstacleAhead&&abs<focus&&Math.abs(track.y)<.42
  if(widen||reverse){
    right=widen?0:-Math.sign(unwind?a.recentTurn:a.turnArc)
    const rise=a.y<1320||a.y-o.terrainAhead<840
    up=clamp(((rise?.29:-.24)-a.pitch)*1.5,-.48,.63)
    goal=lagging?Math.min(b.speed+15,266):215
  }
  if(evade.active){
    right=evade.right
    up=evade.up
    goal=Math.max(goal,evade.cold?280:205)
  }
  if(recover){
    right*=.14;up=clamp((-.17-a.pitch)*1.48,-.66,.48)
    goal=193
  }
  if(escape){
    right=escape
    up=clamp(.23-a.pitch*1.3,-.48,.73)
  }
  if(o.edge<1050&&(a.x*a.vx+a.z*a.vz)>0&&!escape){
    const home=angle(a.yaw-Math.atan2(a.x,a.z))
    right=clamp(home*1.55)
    goal=p.corner
  }
  if(a.y>2520&&clear)up=clamp((-.27-a.pitch)*1.54,-.69,.78)
  let diverted=false
  if(a.map==='pillars'){
    const path=valleyPilot(a,right,up)
    diverted=path.right!==right||path.up!==up
    right=path.right;up=path.up
  }else{
    const floor=reserve+148+Math.max(0,a.speed-185)*.67
    const urgent=o.obstacleAhead?1:clamp((floor-gap)/202,0,1)
    if(a.y<400||gap<floor||o.obstacleAhead){
      right*=1-.92*urgent
      up=Math.max(up,.44+.56*urgent)
    }
  }
  if(!clear)goal=Math.max(183,goal)
  const thrust=clamp(.08+(goal-a.speed)*.027-.018*a.speedRate+.37*a.load+.38*a.engine)
  const chase=alignment>.6&&abs<.77&&goal>a.speed+(a.boosting?18:34)&&
    closing<(a.boosting?22:9)&&r.range>635&&clear
  const boost=a.speed<149&&(recover||!clear)||widen&&a.speed<(lagging?238:195)||chase||evade.boost
  if(fine&&!diverted)return {...aimRequest(a,track.x,track.y,true),cursorLimit:p.limit,thrust,boost}
  return {right,up,thrust,boost}
}
