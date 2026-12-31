import {since} from './rules.ts'
import {angle,clamp} from '../core.ts'
import {aimPoint} from '../e8/gunnery.ts'
import {guns} from '../e8/weapons.ts'
import {relicPlan,scissors,crossRoll,snap} from './relicTactics.ts'
import {driveFlight} from './counterFlight.ts'
import {flyRun} from './intercept.ts'
import type {Raid,RaidInput,RaidPlane,RaidSense} from './types.ts'

// Live and replayed inputs request the same manoeuvre via Action.vector.
// The pilot does not mutate this state. All timers and angular setpoints
// advance in beforeFlight(), including when a camera seeks past a decision.
export type Tactics={
  mode:number,since:number,side:number,next:number,last:number,sorties:number,lastExit:number,
  tangent:number,arc:number,idle:number,levelTicks:number,pitchDemand:number,extraMoment:number
  rudderOrder?:number,turnSide?:number,turnSince?:number,cobraUntil?:number,unload?:number
}
const flips=5,rise=6,split=7,extend=8,breakIn=9
const duration=[0,0,0,0,0,154,344,349,136,141,145,110,146,211,149]
const titles=['','','','','','过失速反咬','跃升翻顶','倒扣俯冲','加力脱离','折返截击','滚剪交会','侧滚横切','翻身反咬','眼镜蛇反咬','矢量斜切']
export const freshTactics=():Tactics=>({mode:0,since:0,side:0,next:0,last:0,sorties:0,lastExit:-1200,
  tangent:0,arc:0,idle:0,levelTicks:0,pitchDemand:0,extraMoment:0})
const unit=(v:number)=>clamp(v,0,1)

