import {aimRequest,maxRollRate} from './aero.ts'
import {EDGE,CEILING,clamp,angle,relative,type VisibleObservation,type Observation,type Action,type Pilot} from './core.ts'
import {handling,type BuiltinPilot as Level} from './pilotProfile.ts'
import {hasPod,packReserve} from './payload.ts'
import {valleyPilot} from './valley.ts'
import {fastTrack,fastWeight} from './fastTrack.ts'

export type PilotMemory={leg?:'open'|'reverse'|'settle'|'pass'|'search'|'split'|'space',legEnd?:number,legSide?:number,
  lastTurn?:number,swapUntil?:number,restUntil?:number,
  track?:Readonly<{time:number,vx:number,vy:number,vz:number,until:number}>}

// Steering only. All three pilots see the same snapshot, have the same
// decision clock and move through the normal, limited flight controls.
const styles={
  rookie:{look:.48,respond:.5,pull:.85,corner:158,cruise:199,brake:.42,pass:1.72,focus:.31,limit:.63,width:175,
    open:.8,swap:.34,tilt:.18,join:.42},
  hunter:{look:.54,respond:.74,pull:.96,corner:165,cruise:212,brake:.74,pass:1.86,focus:.42,limit:.75,width:340,
    open:.5,swap:.27,tilt:.29,join:.34},
  ace:{look:.62,respond:.98,pull:1,corner:159,cruise:216,brake:1,pass:1.52,focus:.66,limit:.93,width:485,
    open:.6,swap:.24,tilt:.42,join:.28}
}

// Closest point on a short segment of relative motion. The head-on case
// favours the pilot's own right, so two mirrored seats choose distinct lanes.
function passing(o:VisibleObservation,horizon:number,alignment:number){
  const {self:a,other:b,target:r}=o
  if(r.range>1480)return 0
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  const vx=b.vx-a.vx,vy=b.vy-a.vy,vz=b.vz-a.vz
  const t=-(dx*vx+dy*vy+dz*vz)/Math.max(1,vx*vx+vy*vy+vz*vz)
  if(t<=0)return 0
  const passingNow=a.leg==='pass'&&(a.legEnd??0)>o.time
  if(passingNow&&r.range<230&&alignment>.15&&a.legSide)return a.legSide
  if(t>horizon)return 0
  const x=dx+t*vx,y=dy+t*vy,z=dz+t*vz
  const room=x*x+y*y+z*z
  if(room>52*52)return 0
  // On nearly parallel paths each pilot's own right can be the other
  // pilot's right as well. Use a shared horizontal axis and opposite
  // relative displacements, keeping the decision symmetric under a swap.
  if(alignment>.15&&r.range<360){
    const u=a.vx+b.vx,v=a.vz+b.vz
    const side=dz*u-dx*v
    return -Math.sign(Math.abs(side)>3*Math.hypot(u,v)?side:dx*u+dz*v)||1
  }
  const side=x*Math.cos(a.yaw)-z*Math.sin(a.yaw)
  return Math.abs(side)<8?1:-Math.sign(side)
}

// Nearly parallel players can meet twice in the same bend. Avoid reversing
// into the first player's wake: keep a vertical lane until the two separate.
function splitLane(o:VisibleObservation,alignment:number,closing:number){
  const {self:a,other:b,target:r,time:t}=o
  if(a.leg==='split'&&r.range<320&&(t<(a.legEnd??0)||r.range<115&&closing>0))return a.legSide??0
  if(alignment<.15||closing<0)return 0
  // Nearly a second can go into levelling two opposing banks. When the
  // projected tracks converge, 91 m may be too late to change altitude.
  // Use the same relative geometry from either seat, including in valleys.
  if(r.range>91||alignment<.53){
    if(!a.pack||r.range>Math.min(215,1.42*closing))return 0
    const speed2=(a.vx-b.vx)**2+(a.vy-b.vy)**2+(a.vz-b.vz)**2
    const closest2=r.range**2*(1-closing**2/Math.max(1,speed2))
    if(closest2>42**2)return 0
  }
  const dy=a.y-b.y
  if(Math.abs(dy)>52&&dy*(a.vy-b.vy)>0)return 0
  // Keep opposite roles even if the lower lane cannot descend. Re-electing
  // each frame would put both planes in the upper lane as heights cross.
  return Math.sign(dy)||Math.sign(a.x-b.x)||Math.sign(a.z-b.z)||1
}

