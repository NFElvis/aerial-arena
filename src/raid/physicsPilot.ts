import {secondPass} from './secondPass15c.ts'
import {wingman14} from './wingman14.ts'
import {teamView14} from './team14.ts'
import {refreshLinks,formationSense} from './formation.ts'
import {commitTicks} from './relicWeapons.ts'
import {driveMark} from './counterFlight.ts'
import {counterPilot} from './counterPlan.ts'
import {firingPass} from './aceBreak.ts'
import {since} from './rules.ts'
import {Vector3} from 'three'
import {ahead,clamp,position,relative,skyDist,type Match,type Slot} from '../core.ts'
import {defendSix} from './rearGuard.ts'
import {ground} from '../terrain.ts'
import {crossRoll} from './relicTactics.ts'
import {recordSight,type Sighting} from '../sight.ts'
import {sense} from '../e6/observe.ts'
import {inbound} from '../e6/inbound.ts'
import {missiles} from '../e8/weapons.ts'
import {frameOf} from '../projectiles.ts'
import {practicePilot} from '../e8/session.ts'
import {acePilot,maxLife} from './ace.ts'
import {duelistBias} from './duelist.ts'
import {setTarget} from './target.ts'
import {crossfireStatus} from './crossfire.ts'
import {fenceMarks} from './escape.ts'
import {attackPlan,duelResponse} from './aceTactics.ts'
import {x01Fin} from './aceModel01Layout.ts'
import type {AllySight,AllyTelemetry,BossStatus,EnemyView,RadioFocus,Raid,RaidInput,RaidSense,SubsystemView} from './types.ts'

