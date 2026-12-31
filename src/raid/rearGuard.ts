import {exitSide} from './aceBreak.ts'
import {since} from './rules.ts'
import {ahead,angle,clamp,position,relative} from '../core.ts'
import {ground} from '../terrain.ts'
import type {World} from './physicsPilot.ts'
import type {RaidInput,RaidSense} from './types.ts'

// A visible pursuit is a property of the pair, independent of whom the ace
// was attacking. The whole state is recomputed on the replay decision clock.
export type TailContact={
  id:number,since:number,side:number,range:number,closing:number,aim:number,behind:number,action:'break'|'brake'|'cobra'|'slice'
}

function room(s:World){
  const a=s.p[0]
  if(a.y>3340||a.lowAssist||a.returnDive||a.returnTurn||a.stalled||Math.abs(a.pitch)>.81)return false
  for(let dt=0;dt<=3;dt+=1){
    if(a.y+Math.min(0,a.vy)*dt-ground(a.x+a.vx*dt,a.z+a.vz*dt,a.map)<365+75*a.wing)return false
  }
  return true
}

// Use velocity, nose direction and range rate. No trigger, aim cursor,
// selected weapon, or pilot identity enters this decision.
export function watchSix(s:World){
  const p=s.phase,a=s.p[0],now=s.tick,t=a.tactics
  if(!p||!t||!since(s.config.rules,9)||!a.life)return
  const last=p.six
  delete p.six
  if(t.mode===13||a.vent&&now-(a.ventStart??now)<94||!room(s))return
  let score=-Infinity,contacts=0
  for(let i=1;i<s.p.length;i++){
    const b=s.p[i]
    if(!b.life||s.tracks[i].sight?.tick!==now)continue
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,d=Math.hypot(x,y,z)
    if(d>1190||d<67)continue
    const dir=ahead(b),aim=-(dir.x*x+dir.y*y+dir.z*z)/d
    if(aim>.935&&d<998)contacts++
    const behind=-(a.vx*x+a.vy*y+a.vz*z)/(d*a.speed)
    const closing=((a.vx-b.vx)*x+(a.vy-b.vy)*y+(a.vz-b.vz)*z)/d
    const held=last?.id===i
    if(aim<(held?.72:.83)||behind<(held?.38:.53)||closing< -94)continue
    const weight=aim*2+behind*.58+(held?.31:0)-d/1230
    if(weight<score)continue
    score=weight
    const side=held?last.side:Math.abs(a.bank)>.41?-Math.sign(a.bank):Math.sign(relative(a,b).right||1)
    p.six={id:i,since:held?last.since:now,side,range:d,closing,aim,behind,action:'break'}
  }
  const tail=p.six as TailContact|undefined
  if(!tail)return
  const r10=since(s.config.rules,10)
  let hasCrossfire=false,inlineStack=false
  if(r10){
    const uM=position(s.p[tail.id]).sub(a).normalize()
    for(let k=1;k<s.p.length;k++){
      if(k===tail.id||!s.p[k].life||s.tracks[k].sight?.tick!==now)continue
      const mate=s.p[k],rayK=position(mate).sub(a),dK=rayK.length()
      if(dK<80||dK>1500)continue
      rayK.divideScalar(dK)
      const dot=uM.dot(rayK)
      if(-ahead(mate).dot(rayK)>.78&&dot<=.5736){hasCrossfire=true;break}
      if(dot>.906)inlineStack=true
    }
  }
  const age=now-tail.since
  const ready=!a.modules?.vector.disabled&&a.engine<.6&&a.boost>19&&now>=(t.cobraUntil??0)
  const close=tail.range-clamp(tail.closing*1.7,-45,140)<(age>=36?655:560)&&tail.aim>.929&&tail.behind>.60
  const allowCobra=r10?!hasCrossfire&&(inlineStack||contacts<2):contacts<2
  // A second gun already on target makes a low-energy reversal too costly.
  // When slightly fast, bleed energy into a slicing turn first.
  if(ready&&close&&allowCobra&&tail.closing> -34&&a.speed>120&&a.speed<282){
    if(a.speed<232&&Math.abs(a.bank)<1.5&&Math.abs(a.pitch)<.67&&(age>=18||tail.range<315))tail.action='cobra'
    // A pursuer can arrive at the end of a long closing turn. Do not
    // expire the brake window just because the track itself is old.
    else if(!hasCrossfire)tail.action='brake'
  }
  if(a.inertial){
    // Estimate the pursuer's travel past the tail, including our own
    // lost distance under braking. A speed-matched escort can *stay*
    // behind a cobra. Only spend that energy if it is about to cross.
    if(age===0)tail.side=exitSide(s,tail.side)
    const attacker=s.p[tail.id]
    const overtake=tail.closing*2.25+Math.max(0,a.speed-110)*1.13
    // Reject slow catches where the travel estimate relies mostly on
    // our own braking. A pursuer that eases off would stay behind us.
    const crossing=tail.range<overtake+48&&tail.closing>35&&attacker.speed>181&&(!a.drive||tail.range<tail.closing*3.85)
    const precision=tail.aim>.966&&tail.behind>.62
    const corner=precision&&tail.range<860&&age>=6
    const sideShot=s.p.some((b,i)=>i>0&&i!==tail.id&&b.life>0&&s.tracks[i].sight?.tick===now&&
      position(a).distanceTo(b)<1420&&ahead(b).dot(position(a).sub(b).normalize())>.68)
    if(crossing&&ready&&precision&&age>=6&&tail.range<435&&a.speed>148&&a.speed<224&&Math.abs(a.bank)<1.53&&Math.abs(a.pitch)<.62)tail.action='cobra'
    if(!crossing||sideShot||a.boost<28||tail.range<106||t.mode===14&&now-t.since<89)tail.action='break'
    if(tail.action==='brake'&&tail.closing<62)tail.action='break'
    if(!a.drive&&tail.action==='break'&&corner&&!a.modules?.vector.disabled&&a.engine<.59&&a.boost>14&&!a.arsenal&&!t.mode&&a.speed>149&&
       now>=t.next-44&&a.y<2980&&a.y>570&&Math.abs(a.pitch)<.68&&Math.abs(a.bank)<2.4)tail.action='slice'
    // Keep a committed separation when already opening the distance.
    if(a.run&&tail.action==='break'&&tail.closing<8&&tail.range>415)return
  }
  if(tail.action==='cobra'||age>=18&&tail.range<895){
    if(a.run&&!a.arsenal){delete a.run;a.nextRun=now+121}
  }
}