// At the ceiling a pair can be slow, yet turn across the sights faster
// than a fixed look-ahead can follow. Use the tracking already available
// on fast crossings. Fade it out on the break, the merge and long entries.
function upperTrack(o:VisibleObservation,skill:Level){
  const {self:a,other:b,target:r}=o
  if(skill==='rookie'||a.jet!=='falcon'||!a.pack)return 0
  const layer=clamp((Math.min(a.y,b.y)-CEILING+900)/500,0,1)
  return layer*clamp((1450-r.range)/480,0,1)*clamp((r.range-140)/180,0,1)*
    clamp((.56-Math.abs(r.right))/.24,0,1)
}

function steer(o:VisibleObservation,skill:Level,alignment:number,settling:boolean,upper:number){
  const {self:a,other:b,target:r}=o,p=styles[skill]
  const behind=Math.abs(r.right)>2.48
  // Once the other aircraft crosses the back seam, a small change from
  // +179 to -179 must not trigger another complete roll reversal.
  const committed=Math.abs(a.turn)>.37?a.turn:Math.abs(a.bank)>.63?-Math.sin(a.bank):0
  const h=handling[a.jet]
  const normal=(p.look+h.look)*clamp((r.range-80)/380,.14,1)
  // Near the sight the pulse needs much less lead than a shell. Fade the
  // adjustment out before any route selection or a high-angle break.
  const precision=skill==='rookie'||!a.pack?0:clamp((1450-r.range)/450,0,1)*clamp(1-Math.abs(r.right)/.45,0,1)
  const d=normal+(a.gun==='laser'?(.16+r.range/10800-normal)*precision:
    a.gun==='heavy'?.05*precision:0)
  // Vary the approach through a broad lane. Blend the offset out with
  // distance so a new contact never causes a scripted snap back to centre.
  const lane=clamp((r.range-1590)/3020,0,1)*clamp(-alignment*1.7,0,1)
  const width=p.width*lane*lane*(3-2*lane)
  const bend=Math.cos(a.style*Math.PI*2)*width
  const rise=(.57*a.style-.12)*width
  const next=Math.abs(r.right)>1.02?r:relative(a,{
    x:b.x+b.vx*d+bend*Math.cos(a.yaw),y:b.y+b.vy*d+rise,z:b.z+b.vz*d-bend*Math.sin(a.yaw)
  })
  let x=behind&&committed?Math.sign(committed)*2.6:next.right
  let y=next.up
  const fast=skill==='rookie'?0:Math.max(upper,fastWeight(o))
  if(fast){
    const expert=skill==='ace'
    const shot=fastTrack(o,expert?.15:.17)
    const amount=fast*(expert?1:.92)
    const gain=expert?1.48:1.08
    x+=angle(shot.right*gain-x)*amount
    y+=(shot.up*gain-y)*amount
  }
  // Night Owl varies the vertical plane on a fast crossing, using
  // speed in hand. The two flatter styles keep their earlier line.
  if(skill==='ace'&&Math.abs(x)<1.02&&a.y<2250){
    const height=clamp((a.speed-155)/46,0,1)*clamp(-alignment,0,1)
    const blend=clamp((r.range-900)/1450,0,1)*clamp((4900-r.range)/1500,0,1)
    y+=.151*height*blend*(1-.65*a.engine)
  }
  // With the other aircraft behind, level the path while coming around
  // instead of copying its momentary vertical displacement.
  if(Math.abs(x)>1.12)y=clamp((b.y-a.y)*.00046,-.2,.25)-a.pitch
  const req=aimRequest(a,clamp(x,-.83,.83),clamp(y,-.32,.36))
  const pull=settling?.99:p.pull
  // Filter small corrections at the pilot's decision rate. Feeding raw
  // roll rate back as opposite stick makes fast wings rock at 5 Hz.
  const delta=req.right*pull-a.turn
  const trim=clamp(1-Math.abs(delta)/.82,0,1)*clamp(1-Math.abs(x)/.78,0,1)
  const response=Math.min(1,p.respond+h.response+(settling?.24:0))*(1-(.26+.4*h.agility+.1*h.carry)*trim)
  const right=clamp(a.turn+delta*response)
  const up=clamp(req.up*pull,-.75,.86)
  return {right,up,x,y}
}