// Only visibility history belongs to a pair. Positions, guidance, targeting,
// command memory, injuries and resource clocks live on a single shared world.
type Track={sight:Sighting|null,clarity:number,clouded:boolean}
export type World=Raid&{tracks:Track[],switchAfter:number}
export function pair(s:Raid,i:number,j:number):Match{
  return {p:[s.p[i],s.p[j]],free:false,tick:s.tick,sight:null,clarity:1,
    winner:null,reason:'',seed:s.config.seed,projectiles:[],contacts:[]}
}
export function updateTracks(s:World){
  if(s.network)return refreshLinks(s)
  const boss=s.p[0]
  for(let i=1;i<s.p.length;i++){
    const pilot=s.p[i]
    if(!pilot.life)continue
    const track=s.tracks[i],v=pair(s,i,0)
    // Hysteresis is per sight line, not whichever teammate was visited last.
    pilot.clouded=track.clouded;v.sight=track.sight
    recordSight(v)
    track.clouded=pilot.clouded;track.sight=v.sight;track.clarity=v.clarity
  }
  boss.clouded=s.tracks[s.target[0]].clouded
}
export function senseRaid(s:Raid,id:number):RaidSense{
  if(s.network)return formationSense(s,id)
  const targetId=s.target[id],against=id||targetId
  const track=(s as World).tracks[against],v=pair(s,against,0)
  const slot:Slot=id?0:1
  v.sight=track.sight;v.clarity=track.clarity
  // Other attacks may come from pilots that are currently out of sight.
  // A shot fired at a wingman must never trigger our own chaff logic.
  for(const q of s.projectiles)if(q.kind==='chaser'&&q.target===id&&!q.passed)
    v.projectiles.push({...q,born:q.born+(q.ignite??0),owner:id?1:0})
  if(v.p[1].clouded!==track.clouded)v.p[1]={...v.p[1],clouded:track.clouded}
  const o=sense(v,slot),allies:RaidSense['allies']=[]
  if(id)for(let j=1;j<s.p.length;j++)if(j!==id&&s.p[j].life)allies.push({...s.p[j],id:j})
  const boss=s.p[0],r=boss.arsenal
  const warning=since(s.config.rules,3)&&id>0?
    r&&(r.target===id||r.spread?.some(v=>v.id===id))?{kind:r.kind,ticks:Math.max(0,r.charge-r.age)}:
    boss.shoulder?.locking?.target===id?{kind:'frost' as const,ticks:Math.max(0,boss.shoulder.locking.release-s.tick)}:
    boss.frostTarget===id&&boss.frostWindup?{kind:'frost' as const,ticks:Math.max(0,30-boss.frostWindup)}:
    boss.talon?.id===id&&o.visible?{kind:'talon' as const,ticks:Math.max(0,boss.talon.ready-s.tick)}:undefined
    :undefined
  const bursts=since(s.config.rules,6)?fenceMarks(s,id):(s.config.rules==='R4'||s.config.rules==='R5')&&id>0?s.projectiles.flatMap(q=>{
    if(q.special!=='fence'||q.target!==id||!q.burst||!q.radius||q.pop===undefined)return []
    const [x,y,z]=q.burst
    return [{x,y,z,radius:q.radius,ticks:Math.max(0,q.pop-s.tick)}]
  }):undefined
  const radiator=id>0&&since(s.config.rules,7)&&o.visible&&boss.life&&boss.vent
  if(!since(s.config.rules,10)||id<=0){
    return {...o,id,targetId,order:s.order,allies,...(warning?{warning}:{}),...(bursts?.length?{bursts}:{}),
      ...(radiator?{ventTicks:radiator}:{})}
  }
  const world=s as World
  const incomingFor=(seat:number)=>{
    const m=pair(s,seat,0)
    for(const q of s.projectiles)if(q.kind==='chaser'&&q.target===seat&&!q.passed)m.projectiles.push({...q,born:q.born+(q.ignite??0),owner:1})
    const risk=inbound(m,0)
    return risk?Math.round(risk.time*20)/20:null
  }
  const targetedByBoss=(seat:number)=>
    r&&(r.target===seat||!!r.spread?.some(x=>x.id===seat))||
    boss.shoulder?.locking?.target===seat||
    boss.frostTarget===seat&&!!boss.frostWindup
  const allyStates:AllyTelemetry[]=allies.map(mate=>{
    const inc=incomingFor(mate.id)
    const comm=s.comms?.[mate.id]
    return {
      id:mate.id,flares:mate.flares,boost:Math.round(mate.boost),
      locked:world.tracks[mate.id]?.sight?.tick===s.tick&&mate.lock>=missiles[mate.missile].lock&&mate.rockets>0,
      visible:world.tracks[mate.id]?.sight?.tick===s.tick,
      incomingTime:inc,
      underThreat:(inc!==null&&inc<2.2)||targetedByBoss(mate.id),
      ...(comm?{radio:comm}:{})
    }
  })
  let allySight:AllySight|undefined
  if(!o.visible&&boss.life>0){
    const spotter=allies.find(mate=>world.tracks[mate.id]?.sight?.tick===s.tick)
    if(spotter)allySight={x:boss.x,y:boss.y,z:boss.z,vx:boss.vx,vy:boss.vy,vz:boss.vz,age:0,from:spotter.id}
  }
  const self=s.p[id]
  const bossMax=maxLife(s.config,0)
  const bossRel=o.visible?relative(self,boss):undefined
  const enemies:EnemyView[]=boss.life>0?[{
    id:0,kind:'boss',life:boss.life,maxLife:bossMax,visible:o.visible,...(o.visible||!boss.inertial?{speed:boss.speed}:{}),
    ...(o.visible&&bossRel?{x:boss.x,y:boss.y,z:boss.z,vx:boss.vx,vy:boss.vy,vz:boss.vz,range:bossRel.range,right:bossRel.right,up:bossRel.up}:{})
  }]:[]
  let aimingAt:number|null=null
  if(o.visible&&boss.life>0){
    if(r?.target)aimingAt=r.target
    else if(boss.shoulder?.locking)aimingAt=boss.shoulder.locking.target
    else if(boss.frostWindup&&boss.frostTarget!==undefined&&boss.frostTarget>0)aimingAt=boss.frostTarget
    else{
      const nose=ahead(boss)
      let bestCos=.906
      for(let j=1;j<s.p.length;j++){
        const p=s.p[j]
        if(!p.life)continue
        const d=skyDist(boss,p)
        if(d>2500||d<1)continue
        const cos=nose.dot(position(p).sub(boss).divideScalar(d))
        if(cos>bestCos){bestCos=cos;aimingAt=j}
      }
    }
  }
  const mods=boss.modules
  const cf=crossfireStatus(world,id)
  const charging=o.visible&&boss.life>0&&r&&!r.fired&&(r.kind==='lance'||r.kind==='salvo'||r.kind==='fence')?r.kind:null
  const chargeTicks=charging&&r?Math.max(0,r.charge-r.age):0
  const maneuver=o.visible&&driveMark(s)
  const bossView:BossStatus={
    ...(maneuver?{maneuver}:{}),
    ...(boss.drive&&charging==='lance'?{lineFixed:chargeTicks<=commitTicks(s)}:{}),
    ...(o.visible&&boss.talon?{talon:{target:boss.talon.id,fixed:!!boss.talon.fix,ticks:Math.max(0,boss.talon.ready-s.tick),firing:!!boss.talonBurst}}:{}),
    stage:boss.stage??1,
    aimingAt,
    ventTicks:o.visible&&boss.vent?boss.vent:0,
    charging,
    chargeTicks,
    crossfireAngle:cf.angle,
    crossfireActive:cf.active,
    modules:{
      radar:mods?.radar.disabled?'disabled':'ok',
      vector:mods?.vector.disabled?'disabled':'ok',
      control:mods?.control.disabled?'disabled':'ok'
    }
  }
  let subsystems:SubsystemView[]|undefined
  if(o.visible&&boss.life>0){
    const q=frameOf(boss),base=position(boss)
    const inv=q.clone().invert()
    const localSelf=position(self).sub(base).applyQuaternion(inv)
    const side=localSelf.x<0?-1:1
    const pt=(local:[number,number,number])=>new Vector3(...local).applyQuaternion(q).add(base)
    const defs:[RadioFocus,string,boolean,boolean,[number,number,number]][]=[
      ['radar','测距雷达',!mods?.radar.disabled,false,
        boss.relic?[0,.2,-10.5]:boss.duel?[0,.2,-8.5]:[0,.2,-7.2]],
      ['vector','矢量喷口',!mods?.vector.disabled,!!boss.vent,
        boss.relic?[side*2.51,-.19,14.5]:boss.duel?[side*2.09,-.08,10.4]:[side*1.64,-.12,8.8]],
      ['control','尾舵',!mods?.control.disabled,false,
        boss.relic?x01Fin(boss.sweep??0,side,4.02,2.7,11.2):boss.duel?[side*3.48,2.53,6.4]:[side*3.14,2,6.2]],
      ['engine','主发动机',boss.life>0,!!boss.vent,
        boss.relic?[side*2.55,-.14,11.2]:boss.duel?[0,-.1,7.6]:[0,-.1,6.8]]
    ]
    subsystems=defs.map(([sid,part,intact,exposed,local])=>{
      const wp=pt(local),rel=relative(self,wp)
      return {id:sid,part,intact,exposed,x:wp.x,y:wp.y,z:wp.z,range:rel.range,right:rel.right,up:rel.up}
    })
  }
  return {...o,id,targetId,order:s.order,allies,...(warning?{warning}:{}),...(bursts?.length?{bursts}:{}),
    ...(s.requests?teamView14(s,id):{}),
    ...(boss.inertial?{mode:'raid' as const,side:'blue' as const,teamSize:s.config.team.length}:{}),
    ...(radiator?{ventTicks:radiator}:{}),allyStates,...(allySight?{allySight}:{}),enemies,boss:bossView,
    ...(subsystems?{subsystems}:{})}
}