// Built-ins only, before formation deconfliction. Use the same charge
// indication as the cockpit, never the weapon aim point or its future path.
export function duelResponse(o:RaidSense,base:RaidInput){
  const a=o.self,c={...base},range=o.target.range
  const alone=!o.allies.length
  const alert=o.warning
  const warning=alert?alert.ticks/60:Infinity
  const frost=alert?.kind==='frost'
  const margin=o.clearance>220+Math.max(0,-a.vy)*1.7&&a.y-o.terrainAhead>210
  const safe=margin&&o.edge>930&&a.y<3750&&!a.lowAssist&&!o.obstacleAhead&&!a.returnTurn&&!a.returnDive&&!a.stalled
  if(alone&&o.visible&&a.stock&&a.rockets&&!a.recycle){
    const close=range<1280
    const weapon=range>2960&&a.stock.includes('L')?'horizon':
      close&&a.stock.includes('S')?'swift':a.stock.includes('M')?'standard':undefined
    const locked=!!a.lock&&a.lock>=13
    if(weapon&&!locked)c.select=weapon
    if(locked)c.select=undefined
    if(o.locked&&range>160)c.missile=true
  }
  if(!safe)return c
  const incoming=o.incomingTime
  if(incoming!==null&&a.flares&&!a.flareCD)c.flare=incoming<(o.incomingType==='twin'?.48:.63)
  // A short diving break at the terminal stage keeps the nose within
  // launch limits long enough to return a shot at the attacking aircraft.
  const fan=alone&&incoming!==null&&o.incomingType==='standard'&&o.visible&&
    (range>1900||(o.incomingCount??0)>2)
  const beam=alert?.kind==='sun'&&warning<.58
  const gun=alert?.kind==='lance'&&warning<.78&&(!o.ventTicks||warning>0)
  const volley=alert?.kind==='salvo'&&warning<.26
  const crossing=o.bursts?.some(q=>{
    const time=q.ticks/60
    return time>.32&&Math.hypot(a.x+a.vx*time-q.x,a.y+a.vy*time-q.y,a.z+a.vz*time-q.z)<q.radius+22
  })
  if(beam||gun||crossing||(volley||frost)&&!alone||alone&&incoming!==null&&incoming<(fan?1.16:.63)){
    const side=Math.abs(a.bank)>.38?-Math.sign(a.bank):o.id===2?-1:1
    c.cursorX=c.cursorY=undefined
    c.thrust=1;c.boost=a.boost>14&&a.speed<230
    c.right=beam||crossing ? .25*side : side
    c.up=beam||crossing?(a.vy<0&&o.clearance>580?-.92:.95):clamp(.16-.8*a.pitch,-.32,.5)
    if(fan&&!beam&&!gun){
      c.right=.12*side
      c.up=clamp((a.y>1020?-.74:.72)-a.pitch*1.45)
    }
    if(alone&&o.visible&&range<1170&&Math.hypot(o.target.right,o.target.up)<.08)c.fire=true
    return c
  }
  if(!alone&&incoming!==null&&incoming<1.45||!o.visible)return c
  const r=o.target,off=Math.hypot(r.right*Math.cos(a.pitch),r.up)
  // Once the rail has passed, use only a visible open cooling panel. Hold
  // a lead for the actual gun, and avoid following it into a head-on ram.
  if(o.ventTicks&&(alone||o.order==='cover'||o.warning?.kind==='lance')&&
    range>225&&range<1540&&off<.66&&!crossing&&!volley&&!frost){
    const mark=aimPoint(o,.095)
    c.cursorX=clamp(mark.right*1.76);c.cursorY=clamp(mark.up*1.96);c.cursorLimit=1
    c.right=clamp(mark.right*2.34);c.up=clamp(mark.up*2.31)
    if(a.speed>170&&range<840)c.boost=false
  }
  if(off<.4&&range<guns[a.gun].range&&range>68){
    const shot=aimPoint(o,.05)
    if(Math.hypot(shot.right*Math.cos(a.pitch),shot.up)<.036+9/range)c.fire=true
    if(a.speed>o.other.speed+30&&range<540)c.boost=false
  }
  if(off<.24&&o.locked&&range>240&&range<1610)c.missile=true
  if(off>1.1&&range<1430&&a.speed<164){
    c.thrust=1;c.boost=a.boost>18
    if(c.boost)c.flaps=false
  }
  if(alone&&range<1650&&off<.86){
    const lead=aimPoint(o,.155)
    c.cursorX=clamp(lead.right*1.64);c.cursorY=clamp(lead.up*1.64);c.cursorLimit=1
    c.right=clamp(lead.right*2.5);c.up=clamp(lead.up*2.7)
    if(range<710&&a.speed>176)c.boost=false
  }
  return c
}