function changeCourse(o:VisibleObservation,alignment:number,lull:number,skill:Level){
  const {self:a,other:b,time:t,target:r}=o,abs=Math.abs(r.right)
  const h=handling[a.jet]
  const arc=a.postBreakArc??a.turnArc
  const same=Math.sign(a.turnArc)*o.observed.arc
  const lane=o.edge>1550||o.edge>0&&a.x*a.vx+a.z*a.vz<-.48*EDGE*a.speed
  const stale=lane&&!o.incoming&&t>18&&lull>10+h.breakAfter&&abs>.54&&r.range<3050&&same>2.24
  const faster=b.speed>206&&b.speed>a.speed+13&&same>1.84&&Math.abs(arc)>3.25
  const trapped=abs>1.5&&Math.abs(arc)>3.9&&r.range<1480&&lull>6&&lane&&!o.incoming
  // Parallel, very close flights can alternate left and right forever
  // with little net arc. Step out of that weave as well as a whole circle.
  // The slower rookie can take several seconds to settle the bank. A
  // short leg here causes repeated re-entry into the same parallel weave.
  const weave=lane&&lull>7&&abs>1.98&&alignment>.33&&r.range<(skill==='rookie'?620:420)&&!o.incoming
  // Detect a recent shared curve even with a stale or saturated total
  // arc. A reversal naturally cancels the history and releases the pilot.
  const shared=Math.sign(a.recentTurn)*o.observed.recent
  const unwind=lane&&!o.incoming&&t>22&&lull>10+h.breakAfter+4*a.style&&r.range<2250&&
    Math.abs(a.recentTurn)>1.72&&shared>1.53
  const extend=h.sprint>.5&&a.straightTime<4.75&&(a.speed<165||o.edge<1550)&&(stale||unwind||trapped)
  const hold=skill==='rookie'&&a.style>.5&&lull<13
  const reverse=!hold&&!weave&&!extend&&(unwind||trapped||stale&&a.style>.5-.3*h.agility&&lull>16+h.breakAfter&&Math.abs(arc)>2.38)
  const lagging=lane&&!o.incoming&&lull>9&&t>20&&faster&&r.range<1920
  const widen=weave||!hold&&(extend||!reverse&&a.straightTime<3.2+.93*a.style&&
    (lagging||stale&&a.style<.5&&Math.abs(arc)>2.35+1.8*a.style))
  return {widen,reverse,unwind,lane,weave}
}

// A decision lasts long enough to roll in, then yields to a short rejoin.
// Durations are measured in simulation time. Higher-priority inputs can
// discard the leg on any decision tick, including the one that started it.
function route(o:VisibleObservation,skill:Level,alignment:number,lull:number):PilotMemory{
  const {self:a,time:t,target:r}=o,h=handling[a.jet],p=styles[skill]
  const {widen,reverse,unwind,lane,weave}=changeCourse(o,alignment,lull,skill)
  if(!lane||o.incoming||lull<2||a.returnTurn||a.returnDive)return {}
  if((a.restUntil??0)>t+10)return {}
  // After a long standstill stop repeating the old coordinated turn.
  // Only one pilot takes a longer leg. Keep collision separation independent.
  if(t>31&&lull>(t>95?15:20)&&r.range>360)return {}
  if((a.leg==='open'||a.leg==='reverse'||a.leg==='settle')&&t<(a.legEnd??0))
    return {leg:a.leg,legSide:a.legSide,legEnd:a.legEnd}
  // Separate a matched pair even when the net curvature stays small.
  // The leading plane gets space. The following one keeps a smooth turn.
  const matched=Math.min(lull,o.closeTime)>7.5&&alignment>.35&&Math.abs(r.right)>1.8
  if(!widen&&!reverse&&!matched){
    if(a.leg==='open'||a.leg==='reverse')return {leg:'settle',legEnd:t+p.join}
    return {}
  }
  const right=-Math.sign(unwind?a.recentTurn:a.turnArc)
  const open=widen||matched||!right
  const delay=.34*h.swapTime+.24*a.wing+(hasPod(a.pack)?.14:0)
  const seconds=open?p.open+.3*h.sprint+.16*h.carry+(weave?.16:0):p.swap+delay
  const leg=open?'open':'reverse'
  return {leg,legSide:open?0:right,legEnd:a.leg===leg?a.legEnd:t+seconds}
}