// Choose from currently visible threats. The firing solution and approaching
// nose of each attacker compete for attention, with a bonus for a held lock.
export function chooseTarget(s:World){
  const a=s.p[0],old=s.target[0]
  const adaptive=since(s.config.rules,9)&&s.config.boss==='elite'&&s.p.length>2
  const tail=s.phase?.six
  if(a.drive&&s.config.boss==='elite'&&a.talon?.id===old&&!a.arsenal&&s.p[old].life&&s.tracks[old].sight?.tick===s.tick){
    const b=s.p[old],ray=position(b).sub(a),d=ray.length()
    // Finish a viable crossing. Revoke the preference on a lost track,
    // a close pass, or an aircraft already slipping behind the nose.
    if(d>92&&d<1410&&ahead(a).dot(ray)>.31*d&&s.tick<a.talon.ready+18)return false
  }
  if(a.inertial&&s.p[old].life&&s.tracks[old].sight?.tick===s.tick){
    const g=relative(a,s.p[old])
    if(g.range<1360&&Math.hypot(g.right*Math.cos(a.pitch),g.up)<.27)return false
  }
  if(a.inertial&&adaptive&&!a.arsenal&&!a.run&&a.tactics?.mode!==13){
    // Cash in a fleeting crossing with an observed second aircraft.
    // Keep a close existing shot and any ongoing charge.
    let next=old,best=.25
    for(let i=1;i<s.p.length;i++){
      const b=s.p[i]
      if(!b.life||s.tracks[i].sight?.tick!==s.tick)continue
      const r=relative(a,b),off=Math.hypot(r.right*Math.cos(a.pitch),r.up)
      if(r.range<118||r.range>1330||off>.27)continue
      const score=(.29-off)*3.1+(b.life<=34?.21:0)+(i===old?.18:0)
      if(score>best){best=score;next=i}
    }
    if(next!==old)return setTarget(s,next)
  }
  if(a.inertial&&a.run&&a.run.leg==='attack'&&s.p[old].life&&s.tracks[old].sight?.tick===s.tick)return false
  if(tail&&(!a.inertial||tail.action!=='break'||tail.range<510&&tail.aim>.963)&&s.p[tail.id].life&&s.tracks[tail.id].sight?.tick===s.tick&&
    (tail.action!=='break'||s.tick-tail.since>=18)&&!a.arsenal)return setTarget(s,tail.id)
  if(a.run&&a.run.target===old&&s.p[old].life&&s.tick-a.run.seen<96)return false
  if(since(s.config.rules,7)&&s.p.length>2&&a.stage!==1&&a.lock>=5&&!a.recycle&&s.p[old].life&&
      s.tracks[old].sight?.tick===s.tick){
    const sight=relative(a,s.p[old])
    if(sight.range>230&&sight.range<1830&&Math.hypot(sight.right*Math.cos(a.pitch),sight.up)<.34)return false
  }
  let best=-Infinity,next=old
  for(let i=1;i<s.p.length;i++){
    const b=s.p[i]
    if(!b.life)continue
    if(s.tracks[i].sight?.tick!==s.tick){
      if(!s.p[next].life)next=i
      continue
    }
    const r=relative(a,b),back=relative(b,a)
    const angle=Math.hypot(r.right*Math.cos(a.pitch),r.up)
    const threat=Math.hypot(back.right*Math.cos(b.pitch),back.up)
    const window=angle<.18&&r.range<1350
    const danger=threat<.3&&r.range<1400
    const incoming=s.projectiles.some(p=>p.kind==='chaser'&&p.target===0&&p.owner===i&&!p.passed)
    // Against a split pair, threatening aspect and time to the merge
    // matter more than the callsign. A wingman arriving faster can get the
    // first shot even when the leader made visual contact earlier.
    const history=s.phase?.pursuit?.contacts[i]?.threat??0
    const flanker=adaptive?(a.stage===1&&r.range>1300?
      clamp((b.speed-166)/51,-.5,1)*1.13+.55*clamp(1-threat):
      history*(danger?1.47:.64)+(b.life<42&&angle<.78?.83:0)):0
    const score=flanker-.00078*r.range-Math.min(2.4,angle)*1.06+(window?1.42:0)+
      (danger?1.04:0)+(incoming?.33:0)+(b.life<=32?.28:0)+
      (a.relic&&!adaptive&&i===1?(a.stage===1?4:threat<.91?.64:.21):0)+
      (old===i?.52+a.lock*.018+(s.tick<s.switchAfter?1.5:0):0)+
      (a.duel&&old===i&&r.range>260&&angle<.35&&a.lock>0&&!a.recycle?1.65:0)+
      (a.aceMark===2?duelistBias(a,i===old,r.range,angle,threat,b.speed,b.life):0)
    if(score>best){best=score;next=i}
  }
  return setTarget(s,next)
}

