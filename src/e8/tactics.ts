import type {Action,VisibleObservation} from '../core.ts'
import {clamp,angle,relative,HZ,BRAIN} from '../core.ts'
import {travel} from '../projectiles.ts'
import {muzzle} from '../gunMount.ts'

// Use only the pilot's last two visible readings. Unlike an unguided round,
// a pilot needs time to bank and to move the nose after issuing a command.
// Estimate that lag separately from travel time and never steer a projectile.
export function aimPoint(o:VisibleObservation,lag:number){
  const {self:a,other:b,target:r}=o
  const sample=a.track&&Math.abs(o.time-a.track.time-BRAIN/HZ)<.001?a.track:undefined
  const k=HZ/BRAIN
  const ax=sample?clamp((b.vx-sample.vx)*k,-98,98):0
  const ay=sample?clamp((b.vy-sample.vy)*k,-98,98):0
  const az=sample?clamp((b.vz-sample.vz)*k,-98,98):0
  const speed=a.gun==='laser'?Infinity:travel[a.gun]*HZ
  const origin=muzzle(a)
  const dx=b.x-origin.x-a.vx*lag,dy=b.y-origin.y-a.vy*lag,dz=b.z-origin.z-a.vz*lag
  let dt=r.range/speed,x=dx,y=dy,z=dz
  for(let i=0;i<3;i++){
    const t=dt+lag,h=.45*t*t/(1+.45*t*t)
    x=dx+b.vx*t+ax*h
    y=dy+b.vy*t+ay*h
    z=dz+b.vz*t+az*h
    dt=Math.hypot(x,y,z)/speed
  }
  return relative(a,{x:a.x+x,y:a.y+y,z:a.z+z})
}

function canTurn(o:VisibleObservation,command:Action){
  const a=o.self
  return !o.incoming&&!a.lowAssist&&!a.returnTurn&&!a.returnDive&&!o.obstacleAhead&&
    o.clearance>490&&a.y-Math.max(o.terrainAhead,o.terrainFan?.center.near??0)>460&&
    a.y+Math.max(0,a.vy)*3<3800&&o.edge>1600&&command.leg!=='split'&&command.leg!=='pass'
}

function follow(o:VisibleObservation,skill:'hunter'|'ace',command:Action):Action{
  const {self:a,other:b,target:r}=o
  if(r.range>1600)return command
  // After actually taking fire from behind, break across the attacker's
  // line instead of continuing an exposed straight separation. An existing
  // bank offers a faster escape than a full reversal on a heavy airframe.
  const offTail=Math.abs(r.right)
  const safe=canTurn(o,command)
  if(safe&&a.hitAge<.82&&offTail>1.24&&r.range>160&&r.range<950&&a.speed>136&&!a.stalled){
    const right=Math.abs(a.bank)>.38?-Math.sign(a.bank):Math.sign(r.right)
    return {...command,right,up:clamp((.19-a.pitch)*1.3,-.33,.61),cursorX:undefined,cursorY:undefined,
      thrust:1,boost:a.boost>9,leg:'settle',legEnd:o.time+.35,restUntil:o.time+4}
  }
  // Settle back on the intercept as soon as the separation gave enough
  // room. Only break a deliberate spacing leg, never a safety manoeuvre.
  if((command.leg==='open'||command.leg==='space'||command.leg==='reverse')&&
     !o.incoming&&r.range>300&&a.speed>155&&Math.abs(r.right)<1.53&&o.edge>1500&&
     o.clearance>430&&!o.obstacleAhead&&a.y-o.terrainAhead>410&&!a.returnTurn&&!a.returnDive&&!a.lowAssist){
    command={...command,right:clamp(r.right*1.72),up:clamp(((b.y-a.y)*.00051-a.pitch)*1.65,-.6,.72),
      leg:'settle',legEnd:o.time+.35,restUntil:o.time+6}
  }
  // Carry energy through the turn using the actual throttle and ordinary
  // boost reserve. Do not override the safety pilot or tail-chase brake.
  if(!o.incoming&&!a.lowAssist&&!a.returnTurn&&!a.returnDive&&!o.obstacleAhead&&
    !command.leg&&a.y-o.terrainAhead>450&&o.clearance>500&&o.edge>1500&&Math.abs(r.right)>.65){
    const target=a.jet==='wisp'?163:a.jet==='raven'?184:178
    const throttle=clamp(.59+.024*(target-a.speed))
    if(throttle>(command.thrust??0))command={...command,thrust:throttle}
    const banked=Math.abs(a.bank)>.55&&a.normalG>2
    if(banked&&a.speed<target-(a.boosting?0:12)&&a.boost>(a.boosting?0:23))
      command={...command,flaps:false,boost:true}
  }
  const result={...command,track:command.track??Object.freeze({time:o.time,vx:b.vx,vy:b.vy,vz:b.vz,until:0})}
  if(command.cursorX===undefined||command.cursorY===undefined||r.range<75)return result
  const expert=skill==='ace',w=clamp((1360-r.range)/350,0,1)*clamp((.55-Math.abs(r.right))/.25,0,1)
  if(w<=0)return result
  const lag=expert?.17:.185
  const shot=aimPoint(o,lag)
  const gain=expert?1.58:1.37
  result.cursorX=clamp(command.cursorX+w*angle(shot.right*gain-command.cursorX))
  result.cursorY=clamp(command.cursorY+w*(shot.up*gain-command.cursorY))
  result.cursorLimit=Math.max(command.cursorLimit??1,expert?.98:.87)
  return result
}