// A break has a finite end, followed by a rejoin. A damaged pilot never
// gets extra control authority, and a takeover clears the decision notes.
function spacing(o:VisibleObservation,skill:Level,lull:number,clear:boolean,alignment:number):PilotMemory|undefined{
  const {self:a,time:t,target:r}=o
  const h=handling[a.jet]
  if(!clear||a.returnDive||a.returnTurn||o.edge<1200||r.range<245||r.range>2520)return
  if(a.leg==='space'&&t<(a.legEnd??0)&&lull>1.5)
    return a.pack&&skill!=='rookie'&&alignment>.35&&Math.abs(r.right)<.33&&r.range<1240?
      {leg:'settle',legEnd:t+.32,restUntil:a.restUntil}:
      {leg:'space',legSide:a.legSide,legEnd:a.legEnd,restUntil:a.restUntil}
  if((a.restUntil??0)>t)return
  const gameGap=Math.min(lull,t-10)
  const fast=h.sprint>.5&&skill!=='rookie'
  // One of the two seats makes room. The other pilot has time to finish
  // its bend before the next decision. No private rival state is read.
  const late=t>95
  const stretch=!!a.pack&&a.realistic&&a.y<CEILING-900&&
    (!a.rockets||!/[MSNDR]/.test(a.stock??'')||lull>16&&a.hitAge>16)
  const interval=stretch?(late?10:15):late?15:20.5
  const takesRoom=skill==='rookie'||Math.abs(a.life-o.other.life)<8?a.style<.5:a.life>o.other.life
  const idle=gameGap>interval&&Math.floor((gameGap-interval)/10)%2===Number(!takesRoom)
  const curved=Math.abs(a.recentTurn)>1.35||Math.abs(a.turnArc)>3.05
  const spend=fast&&gameGap>16&&curved&&a.speed<145&&Math.abs(r.right)>1.72&&a.engine<.45
  if(Math.abs(r.right)<.85||!spend&&!(idle&&(curved||alignment>.38||gameGap>24)))return
  const straight=fast?2.85:h.patience>.5?1.7:2.1+.32*h.carry
  const duration=straight+.45*a.style+.38*a.wing+(stretch?1.8:0)
  const rise=a.y<1320||skill==='ace'&&a.y<2350
  return {leg:'space',legSide:rise?1:-1,legEnd:t+duration,restUntil:t+duration+15+4*a.style}
}

// This input type deliberately excludes any live rival motion. The last
// seen point expires normally. Once level, fly a short leg instead of
// toggling back into the same turn as soon as the rolling average decays.
// Keep the entry on the channel the match actually started in. A heading
// into an offset harbour or a volcano flank is not a bearing to (0,0).
// No enemy data is needed to decide which side of a ridge is open.
const cruiseBand={coast:245,canyon:310,fjord:465,city:248,caldera:535,pillars:1120}
function approach(o:Observation,level:Level){
  const {self:a,terrainFan:fan}=o
  if(!fan||o.time>18||o.edge<1350||a.engine>.38||a.wing>.36||a.speed<121||a.map==='pillars')return
  const high=level==='rookie'||a.jet==='volt'||a.jet==='orca'
  const h=cruiseBand[a.map]+(high?165:level==='ace'?95*(a.style-.25):0)
  const side=fan.left.crest>fan.right.crest?1:-1
  const bend=fan.center.eta&&fan.center.eta>2&&fan.center.crest>Math.min(fan.left.crest,fan.right.crest)+80
  const altitude=clamp((h-a.y)/950,-.29,.33)
  const pad=(a.map==='fjord'?186:125)+(high?45:0)+Math.max(0,a.speed-175)*.7
  return {turn:bend?side*.54:0,up:clamp((altitude-a.pitch)*1.85,-.52,.64),pad}
}