function changeCourse(cmd:RaidInput,right:number,up:number,thrust:number):RaidInput{
  return {...cmd,fire:false,missile:false,boost:thrust>.92&&cmd.boost,thrust,
    right:clamp(right),up:clamp(up),cursorX:undefined,cursorY:undefined}
}
function wing(o:RaidSense,cmd:RaidInput){
  const a=o.self,mates=o.allies,lead=mates.find(b=>b.id===(o.leaderId??1))
  const safe=!a.stalled&&!a.returnTurn&&!a.returnDive&&!a.lowAssist&&!o.obstacleAhead&&
    o.edge>1250&&o.clearance>340&&a.y-o.terrainAhead>320&&a.y<3760&&(o.incomingTime??10)>2
  // Move to opposite lanes before the merge. Keep the shot if it is
  // available now. Near the fight the ordinary gunnery logic takes over.
  if(safe&&lead&&!cmd.fire&&!cmd.missile){
    const r=o.target
    // With the leader in a pass, cut diagonally across the interception
    // instead of stacking up on their tail. Respect warnings, terrain,
    // the open shot and the friendly separation checks below.
    if(o.ventTicks&&o.visible&&!o.warning&&!o.bursts?.length&&r.range>940&&r.range<2350&&
      o.order==='cover'&&skyDist(lead,o.other)<1170){
      const dt=clamp(r.range/530,.45,2.1)
      const meet=relative(a,{x:o.other.x+o.other.vx*dt,z:o.other.z+o.other.vz*dt,
        y:o.other.y+o.other.vy*dt+(o.id===2?55:-55)})
      cmd=changeCourse(cmd,meet.right*1.7,meet.up*1.66,1)
    }
    if(o.order==='split'&&o.visible&&r.range>2150&&Math.abs(r.right)<1.4&&skyDist(a,lead)<1550){
      const side=o.id===2?-1:1
      const offset=side*clamp((r.range-1800)/2500,.12,.48)
      cmd=changeCourse(cmd,(r.right+offset)*1.8,
        (r.up-side*.08+clamp((800-a.y)/1800,0,.25))*.9,1)
    }
    // Without visual contact the formation reference is the lead aircraft
    // alone. Do not leak the enemy's hidden position through the command.
    if((o.order==='cover'||o.order==='split'&&!o.visible)&&r.range>1310){
      const lateral=(o.id===2?-1:1)*(o.order==='cover'?220:1040)
      const sn=Math.sin(lead.yaw),cs=Math.cos(lead.yaw)
      const offset={x:lead.x+sn*315+cs*lateral+lead.vx*2.7,
        z:lead.z+cs*315-sn*lateral+lead.vz*2.7,y:lead.y+95+lead.vy*1.6}
      const dest=relative(a,offset)
      // Rejoin behind the leader. Leave formation when the opponent is
      // closing on them so that the wingman can cut across the attack.
      if((!o.visible||skyDist(lead,o.other)>1450)&&o.edge>1900)
        cmd=changeCourse(cmd,dest.right*1.45,dest.up*1.8,
          clamp(.3+(lead.speed-a.speed)*.025+(dest.range-2.7*a.speed)*.002,-.28,1))
    }
  }
  if(o.leaderId)cmd=wingman14(o,cmd,'ace')
  for(const b of mates){
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
    const vx=b.vx-a.vx,vy=b.vy-a.vy,vz=b.vz-a.vz
    const closing=dx*vx+dy*vy+dz*vz
    if(safe&&closing<0){
      const dt=-closing/Math.max(1,vx*vx+vy*vy+vz*vz)
      if(dt<1.65&&(dx+vx*dt)**2+(dy+vy*dt)**2+(dz+vz*dt)**2<85*85){
        // The trailing seat yields. Opposite index tie-breaks avoid
        // synchronized steering when both aircraft are under AI control.
        const side=o.id>b.id?1:-1
        return changeCourse(o.leaderId?{...cmd,radio:{intent:'clear',tag:'交叉脱离'}}:cmd,side,clamp(-a.pitch+side*.26,-.38,.72),-.15)
      }
    }
    if(cmd.fire||cmd.missile||cmd.pod){
      const d=Math.hypot(dx,dy,dz)
      if(d<o.target.range+20&&d>0){
        const front=relative(a,b)
        // A shot that is clear now may cross a teammate halfway to the target.
        const t=a.gun==='laser'&&!cmd.pod?0:d/(a.gun==='heavy'?1290:1560)
        const cross=relative(a,{x:b.x+t*b.vx,y:b.y+t*b.vy,z:b.z+t*b.vz})
        const scale=Math.cos(a.pitch)
        if(Math.min(Math.hypot(front.right*scale,front.up),Math.hypot(cross.right*scale,cross.up))<.026+15/d)
          cmd={...cmd,fire:false,pod:false,missile:false}
      }
    }
  }
  return cmd
}