// This layer uses the visible target and our own state. No reads from the
// other side's controls, resources, search state or future flight path.
export function attackPlan(s:Raid,o:RaidSense,prior:RaidInput):RaidInput{
  if(s.p[0].run)return flyRun(s,o,prior)
  if(s.p[0].relic){
    const cmd=relicPlan(s,o,prior)
    const a=s.p[0]
    if(a.interceptor&&a.stage!==3&&a.boost<(a.inertial?19:42)&&(o.incomingTime??10)>1.4)cmd.boost=false
    return cmd
  }
  const a=s.p[0],t=a.tactics!,c={...prior,vector:0}
  if(!o.visible||t.mode||a.returnTurn||a.returnDive||a.lowAssist||o.obstacleAhead||a.stalled)return c
  const b=o.other,r=o.target,d=r.range
  const off=Math.hypot(r.right*Math.cos(a.pitch),r.up)
  const front=off<.27&&d<1500
  const safe=o.clearance>310&&a.y-o.terrainAhead>300+Math.max(0,-a.vy)*2&&o.edge>1290&&a.y<3550
  const urgent=o.incomingTime!==null&&o.incomingTime<1.35
  const behind=off>1.57&&Math.abs(a.bank)>.8
  const side=behind?-Math.sign(a.bank):Math.sign(r.right||1)
  const aligned=(a.vx*b.vx+a.vy*b.vy+a.vz*b.vz)/Math.max(1,b.speed*a.speed)
  const flying=a.speed>126&&a.speed<273&&Math.abs(a.pitch)<.9
  const danger=d<885&&off>1.72&&aligned>.19
  const turning=Math.abs(t.arc)>3.1
  // A named re-entry may still leave us on the very same horizontal arc.
  // Measure uninterrupted heading change from velocity across orders. A
  // failed turn-in must not buy the pilot another complete pursuit circle.
  const stuck=Math.abs(t.levelTicks)>408
  const crossed=stuck||t.last===breakIn&&Math.abs(t.levelTicks)>282
  const canExtend=t.last!==extend&&s.tick-t.lastExit>830
  const unhurried=front||c.missile||c.fire||a.lock>8||a.talonBurst||a.arsenal
  const solo=s.config.team.length===1&&s.config.boss!=='elite'
  const ready=s.tick>=t.next&&safe&&!urgent&&!unhurried&&d<1970&&(s.tick>(solo?875:1140)||danger)
  const tailShot=d<1510&&off<.34&&d>232&&a.rockets&&a.lock>3&&!a.recycle
  if(tailShot&&safe&&(o.incomingTime??10)>.67){
    c.missile=true
    if(off>.055){
      c.right=clamp(r.right*2.16);c.up=clamp(r.up*2.22,-.65,.78)
      c.cursorX=c.cursorY=undefined
    }
  }
  if(a.boost<(a.boosting?4:16)&&!urgent)c.boost=false
  if(crossed&&safe&&!urgent&&!front&&!c.fire&&!c.missile&&!a.arsenal&&off>.38&&a.speed>123){
    if(s.tick>=t.next){
      const dive=o.clearance>1410&&a.y-o.terrainAhead>1320&&a.speed<233&&a.y>b.y
      const reverse=!a.modules?.vector.disabled&&a.engine<.5&&a.boost>7&&a.speed>137&&a.speed<213&&
        d<890&&off>1.48&&o.clearance>490&&t.last!==flips
      const vertical=reverse?flips:dive?split:a.speed>159&&a.y<2880&&a.speed<237?rise:extend
      c.vector=vertical*side
    }else if(stuck){
      // Unload into the vertical using ordinary surfaces during recovery.
      c.cursorX=c.cursorY=undefined;c.thrust=1
      c.right=clamp(-a.bank*.72,-.74,.74)
      c.up=clamp(.62-a.pitch*1.5,.04,.82)
    }
    return c
  }
  if(ready&&flying&&off>.43){
    const nozzle=!a.modules?.vector.disabled&&a.engine<.55&&a.speed>138&&a.boost>5
    let mode=0
    if(solo&&!t.sorties&&d<1120&&a.speed>162&&a.speed<235&&a.y<2880)mode=rise
    else if((danger||off>1.85&&d<610&&aligned>-.15)&&nozzle&&a.speed<218&&o.clearance>440&&t.last!==flips)mode=flips
    else if(t.last===extend&&d>400&&s.tick<t.next+120)mode=breakIn
    else if((turning||d<900&&off>1.43||s.tick-t.since>1010)&&!front){
      const above=a.y-b.y
      if(o.clearance>1230&&a.y-o.terrainAhead>1210&&a.speed>138&&a.speed<230&&(above>130||t.last===rise)&&t.last!==split)mode=split
      else if(a.speed>162&&a.speed<231&&a.y<2770&&t.last!==rise&&(!danger||t.last===breakIn)&&d>410&&off>.82)mode=rise
      else if(canExtend&&turning)mode=extend
      else mode=breakIn
    }
    if(mode)c.vector=mode*side
  }else if(ready&&turning&&a.speed>102&&!danger&&off>.65&&canExtend)c.vector=extend*side
  // Hold a short offensive window after the re-entry until the target
  // crosses the nose. A credible incoming threat always takes priority.
  if(!c.vector&&safe&&!urgent&&!front&&d<2200&&off>.43){
    if(s.tick<t.next||a.speed<166){
      c.thrust=1
      c.boost=a.speed<202&&a.boost>(a.boosting?1:16)
      if(c.boost)c.flaps=false
    }
  }
  return c
}
function finish(a:RaidPlane,t:Tactics,now:number){
  t.last=t.mode;t.mode=0;t.arc=0;t.idle=0
  t.next=now+(t.last===extend?3:t.last===flips?215:193)
  if(a.relic&&t.last!==extend)t.next=now+(a.stage===3?95:a.stage===2?147:118)
  a.vectorTime=0;a.vectorBurn=0;t.extraMoment=0
}

