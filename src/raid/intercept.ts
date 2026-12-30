import {ahead,angle,clamp,relative,position} from '../core.ts'
import type {World} from './physicsPilot.ts'
import type {Raid,RaidInput,RaidSense} from './types.ts'

type Leg='extend'|'reverse'|'attack'|'pass'
export type Run={leg:Leg,target:number,since:number,side:number,yaw:number,seen:number}
const titles:Record<Leg,string>={extend:'加力拉开',reverse:'掠升回转',attack:'迎头截击',pass:'交叉脱离'}

// Compute the run from shared observations on the decision clock, including
// when the actual stick inputs come from a recording. No camera state.
export function evaluateRun(s:World){
  const a=s.p[0],t=a.tactics,now=s.tick
  if(!a.life||!t||a.stage!==3)return
  let r=a.run
  const cancel=(delay:number)=>{a.nextRun=now+delay;delete a.run}
  if(a.returnTurn||a.returnDive||a.lowAssist||a.stalled||a.y>3870){
    if(r)cancel(80)
    return
  }
  if(r&&(!s.p[r.target].life||now-r.seen>95)){cancel(12);return}
  const id=r?.target??s.target[0],b=s.p[id]
  if(!b.life||s.tracks[id].sight?.tick!==now)return
  const ray=position(b).sub(a),d=ray.length()
  ray.normalize()
  const front=ahead(a).dot(ray),back=-ahead(b).dot(ray)
  const closing=(a.vx-b.vx)*ray.x+(a.vy-b.vy)*ray.y+(a.vz-b.vz)*ray.z
  const event=(leg:Leg)=>{
    s.events.push({type:'maneuver',tick:now+1,actor:0,target:id,detail:titles[leg]})
  }
  if(!r){
    if(t.mode||now<(a.nextRun??0)||!a.powerUnit?.lance||a.speed<109||a.arsenal)return
    // With less than a minute to go, don't offer a depleted formation a
    // succession of long, safe pursuits. Complete the pass already underway,
    // then press at gun range. A frontal firing solution still works.
    if(s.p.length>2&&s.config.limit-now<3360&&a.powerUnit.lance<=2)return
    if(s.config.rules==='R6'&&a.nextRun&&s.config.limit-now<2710)return
    if(s.config.rules==='R6'&&a.nextRun&&a.powerUnit.lance<4&&d<1270&&front>.64)return
    if(a.nextRun&&front>.93&&d<1200&&back<.4)return
    const leg:Leg=front>.72&&back>.52&&d>900?'attack':d>1510&&front<.72?'reverse':'extend'
    const side=Math.sign(relative(a,b).right||1)
    a.run={leg,target:id,since:now,side,seen:now,yaw:a.yaw+side*(front<-.72?.19:front<.66?.94:.31)}
    event(leg)
    return
  }
  r.seen=now
  const k=now-r.since
  const move=(leg:Leg)=>{r.leg=leg;r.since=now;r.yaw=a.yaw;event(leg)}
  if(r.leg==='extend'){
    // Clear the merge first. Start the pull while there is still enough
    // horizontal room to finish it and leave a full warning on the return.
    if(k>105&&d>1820&&front<.24||k>495&&d>1630||k>=866){
      r.side=Math.abs(a.bank)>.64?-Math.sign(a.bank):Math.sign(relative(a,b).right||1)
      move('reverse')
    }
  }else if(r.leg==='reverse'){
    if(front>.83&&closing>36)move('attack')
    else if(k>790||k>100&&d<540&&front<.43)cancel(391)
  }else if(r.leg==='attack'){
    if(a.arsenal?.kind==='lance'&&!a.arsenal.fired)return
    if(d<Math.max(282,closing*1.25)||k>10&&closing< -55||k>315)move('pass')
  }else if(k>68&&closing<0||k>125)cancel(437)
}

export function flyRun(s:Raid,o:RaidSense,c:RaidInput){
  const a=s.p[0],r=a.run!
  if(!o.visible||o.targetId!==r.target||a.returnTurn||a.returnDive||a.lowAssist||a.stalled||o.obstacleAhead||
    o.clearance<245+1.8*Math.max(0,-a.vy)||a.y-o.terrainAhead<240||o.edge<1000)return c
  const k=s.tick-r.since,b=o.other,d=o.target.range
  const danger=(o.incomingTime??10)<.91
  if(danger&&!a.arsenal&&(!a.flares||a.flareCD))return c
  const cmd:RaidInput={...c,cursorX:undefined,cursorY:undefined,thrust:1,flaps:false,bankKey:0,
    manual:false,vector:0,boost:a.speed<310&&a.boost>(a.boosting?1:13),missile:false}
  if(s.config.rules==='R6'&&r.leg!=='attack'&&d<1580)cmd.missile=c.missile
  if(r.leg==='extend'){
    const jink=r.side*(d<930?.62:.18)*Math.sin(k/31)
    const lift=a.y<825?.26:a.y>2470?-.38:-.135
    cmd.right=clamp(angle(a.yaw-r.yaw)*1.52+jink)
    cmd.up=clamp(2.4*(lift-a.pitch)+(d<950?.37:.08)*Math.cos(k/26),-.84,.85)
    cmd.cursorX=cmd.right;cmd.cursorY=cmd.up;cmd.cursorLimit=1
    if(o.target.range<1200&&k<150&&o.target.range>400)cmd.missile=c.missile
    return cmd
  }
  if(r.leg==='pass'){
    cmd.right=r.side*(k<62?1:-.72)
    cmd.up=clamp((a.y>2580?-.47:.58)-a.pitch*1.65)
    return cmd
  }
  const eta=clamp(d/(a.speed+Math.max(40,b.speed)),.1,r.leg==='reverse'?1:2.5)
  const lead=relative(a,{x:b.x+b.vx*eta,y:b.y+b.vy*eta,z:b.z+b.vz*eta})
  if(r.leg==='reverse'){
    const side=Math.abs(lead.right)>2.32?r.side:Math.sign(lead.right||1)
    // Bank into a slicing reversal. Pull towards the intercept, recover
    // speed through the descending half, then settle onto the gun line.
    cmd.right=side*clamp(Math.abs(lead.right)*2.3)
    cmd.up=clamp(lead.up*1.4+(k<65?.26:-.09),-.76,.85)
    if(Math.abs(lead.right)<1.12){
      cmd.cursorLimit=1;cmd.cursorX=clamp(lead.right*1.98);cmd.cursorY=clamp(lead.up*1.92)
    }else cmd.up=clamp((clamp((b.y-a.y)/1260,-.38,.38)-a.pitch)*1.92,-.48,.47)
    if(a.speed>183){cmd.thrust=-1;cmd.boost=false}
    return cmd
  }
  // Cross one shoulder instead of ramming. Pull late enough to leave the
  // locked rail line on the pilot's screen while the aircraft banks clear.
  const offset=r.side*clamp((725-d)/425,0,1)*.83
  cmd.cursorX=clamp(lead.right*1.76+offset);cmd.cursorY=clamp(lead.up*1.82+.18*Math.abs(offset))
  cmd.cursorLimit=1;cmd.right=cmd.cursorX;cmd.up=cmd.cursorY
  if(!a.arsenal&&(d>1150&&k>95||d<930))cmd.missile=c.missile
  return cmd
}