// A second attacker can present the greater threat without being the best
// aim point. Only visible aircraft qualify; this uses no trigger state.
function guard(s:World,o:RaidSense,cmd:RaidInput):RaidInput{
  const a=o.self
  if(s.config.boss==='spar'||cmd.fire||cmd.missile||a.lowAssist||a.returnTurn||a.returnDive||
    a.stalled||a.speed<130||o.obstacleAhead||o.edge<1250||o.clearance<340||
    a.y-o.terrainAhead<300+2*Math.max(0,-a.vy)||a.y>3850||
    (o.incomingTime??5)<1.85||cmd.leg==='pass'||cmd.leg==='split')return cmd
  if(o.visible&&o.target.range<1160&&Math.hypot(o.target.right*Math.cos(a.pitch),o.target.up)<.22)return cmd
  for(let j=1;j<s.p.length;j++){
    if(j===o.targetId||s.tracks[j].sight?.tick!==s.tick)continue
    const b=s.p[j],r=relative(b,a)
    if(!b.life||r.range>1380||r.range<110||Math.hypot(r.right*Math.cos(b.pitch),r.up)>.185)continue
    const side=Math.abs(a.bank)>.32?-Math.sign(a.bank):Math.sign(relative(a,b).right)||1
    const up=clamp((a.y<870?.34:a.vy>0?-.23:.23)-a.pitch*1.62,-.42,.7)
    return {...changeCourse(cmd,side,up,1),boost:a.speed<205&&a.boost>12,flaps:false}
  }
  return cmd
}