export function tactics(o:VisibleObservation,skill:'hunter'|'ace',initial:Action):Action{
  const command=follow(o,skill,initial)
  const {self:a,other:b,target:r}=o
  const offTail=Math.abs(r.right)

  if(a.jet==='volt'&&canTurn(o,command)&&!a.stalled&&a.wing<.5&&a.engine<.55&&r.range<2100){
    const align=(a.vx*b.vx+a.vy*b.vy+a.vz*b.vz)/Math.max(1,a.speed*b.speed)
    if(r.range<790&&align>.3&&offTail<.85)return command
    // Accelerate on the exit without widening a committed turn.
    const opening=command.leg==='space'||command.leg==='open'
    if(opening||r.range>640&&offTail>.62&&a.normalG<4.2){
      const burn=a.speed<(a.boosting?204:183)&&a.boost>(a.boosting?0:30)
      return {...command,thrust:Math.max(command.thrust??0,clamp(.72+.028*(215-a.speed))),
        boost:command.boost||burn,flaps:false}
    }
    if(a.normalG>5&&a.speed>157&&a.hitAge>1.4&&offTail>.7&&a.boost<34&&command.boost)
      return {...command,thrust:1,boost:false}
  }
  if(a.jet==='raven'&&canTurn(o,command)&&!a.stalled&&a.wing<.5&&a.engine<.55&&
    r.range>190&&r.range<1120&&offTail>.78&&a.hitAge>.82&&a.speed>142&&Math.min(o.closeTime,a.hitAge,b.hitAge)<4.2){
    // Spend speed on the initial crossing. End the cut on low speed
    // or a stale circle, and leave a defensive break alone.
    const banked=Math.abs(a.bank)>.5
    const side=banked&&offTail>2.52?-Math.sign(a.bank):Math.sign(r.right)
    const up=clamp(((b.y-a.y)*.00046-a.pitch)*1.6,-.49,.6)
    return {...command,right:side,up,cursorX:undefined,cursorY:undefined,
      thrust:clamp(.62+(163-a.speed)*.03),boost:a.boosting&&a.speed<155&&a.boost>7,
      flaps:banked&&a.speed>(a.flaps?165:180)&&a.speed<214,
      leg:'settle',legEnd:o.time+.32,restUntil:o.time+3}
  }
  if((a.jet==='orca'||a.jet==='wisp')&&canTurn(o,command)&&!a.stalled&&a.wing<.55&&a.engine<.55&&r.range>170&&r.range<1150&&offTail>.66){
    // A wide wing needs a long arc. Avoid changing bank just because
    // the target crossed the tail. Pay for a tighter bend with airspeed.
    const light=a.jet==='wisp'
    // A tight inside turn is only worth keeping while there is contact.
    // Let the regular pilot open the circle again during a stalemate.
    if(light&&Math.min(o.closeTime,a.hitAge,b.hitAge)>7.5)return command
    const target=light?136:153
    const banked=Math.abs(a.bank)>.5
    const side=banked&&offTail>(light?2.48:1.95)?-Math.sign(a.bank):Math.sign(r.right)
    const up=clamp(((b.y-a.y)*.00043-a.pitch)*1.55,-.46,.59)
    return {...command,right:side,up,cursorX:undefined,cursorY:undefined,
      thrust:clamp(.61+(target-a.speed)*.028),boost:a.speed<target-(a.boosting?3:16)&&a.boost>8,
      flaps:banked&&a.speed>target+(a.flaps?5:20)&&a.speed<214,
      leg:'settle',legEnd:o.time+.32,restUntil:o.time+3}
  }
  return command
}
