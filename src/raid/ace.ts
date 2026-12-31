import type {Kit} from '../catalog.ts'
import type {Raid, RaidConfig, RaidInput, RaidRound, RaidSense} from './types.ts'
import {clamp} from '../core.ts'
import {aimPoint} from '../e8/gunnery.ts'
import {duelistBefore,duelistPilot,duelistRound} from './duelist.ts'
import {freshTactics} from './aceTactics.ts'
import type {World} from './physicsPilot.ts'

export function aceKit(c:RaidConfig):Kit{
  if((c.rules==='R3'||c.rules==='R4'||c.rules==='R5'||(c.rules==='R6'||(c.rules==='R7'||c.rules==='R8')))&&c.boss==='ace'&&c.team.length===1)
    return {jet:'raven',gun:'classic',pack:'DDMMFFBB',missile:'standard'}
  if((c.rules==='R2'||c.rules==='R3'||c.rules==='R4'||c.rules==='R5'||(c.rules==='R6'||(c.rules==='R7'||c.rules==='R8')))&&c.boss!=='spar')return {jet:'raven',gun:'classic',pack:'DDDDMMFF',missile:'standard'}
  return c.boss==='spar'?{jet:'raven',gun:'classic',pack:'MMMMSSLB',missile:'standard'}:
    {jet:'raven',gun:'classic',pack:c.boss==='elite'?'DDNNSSFF':'DDDDNNFF',missile:'twin'}
}
export function maxLife(c:RaidConfig,id:number){
  if(id||c.boss==='spar')return 100
  if((c.rules==='R6'||(c.rules==='R7'||c.rules==='R8'))&&c.team.length===3)return c.boss==='elite'?288:252
  if((c.rules==='R5'||(c.rules==='R6'||(c.rules==='R7'||c.rules==='R8'))))return (c.boss==='elite'?[172,238,264]:[154,209,222])[c.team.length-1]
  if(c.rules==='R4')return (c.boss==='elite'?[165,212,254]:[128,178,210])[c.team.length-1]
  if(c.rules==='R3')return (c.boss==='elite'?[135,168,188]:[100,150,165])[c.team.length-1]
  return c.boss==='elite'?160:135
}
// Reduced spall from the reinforced skin. Engines and control surfaces can
// still fail before the airframe, and even low-power hits register.
export function armor(s:Raid,target:number,points:number){
  if(target!==0||s.config.boss==='spar')return points
  if(s.p[0].relic){
    // R4 exposed the roots throughout the deployment. In R5 the brief
    // radiator opening after a shot is the main opportunity (physicsCombat).
    const solo=s.config.boss==='ace'?.55+((s.config.rules==='R5'||(s.config.rules==='R6'||(s.config.rules==='R7'||s.config.rules==='R8')))?-.02:.24)*(s.p[0].sweep??0):.55
    const skin=[solo,.48,.42][s.config.team.length-1]*(s.config.boss==='elite'?.87:1)
    return Math.max(.25,Math.round(points*4*skin)*.25)
  }
  const factor=s.p[0].duel&&s.config.team.length===1?
    (s.config.boss==='elite' ? .69 : 1):s.config.boss==='elite' ? .5 :
    s.p[0].duel ? .635 : s.p[0].aceMark===2 ? .71 : .66
  return Math.max(.25,Math.round(points*4*factor)*.25)
}
export function fitAce(s:Raid){
  const a=s.p[0]
  a.zf=s.config.boss!=='spar'
  // Formation interceptors feed the same two dorsal rails from an internal
  // magazine. A reload still takes nearly fourteen seconds.
  if(s.config.rules==='R8'&&a.zf)a.shoulder={rounds:1+s.config.team.length,ready:0}
  if(a.zf&&(s.config.rules==='R2'||s.config.rules==='R3'||(s.config.rules==='R4'||(s.config.rules==='R5'||(s.config.rules==='R6'||(s.config.rules==='R7'||s.config.rules==='R8')))))){
    a.aceMark=2;a.stage=1;a.frostTarget=-1;a.frostWindup=0;a.talonBurst=0
    if(s.config.rules==='R3'||(s.config.rules==='R4'||(s.config.rules==='R5'||(s.config.rules==='R6'||(s.config.rules==='R7'||s.config.rules==='R8'))))){a.duel=true;a.tactics=freshTactics()}
    if((s.config.rules==='R4'||(s.config.rules==='R5'||(s.config.rules==='R6'||(s.config.rules==='R7'||s.config.rules==='R8'))))){a.relic=true;a.sweep=0}
  }
  a.life=maxLife(s.config,0)
  // Two auxiliary paired cartridges per extra attacker on the formation
  // fit. Same release interval and same chance to fool the seekers.
  if(a.zf&&(s.config.rules==='R7'||s.config.rules==='R8'))a.flares+=2*(s.config.team.length-1)
  a.vectorTime=0;a.vectorRest=0;a.vectorBurn=0;a.vectorSide=0
}
export function acePilot(s:Raid,o:RaidSense,base:RaidInput):RaidInput{
  if(s.config.boss==='spar'||!o.visible)return base
  if(s.p[0].aceMark===2)return duelistPilot(s,o,base)
  const a=s.p[0], r=o.target
  const safe=o.clearance>420&&o.edge>1150&&!o.obstacleAhead&&!a.returnTurn&&!a.returnDive&&!a.lowAssist
  const hard=s.config.boss==='elite'
  const steering=Math.hypot(r.up,Math.cos(a.pitch)*r.right)
  const crossing=safe&&r.range<1550&&steering>.88&&a.speed>142&&a.speed<232&&Math.abs(a.bank)>.8
  const threat=o.incomingTime!=null&&o.incomingTime<1.85
  const ready=!a.vectorRest&&!a.vectorTime&&a.engine<.5&&a.boost>15&&Math.abs(a.pitch)<.85
  // A co-directional fighter closing from astern can be made to overshoot.
  // In a high crossing fight, spend speed on a climbing roll instead.
  const b=o.other
  const along=(a.vx*b.vx+a.vy*b.vy+a.vz*b.vz)/Math.max(1,a.speed*b.speed)
  const close=steering>1.94&&r.range<800&&along>.42&&b.speed>a.speed-12
  const vertical=r.up>.24&&Math.abs(r.right)<1.5&&r.range<1250
  const vector=ready&&safe&&!threat&&!a.stalled&&a.speed>135&&a.speed<250?
    Math.sign(r.right||1)*(close&&o.clearance>600?2:vertical&&o.clearance>480?3:crossing?1:0):0
  const burn=!!vector||!!a.vectorTime||safe&&a.speed<190&&!a.stalled&&a.boost>20
  // On the elite opening enter the merge offset from the attackers' noses.
  // Only the observed bearing is used, and warnings override this ingress.
  if(hard&&!a.departure&&!threat&&r.range>2750&&o.clearance>245&&o.edge>1250&&
    !a.lowAssist&&!o.obstacleAhead&&!a.returnTurn&&!a.returnDive&&Math.abs(r.right)<.8){
    const side=Math.sign(r.right||1)
    return {...base,thrust:1,boost:a.boost>40&&a.speed<260,right:clamp((r.right-side*.4)*1.55),
      up:clamp(.18-a.pitch*1.6),cursorX:undefined,cursorY:undefined}
  }
  const c:RaidInput={...base,vector,boost:burn||base.boost}
  if(burn){c.thrust=1;c.flaps=false}
  if(!a.reload&&r.range<1140&&steering<.31&&r.range>60){
    const lead=aimPoint(o,.05)
    if(Math.hypot(lead.up,lead.right*Math.cos(a.pitch))<.033+7/r.range)c.fire=true
  }
  if(a.vectorTime&&a.vectorMode===2&&safe&&!threat&&a.speed>115){
    const sweep=a.vectorTime>28
    c.cursorX=c.cursorY=undefined
    c.right=(a.vectorSide??1)*(sweep?1:-1)
    c.up=clamp((sweep?.36:.13)-a.pitch,-.4,.86)
    c.bankKey=c.right
  }
  // Hold a crossing shot instead of chasing the next opponent's bearing.
  if(steering<.36&&r.range>180&&r.range<1540&&a.rockets&&!a.recycle)c.missile=true
  if(a.stock?.includes('N')&&r.range>(hard?750:680)&&r.range<(hard?2600:2400)&&steering<.37){
    c.select='nova';c.missile=r.range<(hard?1900:1830)
  }else if(!a.recycle&&a.stock?.includes('D')&&steering<.34&&r.range<1800&&r.range>250){
    c.select='twin';c.missile=r.range<1250
  }
  if(safe&&!threat&&steering>.54&&steering<1.85&&r.range<1350&&!a.stalled&&!a.vectorTime){
    c.right=clamp(r.right*2.25);c.up=clamp((r.up+.05)*1.6,-.5,1)
  }
  if(safe&&!threat&&steering<.14&&r.range<1050&&r.range>170){
    c.thrust=clamp(.55+(o.other.speed+15-a.speed)*.022)
    if(a.speed>o.other.speed+20)c.boost=false
  }
  if(o.incomingTime!==null&&o.incomingTime<(hard?.75:.66)&&a.flares&&!a.flareCD)c.flare=true
  return c
}
export function beforeAce(s:Raid,action:RaidInput){
  const a=s.p[0]
  if(s.config.boss==='spar'||a.life<=0)return
  if(a.aceMark===2)return duelistBefore(s,action)
  if(a.vectorRest)a.vectorRest--
  if(action.vector&&!a.vectorTime&&!a.vectorRest&&a.boost>12&&a.engine<.55){
    a.vectorTime=55;a.vectorRest=460;a.vectorSide=Math.sign(action.vector);a.vectorMode=Math.abs(action.vector)
    s.events.push({type:'maneuver',actor:0,target:s.target[0],tick:s.tick,
      detail:a.vectorMode===2?'滚剪反打':a.vectorMode===3?'跃升抢角':'矢量急转'})
  }
  // Resolve a bounded extra pitch moment through the game's angular integrator.
  // No orientation or position is assigned. Peak thrust is lost while the nozzle slews.
  if(a.vectorTime){
    const k=Math.sin(Math.PI*a.vectorTime/55)
    const strength=k*clamp((285-a.speed)/100,0,1)*(1-a.engine)*(1-.45*a.tail)
    a.vectorBurn=strength
    const gain=(s.config.boss==='elite'?6.6:5.2)*(a.vectorMode===2?1.3:1)
    const torque=strength*gain*clamp((.61-a.alpha)*3,-1,1)
    a.pitchVelocity=clamp(a.pitchVelocity+torque/60,-2.3,2.3)
    if(a.vectorMode===2)a.rollVelocity+=a.vectorSide!*(a.vectorTime>28?1:-1)*strength*.075
    else a.rollVelocity+=clamp(-a.bank-a.vectorSide!*(a.vectorMode===3?.27:1.42))*strength*.018
    a.vectorTime--
  }else a.vectorBurn=0
}
export function afterAce(s:Raid){
  const a=s.p[0]
  if(s.config.boss==='spar'||a.life<=0||a.crashed)return
  const hard=s.config.boss==='elite'
  if(a.aceMark===2){
    if((s.config.rules==='R7'||s.config.rules==='R8')&&s.p.length>2&&a.stage!==1&&a.lock>0&&a.lock<36&&
      !a.modules?.radar.disabled&&a.missile!=='twin'){
      // The formation fit carries a faster targeting radar. The normal
      // launch check still requires a current sight line, and loss of
      // contact drains the track faster than the bonus can maintain it.
      const id=s.target[0],b=s.p[id],d=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
      const axis=(-(b.x-a.x)*Math.sin(a.yaw)-(b.z-a.z)*Math.cos(a.yaw))*Math.cos(a.pitch)+(b.y-a.y)*Math.sin(a.pitch)
      if(b.life&&axis>.94*d&&(s as World).tracks[id].sight?.tick===s.tick-1)
        a.lock=Math.min(36,a.lock+(hard?3:2))
    }else if(a.missile!=='twin'&&a.lock>0&&a.lock<36&&(hard||s.tick%2===0))a.lock++
    return
  }
  if(a.lock>0&&a.lock<36&&(hard||s.tick%2===0))a.lock++
  const dv=(1-a.engine)*(1-.55*a.wing)*clamp((369-a.speed)/80,0,1)
    *((hard?3.1:1.8)*a.surge)/60
  const v=(a.vectorBurn??0)*a.speed*.00155
  const t=1-v/Math.max(1,a.speed)
  a.vx=a.vx*t-Math.sin(a.yaw)*Math.cos(a.pitch)*dv
  a.vy=a.vy*t+Math.sin(a.pitch)*dv
  a.vz=a.vz*t-Math.cos(a.yaw)*Math.cos(a.pitch)*dv
  a.speed=Math.hypot(a.vx,a.vy,a.vz)
}
export function tuneRound(s:Raid,r:RaidRound){
  if(r.owner!==0||s.config.boss==='spar')return
  if(s.p[0].aceMark===2)return duelistRound(s,r)
  const elite=s.config.boss==='elite'
  if(r.kind==='bolt'){r.power=elite?5:4;r.remaining*=1.14;s.p[0].cd=3}
  else{
    r.power=Math.round(r.power*(elite?1.48:1.29))
    s.p[0].recycle=elite?136:156
  }
}