// A bearing at six o'clock changes sign when it crosses the +/-pi seam.
// Avoid command chatter around that seam and between two competing pursuers.
// Use only the pilot's own last applied command, including after a replay seek.
function steadyTurn(s:World,o:RaidSense,c:RaidInput){
  const a=s.p[0],t=a.tactics
  if(!since(s.config.rules,8)||!t||t.mode||c.manual||c.vector||a.lowAssist||a.returnTurn||a.returnDive||
     a.stalled||o.obstacleAhead||o.clearance<360||(o.incomingTime??9)<.86)return c
  const previous=t.rudderOrder??0
  const rear=o.visible&&Math.abs(o.target.right)>2
  let goal=c.cursorX??c.right??0
  if(rear&&!a.run&&t.turnSide&&s.tick-(t.turnSince??0)<57&&goal*t.turnSide<0)goal=t.turnSide*.66
  const rise=rear?.2:Math.abs(goal)<.24?.38:.29
  const x=previous+clamp(goal-previous,-rise,rise)
  return {...c,right:x,cursorX:c.cursorX===undefined?undefined:x}
}

export function automatic(s:World,i:number):RaidInput{
  const view=senseRaid(s,i)
  // Give the built-in pilots half a second to react. The player's HUD
  // and contest observations still receive the full three seconds.
  if(i&&since(s.config.rules,6)&&view.bursts)view.bursts=view.bursts.filter(q=>q.ticks<=150)
  if(s.network){
    const input=wing(view,practicePilot(view,'ace',s.config.limit))
    return s.config.rules==='R15C'?secondPass(view,input,s.p[i].secondPass??={until:0,ready:0,heading:0}):input
  }
  const solo=s.p[0].duel&&s.p.length===2
  const base=practicePilot(view,i&&!solo?'hunter':'ace',since(s.config.rules,8)?s.config.limit:undefined)
  if(i)return wing(view,s.p[0].duel?duelResponse(view,base):base)
  const result=flyAce(s,view,base)
  return s.p[0].drive?counterPilot(s,view,result):result
}