export function beforeFlight(s:Raid,c:RaidInput){
  const a=s.p[0],t=a.tactics!,now=s.tick
  const advanced=since(s.config.rules,8)
  if(advanced&&!t.mode){
    t.rudderOrder=c.cursorX??c.right??0
    if(Math.abs(t.rudderOrder)>.39&&Math.sign(t.rudderOrder)!==t.turnSide){
      t.turnSide=Math.sign(t.rudderOrder);t.turnSince=now
    }
  }
  const tangent=Math.atan2(a.vx,-a.vz),turn=angle(tangent-t.tangent)
  if(now>1&&Math.abs(a.vy)<.45*a.speed&&Math.abs(turn)>.002){
    t.levelTicks=Math.sign(turn)===Math.sign(t.levelTicks)?t.levelTicks+Math.sign(turn):Math.sign(turn)
    t.arc=Math.sign(turn)===Math.sign(t.arc)?t.arc+turn:turn
    t.idle=0
  }else if(++t.idle>25){t.arc=0;t.levelTicks=0}
  t.tangent=tangent
  t.pitchDemand=0;t.extraMoment=0;a.vectorBurn=0
  if(a.drive&&driveFlight(s,c))return
  const request=Math.abs(c.vector??0)
  const nozzle=!a.modules?.vector.disabled&&a.engine<.65
  const rear=since(s.config.rules,9)&&s.phase?.six?.action==='cobra'
  const cobra=advanced&&request===13&&(a.stage!==1||rear)&&nozzle&&
    a.speed>(rear?120:130)&&a.speed<(rear?247:242)&&a.boost>(rear?9:13)&&
    (t.cobraUntil??0)<=now&&!a.arsenal&&!a.shoulder?.locking
  const slice=a.inertial&&!a.drive&&request===14&&nozzle&&a.speed>142&&a.boost>9
  const available=slice||cobra||(a.relic?(a.stage===1?request===scissors||request===crossRoll:request<=(a.stage===3?snap:crossRoll)):request<=breakIn)
  // Stop asking for an ordinary roll if the pursuer has moved into the
  // reversal window. The airframe keeps its real rates and must level first.
  if(rear&&cobra&&t.mode&&t.mode!==13&&now-t.since>=25)finish(a,t,now)
  if(!t.mode&&(rear&&cobra||now>=t.next-(slice?44:cobra?86:0))&&request>=flips&&available&&Number.isInteger(request)&&
      (!a.returnTurn&&!a.returnDive&&!a.lowAssist)&&(request!==flips&&request!==snap||nozzle)){
    t.mode=request;t.since=now;t.side=Math.sign(c.vector!);t.sorties++
    if(cobra){t.cobraUntil=now+652;delete t.unload}
    if(request===extend)t.lastExit=now
    a.vectorMode=request;a.vectorSide=t.side
    s.events.push({type:'maneuver',tick:now,actor:0,target:s.target[0],detail:titles[request]})
  }
  if(!t.mode)return
  const k=now-t.since,m=t.mode,side=t.side
  if(a.inertial&&s.config.boss==='elite'&&m!==13&&k>=24&&c.cursorX!==undefined&&c.cursorY!==undefined&&
     (c.fire||c.missile||Math.hypot(c.cursorX,c.cursorY)<.24)&&Math.abs(a.alpha)<.5){
    finish(a,t,now);return
  }
  if(k>20&&(m===extend||m===breakIn)&&(a.lock>=4||c.fire||c.missile)){
    finish(a,t,now);return
  }
  if(k>=duration[m]||a.returnTurn||a.returnDive||a.lowAssist||(m===flips||m===snap||m===13)&&!nozzle){
    finish(a,t,now);return
  }
  a.vectorTime=duration[m]-k
  c.cursorX=c.cursorY=undefined;c.manual=false;c.bodyAxes=false;c.bankKey=0;c.rudder=0
  c.thrust=1;c.boost=a.boost>0&&(a.boosting||a.boost>11);c.flaps=false
  if(since(s.config.rules,9)&&a.speed>132&&a.boost<(a.inertial?(a.boosting?4:15):a.boosting?32:52))c.boost=false
  if(a.drive&&s.config.boss==='elite'&&m!==13&&a.boost<57&&a.speed>150)c.boost=false
  const bank=(target:number,pull:number)=>{
    c.manual=true
    c.right=clamp(angle(a.bank-target)*1.8-a.rollVelocity*.13)
    c.up=clamp(pull)
  }
  const thrust=(mix:number,pitch:number,extra=0)=>{
    if(!nozzle||a.speed<93||a.boost<=0)return
    const force=mix*(1-a.engine)*(1-.55*a.tail)*unit((257-a.speed)/63)
    a.vectorBurn=force;t.pitchDemand=pitch;t.extraMoment=extra*force
  }
  if(m===14){
    // Climb across the attacker's sight, rotate the lift vector, and
    // unload into a slicing turn. Demand moments, never write velocity.
    const room=a.y>1280&&a.vy>-65
    c.thrust=1;c.boost=a.boost>0
    if(k<31)bank(-side*.72,.95)
    else if(k<87){
      bank(-side*(room?1.96:1.29),1)
      if(a.alpha<.52&&a.speed>157)thrust(.76,1.12,2.8)
    }else{
      bank(-side*(room?1.42:1.02),a.speed<159?.42:.87)
      if(a.speed<137||k>117&&a.lock>2)finish(a,t,now)
    }
    if(t.mode&&(a.speed<128||!nozzle))finish(a,t,now)
    return
  }
  if(m===13){
    // Brake above the flight path, not by turning the velocity vector in
    // place. Pitch rate and incidence are measured every 1/60 second.
    // Roll control remains in body axes through the vertical attitude.
    c.manual=true;c.thrust=1;c.boost=a.boost>0
    // Enter obliquely, with lift already moving across the sight.
    // A level pitch exposes the full planform to a speed-matched pursuer.
    if(k<15)bank(-side*(a.inertial?1.14:.05),a.inertial?.96:-.13)
    else{
      const rapid=since(s.config.rules,9)
      if(!t.unload&&(k>=(a.inertial?86:rapid?103:128)||a.speed<(rapid?75:83)||a.boost<=0||rapid&&a.alpha>(a.inertial?1.71:1.96)))t.unload=now
      const target=t.unload ? .035 : 2.21
      const command=clamp((target-a.alpha)*(a.inertial?6.1:4.9),a.inertial?-3.96:rapid?-3.18:-2.8,a.inertial?3.65:rapid?3.36:2.94)
      c.right=clamp(-a.rollVelocity*.17-(a.inertial&&!t.unload?side*.18:0),-.48,.48)
      c.up=target>.5?.95:-.55
      const mixing=rapid?unit((k-14)/7)*unit((274-a.speed)/45)*(1-.72*a.engine)*(1-.43*a.tail):
        unit((k-14)/9)*unit((260-a.speed)/48)*(1-a.engine)*(1-.55*a.tail)
      if(a.boost>0&&k<197&&(target>.5||a.alpha>.125)){
        a.vectorBurn=mixing;t.pitchDemand=command
        t.extraMoment=mixing*clamp((command-a.pitchVelocity)*(a.inertial?6.4:rapid?5:3.6),a.inertial?-14:rapid?-10.3:-8.1,a.inertial?13.8:rapid?11.4:8.6)
      }
      if(t.unload&&a.alpha<.125&&Math.abs(a.pitchVelocity)<.65){
        finish(a,t,now);t.next=now+179
      }
    }
    return
  }
  if(m===scissors){
    // The first pass uses aileron and elevator only, pulling across one
    // side of the sight, reversing roll and pulling away before crossing.
    c.boost=false;c.thrust=a.speed>208?-.57:.36
    if(k<47)bank(-1.33*side,.71)
    else if(k<98)bank(1.35*side,.67)
    else bank(1.56*side,.96)
  }else if(m===crossRoll){
    c.manual=true
    if(k<74){c.right=side;c.up=k<25?.81:.32}
    else bank(-side*1.08,.83)
  }else if(m===snap){
    // Use a short pitch impulse in a bank, bleed speed at high incidence
    // and unload towards the outside of the overshooting attacker.
    if(k<23)bank(-side*.82,.67)
    else if(k<103){
      c.manual=true;c.right=clamp(-a.rollVelocity*.19);c.up=.82
      if(k<77&&a.alpha<1.88)thrust(unit((k-23)/9),2.91,9.8)
      else if(a.alpha>.33)thrust(.75,-.94,-.82)
    }else bank(side*1.34,clamp(.64-a.pitch))
  }else if(m===flips){
    // Post-stall pitch-up. The airframe rotates against the old velocity,
    // then unloads the wing and must accelerate again after the pass.
    if(k<26)bank(0,.54)
    else{c.manual=true;c.right=clamp(-a.rollVelocity*.18);c.up=.65}
    if(k>15&&k<72&&a.alpha<2.1)thrust(unit((k-15)/8),2.98,10.8)
    else if(k<123&&a.alpha>.28)thrust(.75,-1.16,-1.1)
    if(k>118)bank(-side*1.4,clamp(.54-a.pitch))
  }else if(m===rise){
    // Pull up in body axes. Pass through vertical before levelling the
    // wings, so the departure heading is not immediately cancelled.
    if(k<45)bank(-side*.18,clamp(1.15-Math.abs(a.bank)*.52,.15,1))
    else{c.manual=true;c.right=clamp(-a.rollVelocity*.19);c.up=1}
    if(k>21&&k<90)thrust(.58*Math.sin((k-21)/69*Math.PI),.84)
    if(k>115&&Math.cos(a.bank)<0&&a.pitch<.19)finish(a,t,now)
  }else if(m===split){
    // Half-roll onto the lower arc, then release to the normal instructor.
    const e=angle(a.bank-Math.PI)
    if(k<12){c.manual=true;c.right=side;c.up=.06}
    else if(k<69)bank(Math.PI,unit(1.24-Math.abs(e)))
    else{c.manual=true;c.right=clamp(-a.rollVelocity*.19);c.up=1}
    c.thrust=.08;c.boost=false
    if(k>85&&Math.cos(a.bank)>0&&a.pitch>-.27)finish(a,t,now)
  }else if(m===extend){
    c.right=side*(k<29?.34:0);c.up=clamp((.19-a.pitch)*1.5,-.2,.38)
  }else{
    const hold=k<56
    c.right=hold?side:side*.72
    c.up=clamp(.16-a.pitch*1.32,-.55,.6)
    if(k>16&&k<70)thrust(.78*Math.sin((k-16)/54*Math.PI),1.13)
  }
  if(a.speed<104)finish(a,t,now)
}
