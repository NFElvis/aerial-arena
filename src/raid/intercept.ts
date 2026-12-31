import {since} from './rules.ts'
import {ahead,angle,clamp,relative,position} from '../core.ts'
import type {World} from './physicsPilot.ts'
import type {Raid,RaidInput,RaidSense} from './types.ts'
import {breakFormation,crossfire,crossingTarget,readBreak,watchFormation} from './pursuit.ts'
import {setTarget} from './target.ts'

type Leg='extend'|'reverse'|'attack'|'pass'
export type Run={leg:Leg,target:number,since:number,side:number,yaw:number,seen:number}
const titles:Record<Leg,string>={extend:'加力拉开',reverse:'掠升回转',attack:'迎头截击',pass:'交叉脱离'}

// Compute the run from shared observations on the decision clock, including
// when the actual stick inputs come from a recording. No camera state.
export function evaluateRun(s:World){
  const a=s.p[0],t=a.tactics,now=s.tick
  const lesson=since(s.config.rules,7)
  if(lesson&&a.life&&t)watchFormation(s)
  if(!a.life||!t||a.stage!==3||a.drive&&t.mode>=15||s.phase?.six&&!a.run&&(!a.inertial||s.phase.six.action!=='break'||s.phase.six.range<510))return
  let r=a.run
  const cancel=(delay:number)=>{a.nextRun=now+delay;delete a.run}
  if(a.returnTurn||a.returnDive||a.lowAssist||a.stalled||a.y>3870){
    if(r)cancel(80)
    return
  }
  if(r&&(!s.p[r.target].life||now-r.seen>95)){cancel(12);return}
  let id=r?.target??s.target[0]
  const b=s.p[id]
  if(!b.life||s.tracks[id].sight?.tick!==now)return
  const ray=position(b).sub(a),d=ray.length()
  ray.normalize()
  const front=ahead(a).dot(ray),back=-ahead(b).dot(ray)
  const closing=(a.vx-b.vx)*ray.x+(a.vy-b.vy)*ray.y+(a.vz-b.vz)*ray.z
  if(since(s.config.rules,8)&&t.cobraUntil&&now+(since(s.config.rules,9)?426:284)<t.cobraUntil)return
  if(since(s.config.rules,8)&&(front<-.48&&back>.72&&(d<420||d<575&&closing>23)||
      front<.32&&back>.88&&d<810&&closing>70&&a.speed>135&&a.speed<225&&a.boost>16)&&!a.arsenal&&!a.vent&&
      (!r||r.leg==='extend'||r.leg==='reverse')){
    if(r)cancel(129)
    return
  }
  const event=(leg:Leg)=>{
    s.events.push({type:'maneuver',tick:now+1,actor:0,target:id,detail:titles[leg]})
  }
  if(!r){
    if(t.mode||now<(a.nextRun??0)||!a.powerUnit?.lance||a.speed<109||a.arsenal)return
    if(lesson){
      if(a.vent||a.powerUnit.ready>now+138||a.nextRun&&s.config.limit-now<1660)return
      const candidate=crossingTarget(s,id,false)
      const immediate=candidate!==id||front>.73&&back>.61&&closing>134&&d>690
      // Keep a good tail shot or punish a close overshoot before opening up.
      if(!immediate&&(front>.88&&d<1220&&back<.49||front<-.68&&back>.91&&d<490&&closing>22&&a.speed<207)){
        a.nextRun=now+76;return
      }
      if(!immediate&&a.nextRun&&a.powerUnit.lance<4&&s.config.limit-now<2650)return
      if(immediate&&candidate!==id){id=candidate;setTarget(s,id)}
      const leg:Leg=immediate?'attack':d>(s.p.length>2?1550:1390)&&front<.67?'reverse':'extend'
      const room=crossfire(s)
      const exit=Math.sign(relative(a,s.p[id]).right||1)
      const guess=readBreak(s,id)
      const side=Math.abs(room)>.34?-Math.sign(room):leg==='extend'?-exit:guess||exit
      // Offset the extension from the pursuer's line rather than matching it.
      // A pursuer that cuts inside can force an early reversal.
      a.run={leg,target:id,since:now,side,seen:now,yaw:a.yaw-side*(front<-.72?.32:front<.66?1.16:.44)}
      event(leg)
      return
    }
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
    if(lesson){
      const group=s.p.length>2
      const corner=clamp(1280+(a.speed-170)*2.6+(b.speed-150)*1.4,1140,1700)+(group?215:0)
      // Against two chasers an early break with everyone still within
      // gun range exposes the entire wing through the reversal. Keep the
      // descent shallow and build horizontal separation before committing.
      const caught=k>(a.inertial?116:162)&&d<790&&closing>54
      const alternate=group&&k>=186?crossingTarget(s,id,true):id
      const outside=alternate!==id&&relative(a,s.p[alternate]).range>1460&&d>910
      if(k>=84&&d>=corner&&front<.32||k>=(group?318:219)&&d>(group?1480:1220)||
         k>=(a.inertial?390:group?528:390)||caught||outside){
        id=crossingTarget(s,id,true)
        setTarget(s,id)
        r.target=id
        const x=relative(a,s.p[id]),preference=readBreak(s,id)
        r.side=Math.abs(x.right)>2.55&&preference?preference:
          Math.abs(x.right)>2.35&&Math.abs(a.bank)>.68?-Math.sign(a.bank):Math.sign(x.right||1)
        move('reverse')
      }
      return
    }
    // Clear the merge first. Start the pull while there is still enough
    // horizontal room to finish it and leave a full warning on the return.
    if(k>105&&d>1820&&front<.24||k>495&&d>1630||k>=866){
      r.side=Math.abs(a.bank)>.64?-Math.sign(a.bank):Math.sign(relative(a,b).right||1)
      move('reverse')
    }
  }else if(r.leg==='reverse'){
    if(lesson){
      const inbound=crossingTarget(s,id,false)
      if(inbound!==id){id=inbound;setTarget(s,id);r.target=id;move('attack')}
      else if(front>.83&&closing>48)move('attack')
      else if(k>=569||k>78&&d<515&&front<.36)cancel(179)
      return
    }
    if(front>.83&&closing>36)move('attack')
    else if(k>790||k>100&&d<540&&front<.43)cancel(391)
  }else if(r.leg==='attack'){
    if(a.arsenal?.kind==='lance'&&!a.arsenal.fired)return
    if(d<Math.max(282,closing*1.25)||k>10&&closing< -55||k>(lesson&&closing>145&&back>.67?465:315))move('pass')
  }else if(k>68&&closing<0||k>125)cancel(a.inertial?147:lesson?319:437)
}