export function searchFlight(o:Extract<Observation,{visible:false}>,pilot:Pilot):Action{
  const a=o.self,point=o.lastSeen,h=handling[a.jet]
  const skill=pilot==='rookie'||pilot==='ace'?pilot:'hunter'
  const forest=a.map==='pillars'
  const side=forest?(a.realistic?(a.style-.5)*.98:.12+.38*a.style):0
  const home={x:a.z*side,y:forest?1780:1250,z:-a.x*side}
  const near=point&&Math.hypot(point.x-a.x,point.z-a.z)<410
  const dest=point&&!near&&o.edge>1050?point:home
  const bearing=relative(a,dest).right
  let right=Math.abs(bearing)>2.7&&Math.abs(a.turn)>.45?Math.sign(a.turn):clamp(bearing*1.6,-.83,.83)
  const memory:PilotMemory={}
  const hold=a.leg==='search'&&o.time<(a.legEnd??0)
  if(a.realistic&&o.edge>1550&&Math.abs(bearing)>.42&&
    (hold||Math.abs(a.recentTurn)>1.65&&a.recentTurn*right>0)){
    right=0
    memory.leg='search'
    memory.legEnd=hold?a.legEnd:o.time+1.25+h.rollIn+1.15*a.style
  }
  const lift=a.realistic&&forest&&dest===home?(skill==='ace'?260:skill==='rookie'?-100:60):0
  const height=clamp(dest.y+130+lift,1150,a.realistic?2180:1920)
  let up=clamp((height-a.y)*.0015-1.65*a.pitch,-.4,.56)
  const routeIn=approach(o,skill)
  if(routeIn&&!point&&!o.incoming){
    right=routeIn.turn
    up=routeIn.up
  }
  if(forest){
    const route=valleyPilot(a,right,up)
    right=route.right;up=route.up
  }else if(o.obstacleAhead||Math.min(o.clearance,a.y-o.terrainAhead,a.y-(o.terrainFan?.center.near??0))<(routeIn?.pad??345)+Math.max(0,-a.vy)*1.8){
    right*=.1;up=1
  }
  const speed=a.realistic?styles[skill].cruise+h.cruise:204
  // Losing visual contact does not remove an already airborne warning.
  // Break on our existing bank, without consulting a hidden aircraft.
  const eta=o.incomingTime
  if(a.realistic&&a.pack&&skill!=='rookie'&&eta!=null&&eta<(skill==='ace'?1.32:1.09)){
    const flare=a.flares>0&&!a.flareCD&&eta<=(skill==='ace'?.51:.66)
    const room=Math.min(o.clearance,a.y-o.terrainAhead)
    if(!o.obstacleAhead&&room>425+2.3*Math.max(0,-a.vy)&&o.edge>1150&&a.y<CEILING-475){
      const dir=Math.abs(a.bank)>.24?-Math.sign(a.bank):Math.sign(right)||1
      return {right:dir*(skill==='ace'?.96:.74),up:clamp(.43-1.7*a.pitch),
        thrust:1,boost:a.speed<152,flare}
    }
    return {right,up,thrust:1,boost:a.speed<158,flare,...memory}
  }
  return {right,up,thrust:clamp(.18+(speed-a.speed)*.022+.37*a.load),boost:a.speed<145,...memory}
}