function flyAce(s:World,view:RaidSense,base:RaidInput){
  const command=guard(s,view,acePilot(s,view,base))
  const tactic=s.p[0].duel?attackPlan(s,view,command):command
  const plan=firingPass(s,view,since(s.config.rules,9)?defendSix(s,view,tactic):tactic)
  // A fast rolling break can carry the jet well past the normal terrain
  // probe before it gets its wings level. Check the projected recovery
  // path before committing, especially with damaged control surfaces.
  const jet=s.p[0]
  // Keep a sustained burn in reserve for a post-stall recovery. Releasing
  // the lever before the tank is dry also starts the normal recharge delay.
  if(since(s.config.rules,9)&&jet.duel&&jet.boost<(jet.inertial?(jet.boosting?8:22):jet.boosting?32:52)&&jet.speed>132&&
    !jet.stalled&&!jet.lowAssist&&(view.incomingTime??10)>1.13)plan.boost=false
  if(since(s.config.rules,8)&&Math.abs(plan.vector??0)===crossRoll&&jet.speed>225){
    const reserve=175+jet.wing*130
    for(let dt=1.5;dt<=5;dt+=.5){
      const ridge=ground(jet.x+jet.vx*dt,jet.z+jet.vz*dt,jet.map)
      if(jet.y+Math.min(0,jet.vy)*dt-ridge<reserve){
        return {...changeCourse(plan,0,.88,.65),manual:false,bankKey:0,flaps:false,vector:0}
      }
    }
  }
  if(!since(s.config.rules,7)||s.p[0].stage!==3||s.p.length<3)return steadyTurn(s,view,plan)
  // Multiple aircraft can arrive on different bearings. Let the warning
  // receiver, rather than the currently selected opponent, trigger the break.
  const a=s.p[0],eta=view.incomingTime??Infinity
  if(eta<.65&&a.flares&&!a.flareCD)plan.flare=true
  if(eta<1.12&&a.speed>129&&!a.returnDive&&!a.returnTurn&&!a.lowAssist&&
     view.clearance>415&&a.y-view.terrainAhead>385&&view.edge>1240&&a.y<3550&&!a.arsenal&&!a.tactics?.mode&&
     (view.incomingCount>1||!a.flares)){
    const direction=Math.abs(a.bank)>.33?-Math.sign(a.bank):a.style<.5?-1:1
    plan.cursorX=plan.cursorY=undefined;plan.vector=0;plan.manual=false
    plan.right=direction;plan.up=clamp((a.y>1660?-.35:.53)-a.pitch*1.28,-.65,.85)
    plan.thrust=1;plan.boost=a.speed<220&&a.boost>14
  }
  return steadyTurn(s,view,plan)
}