export function flyRun(s:Raid,o:RaidSense,c:RaidInput){
  const a=s.p[0],r=a.run!
  if(!o.visible||o.targetId!==r.target||a.returnTurn||a.returnDive||a.lowAssist||a.stalled||o.obstacleAhead||
    o.clearance<245+1.8*Math.max(0,-a.vy)||a.y-o.terrainAhead<240||o.edge<1000)return c
  const k=s.tick-r.since,b=o.other,d=o.target.range
  const lesson=since(s.config.rules,7)
  const danger=(o.incomingTime??10)<.91
  if(danger&&!a.arsenal&&(!a.flares||a.flareCD))return c
  if(lesson){
    const escape=breakFormation(s,o,c)
    if(escape)return escape
  }
  const cmd:RaidInput={...c,cursorX:undefined,cursorY:undefined,thrust:1,flaps:false,bankKey:0,
    manual:false,vector:0,boost:a.speed<310&&a.boost>(a.boosting?1:13),missile:false}
  if(since(s.config.rules,6)&&r.leg!=='attack'&&d<1580)cmd.missile=c.missile
  if(r.leg==='extend'){
    const chased=lesson&&s.p.length>2&&d<1430
    // One unloading arc instead of alternately slamming the stick against
    // each roll stop every 1.6 seconds. The return leg owns the reversal.
    const smooth=since(s.config.rules,8)
    const jink=smooth?r.side*(chased?.27:.13)*Math.sin(Math.min(1,k/216)*Math.PI):
      r.side*(chased?.57:d<930?.62:.18)*Math.sin(k/31)
    const lift=a.y<825?.26:a.y>2470?-.38:chased&&o.clearance>850?-.27:-.135
    cmd.right=clamp(angle(a.yaw-r.yaw)*1.52+jink)
    cmd.up=clamp(2.4*(lift-a.pitch)+(smooth?.17*Math.cos(Math.min(1,k/203)*Math.PI):
      (chased?.65:d<950?.37:.08)*Math.cos(k/26)),-.84,.85)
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
    if(lesson){
      if(a.speed>(a.inertial?225:178)&&Math.abs(lead.right)>.86){cmd.thrust=-1;cmd.boost=false}
      if(Math.abs(lead.right)>1.2&&a.speed>153&&a.speed<209){
        cmd.flaps=true;cmd.boost=false
      }
      // Lead into the observed habit, then fly the actual sight line. The
      // gun cannot correct a bad guess once it has committed to its line.
      const guess=readBreak(s,r.target)
      if(guess&&Math.abs(lead.right)<1.12&&d>820){
        cmd.cursorX=clamp(lead.right*1.98-guess*clamp((d-820)/2250,0,.21))
      }
    }else if(a.speed>183){cmd.thrust=-1;cmd.boost=false}
    return cmd
  }
  // Cross one shoulder instead of ramming. Pull late enough to leave the
  // locked rail line on the pilot's screen while the aircraft banks clear.
  const offset=lesson?r.side*clamp((640-d)/390,0,1)*.8:r.side*clamp((725-d)/425,0,1)*.83
  cmd.cursorX=clamp(lead.right*1.76+offset);cmd.cursorY=clamp(lead.up*1.82+.18*Math.abs(offset))
  cmd.cursorLimit=1;cmd.right=cmd.cursorX;cmd.up=cmd.cursorY
  if(!a.arsenal&&(d>1150&&k>95||d<930))cmd.missile=c.missile
  return cmd
}