export function defendSix(s:World,o:RaidSense,prior:RaidInput){
  const a=s.p[0],h=s.phase?.six,t=a.tactics
  // If the pursuer cut power too, the overshoot may never happen. Rebuild
  // airspeed across their line with a loaded bank instead of hanging upright.
  const exit=t?.last===13&&t.cobraUntil?t.cobraUntil-652:-1000
  if(t&&!t.mode&&s.tick-exit<318&&a.speed<174&&o.visible&&!a.lowAssist&&
    o.clearance>410&&o.edge>1170&&!o.obstacleAhead&&!a.returnTurn&&!a.returnDive&&
    o.target.range<1200&&Math.hypot(o.target.right*Math.cos(a.pitch),o.target.up)>.62){
    const side=a.inertial&&!h?Math.sign(o.target.right||1):h?.side??t.side
    const tilt=side*(a.speed<98?.68:1.26)
    return {...prior,vector:0,cursorX:undefined,cursorY:undefined,manual:true,
      bankKey:0,right:clamp(angle(a.bank+tilt)*1.65-a.rollVelocity*.16),
      up:clamp(.85-1.25*a.pitch,.25,1),thrust:1,boost:a.boost>0,flaps:false}
  }
  if(!t||!h||!o.visible||o.targetId!==h.id||o.edge<1100||o.obstacleAhead||
    (o.incomingTime??10)<.94||a.arsenal?.kind==='lance'||t.mode===13)return prior
  const c:RaidInput={...prior,missile:false,fire:false,vector:0,manual:false,
    cursorX:undefined,cursorY:undefined,bankKey:0,flaps:false}
  if(a.inertial&&h.action==='slice'){
    c.vector=h.side*14;c.thrust=1;c.boost=true
    return c
  }
  if(a.inertial&&h.action==='break'&&!t.mode){
    if(a.run&&h.closing<8&&h.range>415)return prior
    // Keep the line moving in two planes while recovering energy.
    const high=o.clearance>910&&a.y-o.terrainAhead>840&&a.y>1320
    const steep=high&&a.vy>-74
    const bank=h.side*(steep?1.76:a.vy>66?1.47:1.09)
    c.manual=true;c.right=clamp(angle(a.bank+bank)*1.94-a.rollVelocity*.19)
    c.up=clamp(1.22-Math.abs(angle(a.bank+bank))*.48-(a.speed<144?.36:0),.18,1)
    c.thrust=1;c.flaps=false;c.boost=a.speed<266&&a.boost>(a.boosting?1:9)
    return c
  }
  if(h.action==='cobra'&&!a.arsenal&&!a.shoulder?.locking){
    c.vector=h.side*13
    return c
  }
  if(h.action==='brake'){
    c.thrust=-1;c.flaps=a.speed<214;c.boost=false
    c.manual=true;c.right=clamp(a.bank*1.7-a.rollVelocity*.15)
    c.up=clamp(.32-a.pitch*1.8,-.5,.78)
  }else{
    // Cut hard across the gun line. Do not present a straight extension
    // to a fighter which has stabilized at the same speed.
    const low=o.clearance<780||a.y-o.terrainAhead<720||a.vy< -46
    const lift=low?1.06:a.vy>28?1.83:1.49
    c.manual=true
    c.right=clamp(angle(a.bank+h.side*lift)*1.84-a.rollVelocity*.16)
    c.up=clamp(1.12-Math.abs(angle(a.bank+h.side*lift))*.39,.4,1)
    c.thrust=a.speed>(s.tick-h.since>186?207:245)?-.67:1
    c.boost=a.speed<197&&a.boost>19
  }
  return c
}