// Choose a route from current motion, not elapsed time modulo a pattern.
// turnArc, straightTime and postBreakArc are recorded in the replay.
export function fleetFlight(o:VisibleObservation,skill:Level,dance:boolean,gesture:number){
  const {self:a,other:b,time:t,target:r}=o,p=styles[skill]
  const h=handling[a.jet]
  const slow=skill==='rookie'?clamp((t-15)/5,0,1)*(1-.6*clamp((t-40)/20,0,1)):0
  const pods=hasPod(a.pack)
  const extra=packReserve(a.pack)-1
  const reserveLeg=extra>.25&&skill!=='rookie'&&t>20
  const corner=p.corner+h.corner-slow*(30*a.style-7+h.sprint)
  const running=clamp((t-16)/4,0,1)*clamp((a.straightTime-1.2)/1.6,0,1)
  const cruise=p.cruise+h.cruise-slow*(36*a.style+3)+(skill==='rookie'?0:32*h.sprint*running)-Number(pods)*4
  const abs=Math.abs(r.right),sink=Math.max(0,-a.vy)
  const entry=approach(o,skill)
  const gap=Math.min(o.clearance,a.y-o.terrainAhead,a.y-(o.terrainFan?.center.near??0))
  const reserve=148+sink*(.86+Math.abs(a.bank)/maxRollRate(a)+sink/72)
  const clear=gap>reserve+270
  const alignment=(a.vx*b.vx+a.vz*b.vz)/Math.max(1,a.speed*b.speed)
  const closing=((a.vx-b.vx)*(b.x-a.x)+(a.vz-b.vz)*(b.z-a.z)+(a.vy-b.vy)*(b.y-a.y))/Math.max(1,r.range)
  const away=clamp((r.range-970)/1380,0,1)
  const catchUp=clamp((b.speed-cruise)*.86,0,87)*clamp(alignment+.22,0,1)
  const ahead=clamp(1-abs/.97,0,1)
  // Sprint while separated. Once committed to a bend, let the airframe
  // spend that speed instead of running wide to maintain its cruise pace.
  const bend=clamp((abs-.24)/.88,0,1)*(1-away)
  let goal=corner+(cruise-corner)*away+catchUp*ahead-5*h.sprint*bend
  // Match the pace of a parallel flight. Merely selecting a corner speed
  // for both pilots can fix the gap indefinitely, even on a straight leg.
  if(alignment>.4&&abs<.84&&r.range>370)
    goal=Math.max(goal,Math.min(287,b.speed+Math.min(52,(r.range-370)*.11)))
  if(r.range<810&&alignment>.4&&abs<1&&closing>0)
    goal-=Math.min(38,closing*.53)*p.brake*(1-r.range/850)
  if(a.pack&&a.gun==='laser'&&alignment>.52&&abs<.7&&r.range>435&&closing<30)
    goal=Math.max(goal,Math.min(287,b.speed+36))
  const lull=Math.min(a.hitAge,b.hitAge)
  // Extra room only for very fast crossings. An equally long buffer
  // while both are slow would make them peel off on every encounter.
  const buffer=(skill==='rookie'?.34*(a.style-.5)+.24*clamp((closing-395)/95,0,1):0)+(pods?.18:0)
  const high=clear&&a.y>CEILING-650&&b.y>CEILING-650
  // Opposing banks can put two curving paths across one another. Leave
  // the lower pilot time to roll level before pushing down out of the way.
  // At the ceiling two opposing banks can also converge head-on. A
  // horizontal pass can take the entire remaining time just to reverse
  // bank. Only the lower aircraft unloads, including on an exact tie.
  const lower=a.y<b.y||a.y===b.y&&(a.x<b.x||a.x===b.x&&a.z<b.z)
  const duck=high&&lower&&(alignment>.15||alignment<-.65&&closing>240)
  // Give up a little firing time on a fast head-on merge. Do not widen
  // ordinary low-speed encounters or pull away from a target we are chasing.
  const rush=skill==='ace'&&a.pack&&b.speed>218&&closing>330&&alignment<-.48
  const escape=passing(o,p.pass+buffer+(rush?.32:0)+h.pass+.45*a.wing*h.pass+(duck?.5:0),alignment)
  const recover=(a.lowEnergy||h.sprint>.5&&a.speed<135&&a.speedRate<-7)&&(clear||gap>reserve+158)
  const floor=entry?reserve-148+entry.pad:reserve+148+Math.max(0,a.speed-185)*.67
  const hazard=gap<floor||!entry&&a.y<400||!!o.obstacleAhead
  const split=o.obstacleAhead||o.clearance<185?0:splitLane(o,alignment,closing)
  // After a hit in thin air, repeated changes of direction give away the
  // angle just earned. Sustain the bend, then allow a separation leg even
  // at the top of the arena. Collision and energy recovery still come first.
  const memory:PilotMemory=split?{leg:'split',legSide:split,legEnd:a.leg==='split'&&t<(a.legEnd??0)?a.legEnd:t+1.42}:
    escape?{leg:'pass',legSide:escape,legEnd:t+.38}:recover||dance||high&&lull<35?{}:
      spacing(o,skill,lull,clear,alignment)??route(o,skill,alignment,lull)
  if(!memory.restUntil&&(a.restUntil??0)>t)memory.restUntil=a.restUntil
  const space=memory.leg==='space'
  const widen=memory.leg==='open',reverse=memory.leg==='reverse'
  const practice=skill==='rookie'&&t>20&&lull>3
  // Keep fine aim at the target's height. Treat the actual ceiling
  // separately, using the climb rate instead of a fixed no-fly layer.
  const upper=Math.max(2520,b.y+410,o.terrainAhead+840)
  const precise=upperTrack(o,skill)
  const track=steer(o,skill,alignment,practice,precise)
  let {right,up}=track
  const focus=p.focus+(practice?.19:0)
  // Fine corrections hold a relative error between decisions. They share
  // the cursor controller but carry no path across a fixed point in the sky.
  // Stop them whenever another route or a terrain correction has priority.
  const settled=skill==='ace'||skill==='hunter'&&abs<.26||alignment>-.3||lull>11&&t>23||practice
  let fine=settled&&!escape&&!widen&&!reverse&&!recover&&!dance&&!space&&!split&&
    clear&&a.y>=440&&a.y<upper-120&&o.edge>1050&&!o.obstacleAhead&&abs<focus&&Math.abs(track.y)<.42
  if(widen||reverse){
    right=memory.legSide??0
    const rise=a.y<1320||a.y-o.terrainAhead<840
    up=clamp(((rise?p.tilt:-p.tilt*.84)-a.pitch)*1.5,-.55,.68)
    goal=215+5*h.sprint-slow*(14+18*a.style)
    // Give a straight separation leg enough pace to clear the other path.
    if(widen&&r.range<420)goal=Math.max(205,goal)
  }
  if(dance){
    right=(gesture<.27||gesture>.74?-1:1)*(skill==='ace'?1:.73)
    up=clamp((skill==='ace'?.74*Math.sin((t+b.x*.00012+a.z*.0005+6.22*a.style)*1.48):.33)-a.pitch*1.18)
  }
  if(recover){
    right*=.14;up=clamp((-.17-a.pitch)*1.48,-.66,.48)
    goal=193
  }
  if(escape){
    if(duck){
      right=0
      up=clamp((-.42-a.pitch)*2.2,-.83,.4)
    }else{
      right=escape
      up=clamp((alignment>.15&&escape<0&&clear?-.28:.23)-a.pitch*1.3,-.48,.73)
    }
  }
  if(space){
    right=0
    up=clamp(((memory.legSide??1)*p.tilt*(.74+.22*h.sprint)-a.pitch)*1.6,-.56,.64)
    goal=cruise+12+22*h.sprint
  }
  if(split){
    const shelf=split<0&&hazard
    right=shelf?(escape||Math.sign(a.turn)||1)*.68:0
    up=clamp(((shelf?.04:split<0?-.25:.35)-a.pitch)*2,-.62,.75)
    goal=corner
  }
  const edgeRoom=Math.max(1050,a.speed*(3.9+.65*h.carry+.56*Number(pods)))
  if(o.edge<edgeRoom&&(a.x*a.vx+a.z*a.vz)>0&&!escape&&!split){
    const home=angle(a.yaw-Math.atan2(a.x,a.z))
    right=clamp(home*1.55)
    goal=corner
    fine=false
  }
  if(a.y>upper&&clear&&!split){up=clamp((-.27-a.pitch)*1.54,-.69,.78);fine=false}
  // Estimate the climb left during roll-out and a roughly 2 g push.
  // Unload the bank on steep ascents. Keep turning in level pursuit.
  const rise=Math.max(0,a.vy)
  const top=CEILING-28
  if(clear&&!split&&a.y+rise*(.88+rise/41)>top){
    if(!escape)right*=clamp(1-rise/48,0,1)
    up=Math.min(up,clamp(((top-a.y)*.0016-a.pitch)*2.8,-.85,.14))
    fine=false
  }
  if(entry && !escape && !dance && !split && !recover && closing>135 && r.range>2430 && abs<.85){
    const amount=clamp((r.range-2430)/1300,0,1)
    up+=(entry.up-up)*amount
    if(entry.turn)right+=(entry.turn-right)*amount
    fine=false
  }
  let diverted=false
  const weak=a.lowEnergy&&(a.engine>.5||a.speed<114)
  // At a fjord wall a straight climb can put both pilots above the
  // ceiling. Look for a bend before committing to a steep pull.
  const ridge=a.map==='fjord'&&gap<floor+110
  if(a.map==='pillars'||ridge||weak&&gap<reserve+330&&a.map!=='city'){
    const path=valleyPilot(a,right,up)
    diverted=path.right!==right||path.up!==up
    right=path.right;up=path.up
  }else{
    const urgent=o.obstacleAhead?1:clamp((floor-gap)/202,0,1)
    if(hazard){
      // A marginal reading on the next ridge should take bank out of
      // the current turn, never switch a committed turn to its opposite.
      if(!escape&&right*a.turn<0&&Math.abs(a.turn)>.45)right*=.28
      right*=1-.92*urgent
      up=Math.max(up,.44+.56*urgent)
    }
  }
  if(!clear)goal=Math.max(183,goal)
  // A pilot trailing on the scoreboard can spend more reserve to regain
  // the group. The sign of the score never alters aircraft physics.
  const chasingScore=skill!=='rookie'&&clear&&t>90&&a.life+6<b.life&&lull>8&&r.range>955&&abs<.8
  if(chasingScore&&!space&&!split&&!escape)goal+=Math.min(34,12+extra*26+9*h.sprint)
  // When a climb is already running out of speed, more pitch can
  // strand the aircraft below a ridge. Save lift by rolling level first.
  if(a.lowEnergy&&a.speed<112&&a.pitch>.15&&o.clearance>65&&a.vy>0){
    if(!diverted)right*=.18
    up=Math.min(up,clamp((.035-a.pitch)*1.8,-.62,.12))
    goal=213
  }
  if(split){
    memory.lastTurn=0
  }else if(escape){
    memory.lastTurn=escape
    memory.swapUntil=t+.14
  }else if(!diverted&&!hazard&&!recover&&o.edge>1150){
    // Brake the roll if the request bounces across the centre twice
    // before the wings can follow. Never delay safety or the first swap.
    const sign=Math.sign(right),prev=a.lastTurn??Math.sign(a.turn)
    if(sign*prev<0&&(a.swapUntil??0)>t&&Math.abs(right)>.48){
      right=.28*sign;fine=false
    }
    const strong=Math.abs(right)>.58
    memory.lastTurn=strong?sign:prev
    memory.swapUntil=strong&&sign*prev<0?t+Math.max(.56,h.rollIn+.22*a.wing):a.swapUntil
  }
  // Recover airspeed through the bend. Wait for a usable reserve before
  // relighting the boost so it can recharge between runs.
  const turnHard=high&&!escape&&!split&&!recover&&!dance&&o.edge>edgeRoom&&abs>.42&&a.speed<180
  if(turnHard)goal=Math.max(goal,205)
  const thrust=clamp(.08+(goal-a.speed)*.027-.018*a.speedRate+.37*a.load+.38*a.engine)
  const chase=alignment>.6&&abs<.77&&goal>a.speed+(a.boosting?18:34)&&
    closing<(a.boosting?22:9)&&r.range>635&&clear
  // The light jet bleeds speed quickly under Night Owl's tighter inputs.
  // Trade reserve for a sustained turn instead of repeatedly dumping speed
  // on flaps. Keep a gap between flap entry and the next boost request.
  const light=skill==='ace'&&a.jet==='wisp'&&!!a.pack
  const sustain=light&&abs>.6&&a.speed<187&&(a.boosting||a.boost>18)
  const boost=sustain||turnHard&&(a.boosting||a.boost>12)||a.speed<149+16*h.sprint&&(recover||!clear)||widen&&a.speed<195+29*h.sprint||chase||
    (space||chasingScore||reserveLeg&&away>.7&&abs<.5&&clear&&a.boost>50)&&a.speed<goal-7&&a.boost>(skill==='rookie'?24:14)-18*extra
  // A short, loaded bend can spend surplus speed. Separate entry and
  // release points prevent the switch from chattering at cruising speed.
  const spend=skill!=='rookie'&&clear&&!diverted&&!escape&&!recover&&!dance&&!widen&&!reverse&&!space&&!split&&
    !chase&&!o.obstacleAhead&&o.edge>1250&&a.speed<220&&a.wing<.6&&a.engine<.65&&
    a.normalG>(a.flaps?2:4)&&abs>(a.flaps?.48:.95)&&Math.abs(a.bank)>.7&&
    a.speed>Math.max(corner+(a.flaps?-5:16)+h.sprint,light?(a.flaps?187:196):0)
  const pursuit=!!a.pack&&skill!=='rookie'&&(skill!=='ace'||alignment>.08||r.range>495)&&
    (b.speed>220||(a.track?.until??0)>t)&&clear&&!recover&&
    !widen&&!reverse&&!escape&&!space&&!split&&!dance&&!diverted&&o.edge>edgeRoom&&r.range<1760&&a.y<CEILING-720
  const cut=pursuit&&abs>.38
  const retain=cut&&a.speed<(skill==='ace'?154:142)&&a.boost>(a.boosting?0:18)
  const brake=cut&&a.speed>(a.flaps?145:161)&&a.speed<221&&Math.abs(a.bank)>.5&&a.wing<.56
  const power:Action={thrust:cut&&a.speed<151?1:thrust,boost:retain||boost,flaps:spend||brake,...(diverted&&!split?{restUntil:a.restUntil}:memory)}
  // The regular pilot only stores a visible velocity sample for the
  // next decision. Only Night Owl commits to pursuing a fast extension.
  if(precise>0||skill==='ace'&&a.pack&&r.range<2950){
    const until=skill==='ace'&&b.speed>236?t+2.6:a.track?.until??0
    power.track=Object.freeze({time:t,vx:b.vx,vy:b.vy,vz:b.vz,until})
  }
  if(pursuit&&abs<(skill==='ace'?1.16:.82)&&Math.abs(track.y)<.62){
    const x=clamp(track.x),y=clamp(track.y)
    return {...aimRequest(a,x,y,true),cursorLimit:skill==='ace'?1:.82,...power}
  }
  if(fine&&!diverted)return {...aimRequest(a,track.x,track.y,true),cursorLimit:practice?.79:p.limit,...power}
  return {right,up,...power}
}
